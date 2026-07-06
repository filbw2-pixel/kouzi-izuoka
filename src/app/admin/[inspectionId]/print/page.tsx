import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { createSupabaseServer } from "@/lib/supabase/server";
import { resolveLayout } from "@/lib/areas";
import { PrintButton } from "@/components/admin/PrintButton";

export const dynamic = "force-dynamic";

const BUCKET = "inspection-photos";
const SIGN_TTL = 600;

interface Item {
  id: string;
  area_key: string;
  point: string | null;
  symptoms: string[] | null;
  comment: string | null;
  ai_assisted: boolean;
  sort_order: number;
  item_photos: { id: string; storage_path: string }[];
}
interface Area {
  area_key: string;
  confirmed: boolean;
}
type PropRef = { name: string; lessor: string } | { name: string; lessor: string }[] | null;
interface Row {
  resident_name: string;
  resident_phone: string | null;
  confirmed_on: string;
  submitted_at: string;
  units: { room_label: string; layout_type: string | null; layout_config: unknown; properties: PropRef } | null;
  inspection_items: Item[];
  inspection_areas: Area[];
}

export default async function PrintPage({ params }: { params: Promise<{ inspectionId: string }> }) {
  const { inspectionId } = await params;
  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/admin/login?redirect=/admin/${inspectionId}/print`);

  const { data } = await supabase
    .from("inspections")
    .select(
      "resident_name, resident_phone, confirmed_on, submitted_at, units(room_label, layout_type, layout_config, properties(name, lessor)), inspection_items(id, area_key, point, symptoms, comment, ai_assisted, sort_order, item_photos(id, storage_path)), inspection_areas(area_key, confirmed)",
    )
    .eq("id", inspectionId)
    .single();

  if (!data) {
    return (
      <main className="mx-auto max-w-2xl px-6 py-16 text-center font-sans">
        <p className="text-sm text-ink-soft">提出が見つかりませんでした。</p>
        <Link href="/admin" className="mt-3 inline-block text-sm font-semibold text-hanko">一覧へ</Link>
      </main>
    );
  }
  const row = data as unknown as Row;
  const prop = Array.isArray(row.units?.properties) ? row.units?.properties[0] : row.units?.properties;

  const layout = resolveLayout(row.units?.layout_config);
  const areaMeta = new Map(layout.areas.map((a, i) => [a.id, { name: a.name, sub: a.sub, order: i }]));
  const areaName = (k: string) => areaMeta.get(k)?.name ?? k;

  const allPaths = row.inspection_items.flatMap((it) => it.item_photos.map((p) => p.storage_path));
  const signed = new Map<string, string>();
  if (allPaths.length) {
    const { data: urls } = await supabase.storage.from(BUCKET).createSignedUrls(allPaths, SIGN_TTL);
    for (const s of urls ?? []) if (s.signedUrl && s.path) signed.set(s.path, s.signedUrl);
  }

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

  const totalReports = row.inspection_items.length;

  return (
    <div className="print-root">
      <style>{`
        .print-root { background: #f0efec; min-height: 100vh; }
        .toolbar { max-width: 820px; margin: 0 auto; display: flex; align-items: center; gap: 8px; padding: 16px; }
        .doc { max-width: 820px; margin: 0 auto 40px; background: #fff; color: #1c1c1c;
               padding: 40px 44px; box-shadow: 0 2px 16px rgba(0,0,0,.1); }
        .doc h1 { font-size: 22px; font-weight: 800; margin: 0; }
        .muted { color: #555; }
        .rule { border: none; border-top: 2px solid #1c1c1c; margin: 14px 0; }
        .meta { width: 100%; border-collapse: collapse; font-size: 13px; }
        .meta td { border: 1px solid #d8d8d8; padding: 7px 10px; }
        .meta td.k { background: #f6f5f2; font-weight: 700; width: 90px; white-space: nowrap; }
        .area { break-inside: avoid; page-break-inside: avoid; margin-top: 18px; }
        .area h2 { font-size: 15px; font-weight: 800; margin: 0 0 6px; padding-bottom: 4px; border-bottom: 1px solid #cfcfcf; }
        .item { break-inside: avoid; page-break-inside: avoid; padding: 8px 0; border-bottom: 1px dashed #e0e0e0; }
        .tags { font-size: 12px; margin-bottom: 3px; }
        .tag { display: inline-block; border: 1px solid #bbb; border-radius: 4px; padding: 1px 6px; margin-right: 4px; }
        .tag.ai { border-color: #c0392b; color: #9e2b20; }
        .cmt { font-size: 13px; color: #333; margin: 2px 0 6px; }
        .photos { display: flex; flex-wrap: wrap; gap: 6px; }
        .photos img { width: 130px; height: 130px; object-fit: cover; border: 1px solid #ccc; }
        .ok { color: #3f6b52; font-size: 13px; font-weight: 700; }
        .foot { margin-top: 22px; font-size: 11px; color: #777; }
        @media print {
          .print-root { background: #fff; }
          .no-print { display: none !important; }
          .doc { box-shadow: none; margin: 0; padding: 0; max-width: none; }
          @page { margin: 14mm; }
          .photos img { width: 33%; height: auto; }
        }
      `}</style>

      <div className="toolbar no-print font-sans">
        <Link
          href={`/admin/${inspectionId}`}
          className="focus-ring flex items-center gap-1 rounded-full border border-line bg-card px-3 py-1.5 text-sm font-semibold"
        >
          <ChevronLeft size={16} /> 詳細に戻る
        </Link>
        <div className="ml-auto">
          <PrintButton />
        </div>
      </div>

      <div className="doc">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <div className="muted" style={{ fontSize: 12, letterSpacing: 2 }}>入居時チェック 提出証</div>
            <h1>{prop?.name ?? "物件"} {row.units?.room_label ?? ""}</h1>
            <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
              {row.units?.layout_type ? `${row.units.layout_type}・` : ""}貸主：{prop?.lessor ?? "—"}
            </div>
          </div>
          <div className="muted" style={{ textAlign: "right", fontSize: 12 }}>
            報告 {totalReports} 件
          </div>
        </div>
        <hr className="rule" />

        <table className="meta">
          <tbody>
            <tr>
              <td className="k">氏名</td>
              <td>{row.resident_name}</td>
              <td className="k">連絡先</td>
              <td>{row.resident_phone ?? "—"}</td>
            </tr>
            <tr>
              <td className="k">確認日</td>
              <td>{row.confirmed_on}</td>
              <td className="k">提出日時</td>
              <td>{new Date(row.submitted_at).toLocaleString("ja-JP")}</td>
            </tr>
          </tbody>
        </table>

        {orderedKeys.map((key) => {
          const items = (itemsByArea.get(key) ?? []).sort((a, b) => a.sort_order - b.sort_order);
          return (
            <div className="area" key={key}>
              <h2>{areaName(key)}</h2>
              {items.length === 0 ? (
                <div className="ok">異常なし</div>
              ) : (
                items.map((it) => (
                  <div className="item" key={it.id}>
                    <div className="tags">
                      {it.point && <span className="tag">{it.point}</span>}
                      {(it.symptoms ?? []).map((s) => (
                        <span className="tag" key={s}>{s}</span>
                      ))}
                      {it.ai_assisted && <span className="tag ai">AI下書き</span>}
                    </div>
                    {it.comment && <div className="cmt">{it.comment}</div>}
                    {it.item_photos.length > 0 && (
                      <div className="photos">
                        {it.item_photos.map((p) => {
                          const url = signed.get(p.storage_path);
                          return url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img key={p.id} src={url} alt="" />
                          ) : null;
                        })}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          );
        })}

        <div className="foot">
          この書面は入居時チェックの提出内容を出力したものです。発行日時：{new Date().toLocaleString("ja-JP")}
        </div>
      </div>
    </div>
  );
}
