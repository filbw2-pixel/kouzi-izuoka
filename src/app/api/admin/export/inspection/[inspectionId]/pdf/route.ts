import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { createSupabaseServer } from "@/lib/supabase/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { orgIdForInspection } from "@/lib/admin/orgAccess";
import { resolveLayout } from "@/lib/areas";
import { statusLabel } from "@/lib/status";
import { buildInspectionPdf, type PdfArea, type PdfItem } from "@/lib/pdf/inspectionPdf";

export const runtime = "nodejs";

const BUCKET = "inspection-photos";
const SIGN_TTL = 600;
const MAX_PHOTOS = 80;
const FONT_PATH = path.join(process.cwd(), "src/server/fonts/SawarabiGothic-Regular.ttf");

interface Item {
  area_key: string;
  point: string | null;
  symptoms: string[] | null;
  comment: string | null;
  sort_order: number;
  item_photos: { id: string; storage_path: string }[];
}
type PropRef = { name: string; lessor: string } | { name: string; lessor: string }[] | null;
interface Row {
  resident_name: string;
  resident_phone: string | null;
  confirmed_on: string;
  submitted_at: string;
  status: string | null;
  assignee_id: string | null;
  units: { room_label: string; layout_type: string | null; layout_config: unknown; properties: PropRef } | null;
  inspection_items: Item[];
  inspection_areas: { area_key: string; confirmed: boolean }[];
}

export async function GET(_req: Request, { params }: { params: Promise<{ inspectionId: string }> }) {
  const { inspectionId } = await params;

  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { data } = await supabase
    .from("inspections")
    .select(
      "resident_name, resident_phone, confirmed_on, submitted_at, status, assignee_id, units(room_label, layout_type, layout_config, properties(name, lessor)), inspection_items(area_key, point, symptoms, comment, sort_order, item_photos(id, storage_path)), inspection_areas(area_key, confirmed)",
    )
    .eq("id", inspectionId)
    .single();
  if (!data) return NextResponse.json({ error: "not found" }, { status: 404 });
  const row = data as unknown as Row;

  if (!fs.existsSync(FONT_PATH)) {
    return NextResponse.json(
      { error: "PDF用フォントが見つかりません。印刷ビュー（/admin/[id]/print）をご利用ください。" },
      { status: 500 },
    );
  }

  const prop = Array.isArray(row.units?.properties) ? row.units?.properties[0] : row.units?.properties;
  const layout = resolveLayout(row.units?.layout_config);
  const areaMeta = new Map(layout.areas.map((a, i) => [a.id, { name: a.name, order: i }]));
  const areaName = (k: string) => areaMeta.get(k)?.name ?? k;

  // 部屋ごとに整理（レイアウト順→その他）
  const itemsByArea = new Map<string, Item[]>();
  for (const it of row.inspection_items) {
    const arr = itemsByArea.get(it.area_key) ?? [];
    arr.push(it);
    itemsByArea.set(it.area_key, arr);
  }
  const confirmed = new Set(row.inspection_areas.filter((a) => a.confirmed).map((a) => a.area_key));
  const present = (k: string) => confirmed.has(k) || itemsByArea.has(k);
  const inLayout = layout.areas.map((a) => a.id).filter(present);
  const extra = [...new Set([...itemsByArea.keys(), ...confirmed])].filter((k) => !areaMeta.has(k));
  const orderedKeys = [...inLayout, ...extra];

  const areas: PdfArea[] = orderedKeys.map((key) => {
    const items = (itemsByArea.get(key) ?? [])
      .slice()
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map<PdfItem>((it) => ({
        point: it.point ?? "",
        symptoms: it.symptoms ?? [],
        comment: it.comment ?? "",
        photoPaths: it.item_photos.map((p) => p.storage_path),
      }));
    return { name: areaName(key), items, confirmed: confirmed.has(key) };
  });

  // 担当者メール（任意・service role）
  let assigneeEmail: string | null = null;
  if (row.assignee_id && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const admin = createSupabaseAdmin();
    const orgId = await orgIdForInspection(admin, inspectionId);
    if (orgId) {
      const { data: mem } = await admin.rpc("org_members_page", { p_org: orgId, p_q: "", p_limit: 1000, p_offset: 0 });
      assigneeEmail = ((mem ?? []) as { user_id: string; email: string }[]).find((m) => m.user_id === row.assignee_id)?.email ?? null;
    }
  }

  // 写真の実体を取得（署名付きURL→バイト列）
  const allPaths = row.inspection_items.flatMap((it) => it.item_photos.map((p) => p.storage_path)).slice(0, MAX_PHOTOS);
  const photos = new Map<string, Uint8Array>();
  if (allPaths.length) {
    const { data: signed } = await supabase.storage.from(BUCKET).createSignedUrls(allPaths, SIGN_TTL);
    await Promise.all(
      (signed ?? []).map(async (s) => {
        if (!s.signedUrl || !s.path) return;
        try {
          const res = await fetch(s.signedUrl);
          if (res.ok) photos.set(s.path, new Uint8Array(await res.arrayBuffer()));
        } catch {
          /* skip */
        }
      }),
    );
  }

  const fontBytes = new Uint8Array(fs.readFileSync(FONT_PATH));
  const pdf = await buildInspectionPdf(
    {
      propertyName: prop?.name ?? "物件",
      roomLabel: row.units?.room_label ?? "",
      lessor: prop?.lessor ?? "—",
      layoutType: row.units?.layout_type ?? null,
      residentName: row.resident_name,
      residentPhone: row.resident_phone,
      confirmedOn: row.confirmed_on,
      submittedAt: new Date(row.submitted_at).toLocaleString("ja-JP"),
      statusLabel: statusLabel(row.status),
      assigneeEmail,
      areas,
      generatedAt: new Date().toLocaleString("ja-JP"),
    },
    fontBytes,
    photos,
  );

  const fname = `提出_${prop?.name ?? "物件"}_${row.units?.room_label ?? ""}.pdf`;
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(fname)}`,
      "Cache-Control": "no-store",
    },
  });
}
