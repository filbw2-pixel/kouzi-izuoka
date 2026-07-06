import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { getCaller, isOrgAdmin } from "@/lib/admin/orgAccess";

export const runtime = "nodejs";

function needServiceRole() {
  return !process.env.SUPABASE_SERVICE_ROLE_KEY
    ? NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY が未設定です" }, { status: 500 })
    : null;
}

// 組織の作成（ログインユーザーなら誰でも。作成者は admin になる）
export async function POST(req: Request) {
  const sr = needServiceRole();
  if (sr) return sr;
  const body = await req.json().catch(() => ({}));
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) return NextResponse.json({ error: "組織名は必須です" }, { status: 400 });

  const user = await getCaller();
  if (!user) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });

  const admin = createSupabaseAdmin();
  const { data: org, error } = await admin
    .from("organizations")
    .insert({ name })
    .select("id, name")
    .single();
  if (error || !org) {
    return NextResponse.json({ error: `作成に失敗しました: ${error?.message ?? "unknown"}` }, { status: 500 });
  }

  const { error: mErr } = await admin
    .from("organization_members")
    .insert({ organization_id: org.id, user_id: user.id, role: "admin" });
  if (mErr) {
    await admin.from("organizations").delete().eq("id", org.id); // ベストエフォートのロールバック
    return NextResponse.json({ error: `所属登録に失敗しました: ${mErr.message}` }, { status: 500 });
  }

  return NextResponse.json({
    organization: { id: org.id, name: org.name, role: "admin", property_count: 0, member_count: 1 },
  });
}

// 組織の設定変更（名称・通知先。admin のみ）
export async function PATCH(req: Request) {
  const sr = needServiceRole();
  if (sr) return sr;
  const body = await req.json().catch(() => ({}));
  const organizationId = typeof body.organizationId === "string" ? body.organizationId : "";
  if (!organizationId) return NextResponse.json({ error: "organizationId が必要です" }, { status: 400 });

  const user = await getCaller();
  if (!user) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const admin = createSupabaseAdmin();
  if (!(await isOrgAdmin(admin, organizationId, user.id))) {
    return NextResponse.json({ error: "この組織の管理権限がありません" }, { status: 403 });
  }

  const patch: Record<string, unknown> = {};
  if (typeof body.name === "string" && body.name.trim()) patch.name = body.name.trim();
  if ("notifySlackWebhook" in body) {
    const w = typeof body.notifySlackWebhook === "string" ? body.notifySlackWebhook.trim() : "";
    if (w && !/^https:\/\//.test(w)) {
      return NextResponse.json({ error: "Webhook URL は https:// で始まる必要があります" }, { status: 400 });
    }
    patch.notify_slack_webhook = w || null;
  }
  if ("notifyEmail" in body) {
    const em = typeof body.notifyEmail === "string" ? body.notifyEmail.trim() : "";
    if (em && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) {
      return NextResponse.json({ error: "メールアドレスの形式が不正です" }, { status: 400 });
    }
    patch.notify_email = em || null;
  }
  if (Object.keys(patch).length === 0) return NextResponse.json({ error: "変更内容がありません" }, { status: 400 });

  const { error } = await admin.from("organizations").update(patch).eq("id", organizationId);
  if (error) return NextResponse.json({ error: `更新に失敗しました: ${error.message}` }, { status: 500 });
  return NextResponse.json({ ok: true });
}

// 組織の削除（物件が残っていれば拒否・admin のみ）
export async function DELETE(req: Request) {
  const sr = needServiceRole();
  if (sr) return sr;
  const body = await req.json().catch(() => ({}));
  const organizationId = typeof body.organizationId === "string" ? body.organizationId : "";
  if (!organizationId) return NextResponse.json({ error: "organizationId が必要です" }, { status: 400 });

  const user = await getCaller();
  if (!user) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const admin = createSupabaseAdmin();
  if (!(await isOrgAdmin(admin, organizationId, user.id))) {
    return NextResponse.json({ error: "この組織の管理権限がありません" }, { status: 403 });
  }

  const { count } = await admin
    .from("properties")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organizationId);
  if ((count ?? 0) > 0) {
    return NextResponse.json({ error: "先に物件を移動または削除してください" }, { status: 409 });
  }

  const { error } = await admin.from("organizations").delete().eq("id", organizationId);
  if (error) return NextResponse.json({ error: `削除に失敗しました: ${error.message}` }, { status: 500 });
  return NextResponse.json({ ok: true });
}
