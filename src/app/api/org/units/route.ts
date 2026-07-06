import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { getCaller, isOrgAdmin, orgIdForProperty, orgIdForUnit } from "@/lib/admin/orgAccess";
import { validateLayout } from "@/lib/areas";

export const runtime = "nodejs";

function needServiceRole() {
  return !process.env.SUPABASE_SERVICE_ROLE_KEY
    ? NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY が未設定です" }, { status: 500 })
    : null;
}

// 部屋の作成（物件の組織adminのみ）
export async function POST(req: Request) {
  const sr = needServiceRole();
  if (sr) return sr;
  const body = await req.json().catch(() => ({}));
  const propertyId = typeof body.propertyId === "string" ? body.propertyId : "";
  const roomLabel = typeof body.roomLabel === "string" ? body.roomLabel.trim() : "";
  const layoutType = typeof body.layoutType === "string" ? body.layoutType.trim() : "";
  if (!propertyId || !roomLabel) {
    return NextResponse.json({ error: "部屋名（号室）は必須です" }, { status: 400 });
  }

  const user = await getCaller();
  if (!user) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const admin = createSupabaseAdmin();
  const orgId = await orgIdForProperty(admin, propertyId);
  if (!orgId || !(await isOrgAdmin(admin, orgId, user.id))) {
    return NextResponse.json({ error: "この物件の管理権限がありません" }, { status: 403 });
  }

  const { data, error } = await admin
    .from("units")
    .insert({ property_id: propertyId, room_label: roomLabel, layout_type: layoutType || null })
    .select("id, room_label, layout_type")
    .single();
  if (error || !data) {
    return NextResponse.json({ error: `作成に失敗しました: ${error?.message ?? "unknown"}` }, { status: 500 });
  }
  return NextResponse.json({ unit: data });
}

// 部屋の編集（号室 / タイプ / レイアウト）
export async function PATCH(req: Request) {
  const sr = needServiceRole();
  if (sr) return sr;
  const body = await req.json().catch(() => ({}));
  const unitId = typeof body.unitId === "string" ? body.unitId : "";
  if (!unitId) return NextResponse.json({ error: "unitId が必要です" }, { status: 400 });

  const user = await getCaller();
  if (!user) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const admin = createSupabaseAdmin();
  const orgId = await orgIdForUnit(admin, unitId);
  if (!orgId || !(await isOrgAdmin(admin, orgId, user.id))) {
    return NextResponse.json({ error: "この部屋の管理権限がありません" }, { status: 403 });
  }

  const patch: Record<string, unknown> = {};
  if (typeof body.roomLabel === "string" && body.roomLabel.trim()) patch.room_label = body.roomLabel.trim();
  if (typeof body.layoutType === "string") patch.layout_type = body.layoutType.trim() || null;
  if ("layoutConfig" in body) {
    if (body.layoutConfig === null) {
      patch.layout_config = null; // 既定レイアウトへフォールバック
    } else {
      const v = validateLayout(body.layoutConfig);
      if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
      patch.layout_config = v.layout;
    }
  }
  if (Object.keys(patch).length === 0) return NextResponse.json({ error: "変更内容がありません" }, { status: 400 });

  const { error } = await admin.from("units").update(patch).eq("id", unitId);
  if (error) return NextResponse.json({ error: `更新に失敗しました: ${error.message}` }, { status: 500 });
  return NextResponse.json({ ok: true });
}

// 部屋の削除（提出があれば拒否）
export async function DELETE(req: Request) {
  const sr = needServiceRole();
  if (sr) return sr;
  const body = await req.json().catch(() => ({}));
  const unitId = typeof body.unitId === "string" ? body.unitId : "";
  if (!unitId) return NextResponse.json({ error: "unitId が必要です" }, { status: 400 });

  const user = await getCaller();
  if (!user) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const admin = createSupabaseAdmin();
  const orgId = await orgIdForUnit(admin, unitId);
  if (!orgId || !(await isOrgAdmin(admin, orgId, user.id))) {
    return NextResponse.json({ error: "この部屋の管理権限がありません" }, { status: 403 });
  }

  const { count } = await admin
    .from("inspections")
    .select("id", { count: "exact", head: true })
    .eq("unit_id", unitId);
  if ((count ?? 0) > 0) {
    return NextResponse.json({ error: "提出済みの記録があるため削除できません" }, { status: 409 });
  }

  const { error } = await admin.from("units").delete().eq("id", unitId);
  if (error) return NextResponse.json({ error: `削除に失敗しました: ${error.message}` }, { status: 500 });
  return NextResponse.json({ ok: true });
}
