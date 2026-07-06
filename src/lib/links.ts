import { createSupabaseAdmin } from "@/lib/supabase/admin";

// トークン必須かどうか（本番は必須。ローカル開発では INSPECT_REQUIRE_TOKEN=false で無効化可）
export function tokenRequired(): boolean {
  return process.env.INSPECT_REQUIRE_TOKEN !== "false";
}

export interface ValidLink {
  id: string;
  unit_id: string;
  use_count: number;
}

// 入居者トークンを検証する（サーバー専用）。有効ならリンク行、無効なら null。
export async function validateInspectionToken(
  unitId: string,
  token: string | undefined | null,
): Promise<ValidLink | null> {
  if (!token) return null;
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return null; // 検証にはサーバーキーが必要
  const admin = createSupabaseAdmin();
  const { data } = await admin
    .from("inspection_links")
    .select("id, unit_id, revoked, expires_at, use_count, max_uses")
    .eq("token", token)
    .eq("unit_id", unitId)
    .maybeSingle();

  if (!data) return null;
  if (data.revoked) return null;
  if (data.expires_at && new Date(data.expires_at).getTime() < Date.now()) return null;
  if (data.max_uses != null && (data.use_count ?? 0) >= data.max_uses) return null; // 回数上限に到達
  return { id: data.id, unit_id: data.unit_id, use_count: data.use_count ?? 0 };
}
