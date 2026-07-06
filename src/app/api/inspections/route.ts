import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { tokenRequired, validateInspectionToken } from "@/lib/links";
import { notifySubmission, baseUrlFromRequest, type OrgNotifyConfig } from "@/lib/notify";

export const runtime = "nodejs";

const BUCKET = "inspection-photos";

interface ReportPayload {
  point: string;
  symptoms: string[];
  comment: string;
  aiAssisted?: boolean;
  aiDraft?: unknown;
  photoKeys: string[];
}
interface AreaPayload {
  areaKey: string;
  confirmed: boolean;
  reports: ReportPayload[];
}
interface Payload {
  unitId: string;
  resident: { name: string; phone: string; date: string };
  areas: AreaPayload[];
  token?: string;
}

export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "リクエストの形式が不正です" }, { status: 400 });
  }

  const raw = form.get("payload");
  if (typeof raw !== "string") {
    return NextResponse.json({ error: "payload がありません" }, { status: 400 });
  }

  let payload: Payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "payload の解析に失敗しました" }, { status: 400 });
  }

  const { unitId, resident } = payload;
  if (!unitId || !resident?.name?.trim() || !resident?.date) {
    return NextResponse.json({ error: "必須項目が不足しています" }, { status: 400 });
  }

  // トークン検証（本番は必須）。無効なら送信不可。
  let linkId: string | null = null;
  let linkUseCount = 0;
  if (tokenRequired()) {
    const link = await validateInspectionToken(unitId, payload.token);
    if (!link) {
      return NextResponse.json({ error: "リンクが無効か、期限切れ・失効しています" }, { status: 403 });
    }
    linkId = link.id;
    linkUseCount = link.use_count;
  }

  const supabase = createSupabaseAdmin();

  // 1) inspection
  const { data: inspection, error: insErr } = await supabase
    .from("inspections")
    .insert({
      unit_id: unitId,
      resident_name: resident.name.trim(),
      resident_phone: resident.phone?.trim() || null,
      confirmed_on: resident.date,
      status: "submitted",
      link_id: linkId,
    })
    .select("id")
    .single();

  if (insErr || !inspection) {
    return NextResponse.json(
      { error: `保存に失敗しました: ${insErr?.message ?? "unknown"}` },
      { status: 500 },
    );
  }
  const inspectionId = inspection.id as string;

  // 2) confirmed areas
  const areaRows = payload.areas.map((a) => ({
    inspection_id: inspectionId,
    area_key: a.areaKey,
    confirmed: a.confirmed,
  }));
  if (areaRows.length) {
    await supabase.from("inspection_areas").insert(areaRows);
  }

  // 3) items + photos
  let sort = 0;
  for (const area of payload.areas) {
    for (const rep of area.reports) {
      const { data: item, error: itemErr } = await supabase
        .from("inspection_items")
        .insert({
          inspection_id: inspectionId,
          area_key: area.areaKey,
          point: rep.point || null,
          symptoms: rep.symptoms ?? [],
          comment: rep.comment || null,
          ai_assisted: !!rep.aiAssisted,
          ai_draft: rep.aiDraft ?? null,
          sort_order: sort++,
        })
        .select("id")
        .single();

      if (itemErr || !item) continue;
      const itemId = item.id as string;

      for (const key of rep.photoKeys) {
        const file = form.get(key);
        if (!(file instanceof File)) continue;
        const safeName = file.name.replace(/[^\w.\-]/g, "_");
        const path = `${inspectionId}/${itemId}/${crypto.randomUUID()}-${safeName}`;
        const { error: upErr } = await supabase.storage
          .from(BUCKET)
          .upload(path, file, { contentType: file.type || "image/jpeg", upsert: false });
        if (!upErr) {
          await supabase.from("item_photos").insert({ item_id: itemId, storage_path: path });
        }
      }
    }
  }

  // リンクの利用記録を更新
  if (linkId) {
    await supabase
      .from("inspection_links")
      .update({ use_count: linkUseCount + 1, last_used_at: new Date().toISOString() })
      .eq("id", linkId);
  }

  // 提出時の通知（組織に通知先が設定されていれば送る。失敗しても提出は成功）
  try {
    const { data: urow } = await supabase
      .from("units")
      .select("room_label, properties(name, organizations(notify_slack_webhook, notify_email))")
      .eq("id", unitId)
      .maybeSingle();
    const propRel = urow ? (Array.isArray(urow.properties) ? urow.properties[0] : urow.properties) : null;
    const orgRel = propRel ? (Array.isArray(propRel.organizations) ? propRel.organizations[0] : propRel.organizations) : null;
    const cfg = (orgRel ?? null) as OrgNotifyConfig | null;
    if (cfg && (cfg.notify_slack_webhook || cfg.notify_email)) {
      const reportCount = payload.areas.reduce((n, a) => n + a.reports.length, 0);
      await notifySubmission(cfg, {
        propertyName: propRel?.name ?? "物件",
        roomLabel: urow?.room_label ?? "",
        residentName: resident.name.trim(),
        confirmedOn: resident.date,
        reportCount,
        inspectionId,
        baseUrl: baseUrlFromRequest(req),
      });
    }
  } catch (e) {
    console.error("notify failed", e);
  }

  return NextResponse.json({ id: inspectionId });
}
