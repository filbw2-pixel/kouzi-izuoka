import { NextResponse } from "next/server";
import { createSupabaseServer } from "@/lib/supabase/server";
import { resolveLayout } from "@/lib/areas";
import { toCsv, csvHeaders, type CsvCell } from "@/lib/csv";

export const runtime = "nodejs";

interface Item {
  area_key: string;
  point: string | null;
  symptoms: string[] | null;
  comment: string | null;
  ai_assisted: boolean;
  sort_order: number;
  item_photos: { id: string }[];
}
interface Area {
  area_key: string;
  confirmed: boolean;
}
type PropRef = { name: string } | { name: string }[] | null;
interface Row {
  resident_name: string;
  resident_phone: string | null;
  confirmed_on: string;
  submitted_at: string;
  units: { room_label: string; layout_config: unknown; properties: PropRef } | null;
  inspection_items: Item[];
  inspection_areas: Area[];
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
      "resident_name, resident_phone, confirmed_on, submitted_at, units(room_label, layout_config, properties(name)), inspection_items(area_key, point, symptoms, comment, ai_assisted, sort_order, item_photos(id)), inspection_areas(area_key, confirmed)",
    )
    .eq("id", inspectionId)
    .single();

  if (!data) return NextResponse.json({ error: "not found" }, { status: 404 });
  const row = data as unknown as Row;

  const layout = resolveLayout(row.units?.layout_config);
  const areaMeta = new Map(layout.areas.map((a, i) => [a.id, { name: a.name, order: i }]));
  const areaName = (k: string) => areaMeta.get(k)?.name ?? k;
  const prop = Array.isArray(row.units?.properties) ? row.units?.properties[0] : row.units?.properties;

  const meta: CsvCell[] = [
    prop?.name ?? "",
    row.units?.room_label ?? "",
    row.resident_name,
    row.resident_phone ?? "",
    row.confirmed_on,
    new Date(row.submitted_at).toLocaleString("ja-JP"),
  ];
  const header = ["物件", "号室", "氏名", "電話", "確認日", "提出日時", "部屋", "箇所", "状態", "コメント", "AI下書き", "写真枚数"];
  const rows: CsvCell[][] = [header];

  const items = [...row.inspection_items].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const withItems = new Set(items.map((i) => i.area_key));
  for (const it of items) {
    rows.push([
      ...meta,
      areaName(it.area_key),
      it.point ?? "",
      (it.symptoms ?? []).join(" / "),
      it.comment ?? "",
      it.ai_assisted ? "はい" : "",
      (it.item_photos ?? []).length,
    ]);
  }
  for (const a of row.inspection_areas ?? []) {
    if (a.confirmed && !withItems.has(a.area_key)) {
      rows.push([...meta, areaName(a.area_key), "", "", "異常なし", "", 0]);
    }
  }

  const fname = `提出_${prop?.name ?? "物件"}_${row.units?.room_label ?? ""}.csv`;
  return new NextResponse(toCsv(rows), { headers: csvHeaders(fname) });
}
