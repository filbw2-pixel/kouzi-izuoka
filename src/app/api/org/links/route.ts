import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServer } from "@/lib/supabase/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

// 呼び出し元が unit の所属組織のメンバーであることを確認する
async function guardUnit(unitId: unknown): Promise<
  | { ok: true; admin: SupabaseClient; userId: string; unitId: string }
  | { ok: false; res: NextResponse }
> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { ok: false, res: NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY が未設定です" }, { status: 500 }) };
  }
  if (typeof unitId !== "string" || !unitId) {
    return { ok: false, res: NextResponse.json({ error: "unitId が必要です" }, { status: 400 }) };
  }
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, res: NextResponse.json({ error: "ログインが必要です" }, { status: 401 }) };

  const admin = createSupabaseAdmin();
  const { data: unit } = await admin
    .from("units")
    .select("id, properties(organization_id)")
    .eq("id", unitId)
    .maybeSingle();
  const prop = unit ? (Array.isArray(unit.properties) ? unit.properties[0] : unit.properties) : null;
  const orgId = prop?.organization_id as string | undefined;
  if (!orgId) return { ok: false, res: NextResponse.json({ error: "対象の部屋が見つかりません" }, { status: 404 }) };

  const { data: me } = await admin
    .from("organization_members")
    .select("role")
    .eq("organization_id", orgId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!me) return { ok: false, res: NextResponse.json({ error: "この物件を管理する権限がありません" }, { status: 403 }) };

  return { ok: true, admin, userId: user.id, unitId };
}

// ---- リンク発行 ----
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const g = await guardUnit(body.unitId);
  if (!g.ok) return g.res;

  const days = Number(body.expiresInDays);
  const expiresAt =
    Number.isFinite(days) && days > 0 ? new Date(Date.now() + days * 86400_000).toISOString() : null;
  const maxUses = body.singleUse === true ? 1 : null;
  const token = randomBytes(24).toString("base64url");

  const { data, error } = await g.admin
    .from("inspection_links")
    .insert({ token, unit_id: g.unitId, created_by: g.userId, expires_at: expiresAt, max_uses: maxUses })
    .select("id, token, unit_id, expires_at, use_count, last_used_at, max_uses")
    .single();
  if (error || !data) {
    return NextResponse.json({ error: `発行に失敗しました: ${error?.message ?? "unknown"}` }, { status: 500 });
  }
  return NextResponse.json({ link: data });
}

// ---- リンク失効 ----
export async function DELETE(req: Request) {
  const body = await req.json().catch(() => ({}));
  const linkId = typeof body.id === "string" ? body.id : "";
  if (!linkId) return NextResponse.json({ error: "id が必要です" }, { status: 400 });

  // リンク → unit を引いて権限確認
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY が未設定です" }, { status: 500 });
  }
  const admin = createSupabaseAdmin();
  const { data: link } = await admin
    .from("inspection_links")
    .select("id, unit_id")
    .eq("id", linkId)
    .maybeSingle();
  if (!link) return NextResponse.json({ error: "リンクが見つかりません" }, { status: 404 });

  const g = await guardUnit(link.unit_id);
  if (!g.ok) return g.res;

  const { error } = await g.admin.from("inspection_links").update({ revoked: true }).eq("id", linkId);
  if (error) return NextResponse.json({ error: `失効に失敗しました: ${error.message}` }, { status: 500 });
  return NextResponse.json({ ok: true });
}
