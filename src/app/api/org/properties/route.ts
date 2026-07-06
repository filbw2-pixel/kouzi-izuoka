import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { getCaller, isOrgAdmin, orgIdForProperty } from "@/lib/admin/orgAccess";

export const runtime = "nodejs";

function needServiceRole() {
  return !process.env.SUPABASE_SERVICE_ROLE_KEY
    ? NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY が未設定です" }, { status: 500 })
    : null;
}

// 物件の作成（組織adminのみ）
export async function POST(req: Request) {
  const sr = needServiceRole();
  if (sr) return sr;
  const body = await req.json().catch(() => ({}));
  const organizationId = typeof body.organizationId === "string" ? body.organizationId : "";
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const lessor = typeof body.lessor === "string" ? body.lessor.trim() : "";
  if (!organizationId || !name) {
    return NextResponse.json({ error: "物件名は必須です" }, { status: 400 });
  }

  const user = await getCaller();
  if (!user) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const admin = createSupabaseAdmin();
  if (!(await isOrgAdmin(admin, organizationId, user.id))) {
    return NextResponse.json({ error: "この組織の管理権限がありません" }, { status: 403 });
  }

  const { data, error } = await admin
    .from("properties")
    .insert({ organization_id: organizationId, name, lessor: lessor || name })
    .select("id, name, lessor")
    .single();
  if (error || !data) {
    return NextResponse.json({ error: `作成に失敗しました: ${error?.message ?? "unknown"}` }, { status: 500 });
  }
  return NextResponse.json({ property: data });
}

// 物件の編集
export async function PATCH(req: Request) {
  const sr = needServiceRole();
  if (sr) return sr;
  const body = await req.json().catch(() => ({}));
  const propertyId = typeof body.propertyId === "string" ? body.propertyId : "";
  if (!propertyId) return NextResponse.json({ error: "propertyId が必要です" }, { status: 400 });

  const user = await getCaller();
  if (!user) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const admin = createSupabaseAdmin();
  const orgId = await orgIdForProperty(admin, propertyId);
  if (!orgId || !(await isOrgAdmin(admin, orgId, user.id))) {
    return NextResponse.json({ error: "この物件の管理権限がありません" }, { status: 403 });
  }

  const patch: Record<string, unknown> = {};
  if (typeof body.name === "string" && body.name.trim()) patch.name = body.name.trim();
  if (typeof body.lessor === "string") patch.lessor = body.lessor.trim() || null;

  // 別組織への移動: 移動元・移動先ともに admin であること
  if (typeof body.organizationId === "string" && body.organizationId && body.organizationId !== orgId) {
    if (!(await isOrgAdmin(admin, body.organizationId, user.id))) {
      return NextResponse.json({ error: "移動先の組織の管理権限がありません" }, { status: 403 });
    }
    patch.organization_id = body.organizationId;
  }

  if (Object.keys(patch).length === 0) return NextResponse.json({ error: "変更内容がありません" }, { status: 400 });

  const { error } = await admin.from("properties").update(patch).eq("id", propertyId);
  if (error) return NextResponse.json({ error: `更新に失敗しました: ${error.message}` }, { status: 500 });
  return NextResponse.json({ ok: true });
}

// 物件の削除（部屋が残っていれば拒否）
export async function DELETE(req: Request) {
  const sr = needServiceRole();
  if (sr) return sr;
  const body = await req.json().catch(() => ({}));
  const propertyId = typeof body.propertyId === "string" ? body.propertyId : "";
  if (!propertyId) return NextResponse.json({ error: "propertyId が必要です" }, { status: 400 });

  const user = await getCaller();
  if (!user) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const admin = createSupabaseAdmin();
  const orgId = await orgIdForProperty(admin, propertyId);
  if (!orgId || !(await isOrgAdmin(admin, orgId, user.id))) {
    return NextResponse.json({ error: "この物件の管理権限がありません" }, { status: 403 });
  }

  const { count } = await admin
    .from("units")
    .select("id", { count: "exact", head: true })
    .eq("property_id", propertyId);
  if ((count ?? 0) > 0) {
    return NextResponse.json({ error: "先に部屋をすべて削除してください" }, { status: 409 });
  }

  const { error } = await admin.from("properties").delete().eq("id", propertyId);
  if (error) return NextResponse.json({ error: `削除に失敗しました: ${error.message}` }, { status: 500 });
  return NextResponse.json({ ok: true });
}
