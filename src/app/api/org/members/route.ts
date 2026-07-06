import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServer } from "@/lib/supabase/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

const ROLES = ["admin", "member"] as const;
type Role = (typeof ROLES)[number];
const isRole = (v: unknown): v is Role => v === "admin" || v === "member";

// 共通の入口チェック: ログイン + 対象組織のadminであること
async function guard(orgId: unknown): Promise<
  | { ok: true; admin: SupabaseClient; userId: string; orgId: string }
  | { ok: false; res: NextResponse }
> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { ok: false, res: NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY が未設定です" }, { status: 500 }) };
  }
  if (typeof orgId !== "string" || !orgId) {
    return { ok: false, res: NextResponse.json({ error: "organizationId が必要です" }, { status: 400 }) };
  }
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, res: NextResponse.json({ error: "ログインが必要です" }, { status: 401 }) };

  const admin = createSupabaseAdmin();
  const { data: me } = await admin
    .from("organization_members")
    .select("role")
    .eq("organization_id", orgId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (me?.role !== "admin") {
    return { ok: false, res: NextResponse.json({ error: "この組織を管理する権限がありません" }, { status: 403 }) };
  }
  return { ok: true, admin, userId: user.id, orgId };
}

async function countAdmins(admin: SupabaseClient, orgId: string): Promise<number> {
  const { count } = await admin
    .from("organization_members")
    .select("user_id", { count: "exact", head: true })
    .eq("organization_id", orgId)
    .eq("role", "admin");
  return count ?? 0;
}

async function findUserIdByEmail(admin: SupabaseClient, email: string): Promise<string | null> {
  const { data } = await admin.rpc("get_user_id_by_email", { p_email: email });
  return (data as string | null) ?? null;
}

// ---- 追加 / 招待 ----
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const g = await guard(body.organizationId);
  if (!g.ok) return g.res;

  const email = typeof body.email === "string" ? body.email.trim() : "";
  const role: Role = isRole(body.role) ? body.role : "member";
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return NextResponse.json({ error: "有効なメールアドレスを入力してください" }, { status: 400 });
  }

  const { admin, orgId } = g;
  let status: "added" | "invited" = "added";
  let inviteLink: string | null = null;
  let targetId = await findUserIdByEmail(admin, email);

  if (!targetId) {
    // 未登録: generateLink(invite) でユーザー作成＋共有リンク取得（SMTP未設定でも渡せる）
    // SMTP設定済みなら Supabase が招待メールも送る。
    const gen = await admin.auth.admin.generateLink({ type: "invite", email });
    if (!gen.error && gen.data?.user) {
      targetId = gen.data.user.id;
      inviteLink = gen.data.properties?.action_link ?? null;
    } else {
      // フォールバック: 未確認ユーザーを作成し、マジックリンクを発行
      const created = await admin.auth.admin.createUser({ email, email_confirm: false });
      if (!created.data?.user) {
        return NextResponse.json({ error: "ユーザーの招待に失敗しました" }, { status: 502 });
      }
      targetId = created.data.user.id;
      const ml = await admin.auth.admin
        .generateLink({ type: "magiclink", email })
        .catch(() => null);
      inviteLink = ml?.data?.properties?.action_link ?? null;
    }
    status = "invited";
  }

  const { error: upErr } = await admin
    .from("organization_members")
    .upsert({ organization_id: orgId, user_id: targetId, role }, { onConflict: "organization_id,user_id" });
  if (upErr) return NextResponse.json({ error: `追加に失敗しました: ${upErr.message}` }, { status: 500 });

  return NextResponse.json({ status, inviteLink, member: { userId: targetId, email, role } });
}

// ---- ロール変更 ----
export async function PATCH(req: Request) {
  const body = await req.json().catch(() => ({}));
  const g = await guard(body.organizationId);
  if (!g.ok) return g.res;

  const userId = typeof body.userId === "string" ? body.userId : "";
  const role: Role | null = isRole(body.role) ? body.role : null;
  if (!userId || !role) return NextResponse.json({ error: "userId と role が必要です" }, { status: 400 });

  const { admin, orgId } = g;
  const { data: cur } = await admin
    .from("organization_members")
    .select("role")
    .eq("organization_id", orgId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!cur) return NextResponse.json({ error: "対象メンバーが見つかりません" }, { status: 404 });

  // 最後のadminをmemberに降格させない（ロックアウト防止）
  if (cur.role === "admin" && role === "member" && (await countAdmins(admin, orgId)) <= 1) {
    return NextResponse.json({ error: "最後の管理者を降格することはできません" }, { status: 409 });
  }

  const { error } = await admin
    .from("organization_members")
    .update({ role })
    .eq("organization_id", orgId)
    .eq("user_id", userId);
  if (error) return NextResponse.json({ error: `変更に失敗しました: ${error.message}` }, { status: 500 });
  return NextResponse.json({ ok: true });
}

// ---- 削除 ----
export async function DELETE(req: Request) {
  const body = await req.json().catch(() => ({}));
  const g = await guard(body.organizationId);
  if (!g.ok) return g.res;

  const userId = typeof body.userId === "string" ? body.userId : "";
  if (!userId) return NextResponse.json({ error: "userId が必要です" }, { status: 400 });

  const { admin, orgId } = g;
  const { data: cur } = await admin
    .from("organization_members")
    .select("role")
    .eq("organization_id", orgId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!cur) return NextResponse.json({ error: "対象メンバーが見つかりません" }, { status: 404 });

  // 最後のadminは削除させない（ロックアウト防止）
  if (cur.role === "admin" && (await countAdmins(admin, orgId)) <= 1) {
    return NextResponse.json({ error: "最後の管理者は削除できません" }, { status: 409 });
  }

  const { error } = await admin
    .from("organization_members")
    .delete()
    .eq("organization_id", orgId)
    .eq("user_id", userId);
  if (error) return NextResponse.json({ error: `削除に失敗しました: ${error.message}` }, { status: 500 });
  return NextResponse.json({ ok: true });
}
