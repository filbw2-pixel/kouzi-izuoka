import { NextResponse } from "next/server";
import { createSupabaseServer } from "@/lib/supabase/server";
import { toCsv, csvHeaders, type CsvCell } from "@/lib/csv";
import { parseInspectionFilters, applyInspectionFilters } from "@/lib/admin/inspectionFilter";

export const runtime = "nodejs";

type PropRef = { name: string } | { name: string }[] | null;
interface Row {
  id: string;
  resident_name: string;
  resident_phone: string | null;
  confirmed_on: string;
  submitted_at: string;
  units: { room_label: string; properties: PropRef } | null;
  inspection_items: { id: string; ai_assisted: boolean }[];
}

export async function GET(req: Request) {
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const sp = Object.fromEntries(new URL(req.url).searchParams.entries());
  const filters = parseInspectionFilters(sp);

  let query = supabase
    .from("inspections")
    .select("id, resident_name, resident_phone, confirmed_on, submitted_at, units(room_label, properties(name)), inspection_items(id, ai_assisted)")
    .order("submitted_at", { ascending: false })
    .limit(5000);
  query = applyInspectionFilters(query, filters, user.id);
  const { data } = await query;

  const rows = (data ?? []) as unknown as Row[];
  const header = ["提出日時", "物件", "号室", "氏名", "電話", "確認日", "報告件数", "AI件数"];
  const out: CsvCell[][] = [header];

  for (const r of rows) {
    const prop = Array.isArray(r.units?.properties) ? r.units?.properties[0] : r.units?.properties;
    const count = r.inspection_items?.length ?? 0;
    const ai = r.inspection_items?.filter((i) => i.ai_assisted).length ?? 0;
    out.push([
      new Date(r.submitted_at).toLocaleString("ja-JP"),
      prop?.name ?? "",
      r.units?.room_label ?? "",
      r.resident_name,
      r.resident_phone ?? "",
      r.confirmed_on,
      count,
      ai,
    ]);
  }

  const fname = `提出一覧_${new Date().toISOString().slice(0, 10)}.csv`;
  return new NextResponse(toCsv(out), { headers: csvHeaders(fname) });
}
