import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, Sparkles, ArrowRight, Printer, Download } from "lucide-react";
import { createSupabaseServer } from "@/lib/supabase/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { orgIdForInspection } from "@/lib/admin/orgAccess";
import { SignOutButton } from "@/components/admin/SignOutButton";
import { resolveLayout } from "@/lib/areas";
import { StatusControl } from "@/components/admin/StatusControl";
import { AddNoteForm } from "@/components/admin/AddNoteForm";
import { AssigneeControl, type MemberOption } from "@/components/admin/AssigneeControl";
import { isStatus, statusLabel, type InspectionStatus } from "@/lib/status";
import type { PhotoAnalysis } from "@/lib/ai/types";

export const dynamic = "force-dynamic";

const BUCKET = "inspection-photos";
const SIGN_TTL = 600; // 秒

// 注意: このデモ画面は service role で表示します。本番では認証で保護してください。

interface Photo {
  id: string;
  storage_path: string;
}
interface Item {
  id: string;
  area_key: string;
  point: string | null;
  symptoms: string[] | null;
  comment: string | null;
  ai_assisted: boolean;
  ai_draft: PhotoAnalysis | null;
  sort_order: number;
  item_photos: Photo[];
}
interface Area {
  area_key: string;
  confirmed: boolean;
}
type PropRef = { name: string; lessor: string };
interface Row {
  id: string;
  resident_name: string;
  resident_phone: string | null;
  confirmed_on: string;
  submitted_at: string;
  status: string | null;
  assignee_id: string | null;
  units: { room_label: string; layout_type: string | null; layout_config: unknown; properties: PropRef | PropRef[] } | null;
  inspection_items: Item[];
  inspection_areas: Area[];
}

interface EventRow {
  id: string;
  actor_email: string | null;
  kind: string;
  from_status: string | null;
  to_status: string | null;
  note: string | null;
  created_at: string;
}

export default async function InspectionDetail({
  params,
}: {
  params: Promise<{ inspectionId: string }>;
}) {
  const { inspectionId } = await params;

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return (
      <Shell>
        <p className="rounded-xl border border-line bg-card p-4 text-sm text-ink-soft">
          <span className="font-semibold text-hanko">Supabase が未設定です。</span>
        </p>
      </Shell>
    );
  }

  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/admin/login?redirect=/admin/${inspectionId}`);

  const { data, error } = await supabase
    .from("inspections")
    .select(
      "id, resident_name, resident_phone, confirmed_on, submitted_at, status, assignee_id, units(room_label, layout_type, layout_config, properties(name, lessor)), inspection_items(id, area_key, point, symptoms, comment, ai_assisted, ai_draft, sort_order, item_photos(id, storage_path)), inspection_areas(area_key, confirmed)",
    )
    .eq("id", inspectionId)
    .single();

  if (error || !data) {
    return (
      <Shell>
        <p className="rounded-xl border border-line bg-card p-4 text-sm text-ink-soft">
          提出が見つかりませんでした。{error ? `（${error.message}）` : ""}
        </p>
      </Shell>
    );
  }

  const row = data as unknown as Row;
  const prop = Array.isArray(row.units?.properties) ? row.units?.properties[0] : row.units?.properties;

  // 対応履歴（RLS: 閲覧できる組織メンバーのみ）
  const { data: eventsData } = await supabase
    .from("inspection_events")
    .select("id, actor_email, kind, from_status, to_status, note, created_at")
    .eq("inspection_id", inspectionId)
    .order("created_at", { ascending: false });
  const events = (eventsData ?? []) as EventRow[];

  // 担当者アサインの候補（組織メンバー）: service role で解決
  let memberOptions: MemberOption[] = [];
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const admin = createSupabaseAdmin();
    const orgId = await orgIdForInspection(admin, inspectionId);
    if (orgId) {
      const { data: mem } = await admin.rpc("org_members_page", { p_org: orgId, p_q: "", p_limit: 500, p_offset: 0 });
      memberOptions = ((mem ?? []) as { user_id: string; email: string }[]).map((m) => ({ id: m.user_id, email: m.email }));
    }
  }

  // このユニットの部屋設定（無ければデフォルト）で表示名・並び順を決める
  const layout = resolveLayout(row.units?.layout_config);
  const areaMeta = new Map(layout.areas.map((a, i) => [a.id, { name: a.name, sub: a.sub, order: i }]));
  const areaName = (key: string) => areaMeta.get(key)?.name ?? key;
  const areaSub = (key: string) => areaMeta.get(key)?.sub ?? "";

  // すべての写真パスに署名付きURLを一括発行
  const allPaths = row.inspection_items.flatMap((it) => it.item_photos.map((p) => p.storage_path));
  const signedMap = new Map<string, string>();
  if (allPaths.length) {
    const { data: signed } = await supabase.storage.from(BUCKET).createSignedUrls(allPaths, SIGN_TTL);
    for (const s of signed ?? []) {
      if (s.signedUrl && s.path) signedMap.set(s.path, s.signedUrl);
    }
  }

  // 部屋ごとに整理（AREASの並び順）
  const itemsByArea = new Map<string, Item[]>();
  for (const it of row.inspection_items) {
    const arr = itemsByArea.get(it.area_key) ?? [];
    arr.push(it);
    itemsByArea.set(it.area_key, arr);
  }
  const confirmedKeys = new Set(row.inspection_areas.filter((a) => a.confirmed).map((a) => a.area_key));
  const present = (k: string) => confirmedKeys.has(k) || itemsByArea.has(k);
  const inLayout = layout.areas.map((a) => a.id).filter(present);
  const extra = [...new Set([...itemsByArea.keys(), ...confirmedKeys])].filter((k) => !areaMeta.has(k));
  const orderedAreaKeys = [...inLayout, ...extra];

  const totalReports = row.inspection_items.length;
  const aiCount = row.inspection_items.filter((it) => it.ai_assisted).length;

  return (
    <Shell backHref="/admin">
      {/* サマリーカード */}
      <div className="rounded-2xl border border-line bg-card p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-lg font-bold">
              {prop?.name ?? "物件"} {row.units?.room_label ?? ""}
            </div>
            <div className="mt-1 text-sm text-ink-soft">
              {row.resident_name} 様{row.resident_phone ? `・${row.resident_phone}` : ""}
            </div>
            <div className="mt-0.5 font-mono text-xs text-ink-soft">
              確認日 {row.confirmed_on}・提出 {new Date(row.submitted_at).toLocaleString("ja-JP")}
            </div>
          </div>
          <div className="text-right">
            <div className="font-mono text-2xl font-bold text-hanko">{totalReports}</div>
            <div className="text-xs text-ink-soft">件の報告</div>
          </div>
        </div>
        {aiCount > 0 && (
          <div className="mt-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold" style={{ background: "#F6E4E1", color: "#9E2B20" }}>
            <Sparkles size={12} /> うち {aiCount} 件はAIが下書き
          </div>
        )}
      </div>

      {/* 出力 */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Link
          href={`/admin/${inspectionId}/print`}
          className="focus-ring inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1.5 text-sm font-semibold"
        >
          <Printer size={14} /> 印刷
        </Link>
        <a
          href={`/api/admin/export/inspection/${inspectionId}/pdf`}
          className="focus-ring inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1.5 text-sm font-semibold"
        >
          <Download size={14} /> PDF
        </a>
        <a
          href={`/api/admin/export/inspection/${inspectionId}`}
          className="focus-ring inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1.5 text-sm font-semibold"
        >
          <Download size={14} /> CSV
        </a>
      </div>

      {/* 対応ステータス・担当者 */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <StatusControl inspectionId={inspectionId} current={isStatus(row.status) ? (row.status as InspectionStatus) : "submitted"} />
        <AssigneeControl inspectionId={inspectionId} current={row.assignee_id} options={memberOptions} />
      </div>

      {/* 対応履歴 */}
      <div className="mt-4 rounded-2xl border border-line bg-card p-4">
        <div className="mb-2 text-sm font-bold">対応履歴</div>
        <AddNoteForm inspectionId={inspectionId} />
        <div className="mt-3 space-y-2">
          {events.length === 0 ? (
            <p className="text-xs text-ink-soft">まだ履歴はありません。ステータス変更やメモがここに記録されます。</p>
          ) : (
            events.map((ev) => (
              <div key={ev.id} className="rounded-xl border border-line px-3 py-2" style={{ background: "var(--paper)" }}>
                {ev.kind === "status" ? (
                  <div className="text-sm">
                    ステータスを <span className="font-semibold">{statusLabel(ev.from_status)}</span> →{" "}
                    <span className="font-semibold text-hanko">{statusLabel(ev.to_status)}</span> に変更
                  </div>
                ) : (
                  <div className="whitespace-pre-wrap text-sm">{ev.note}</div>
                )}
                <div className="mt-0.5 text-[11px] text-ink-soft">
                  {ev.actor_email ?? "担当者"}・{new Date(ev.created_at).toLocaleString("ja-JP")}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* 部屋ごと */}
      <div className="mt-4 space-y-5">
        {orderedAreaKeys.map((key) => {
          const items = (itemsByArea.get(key) ?? []).sort((a, b) => a.sort_order - b.sort_order);
          return (
            <section key={key}>
              <div className="mb-2 flex items-baseline gap-2">
                <h2 className="text-base font-bold">{areaName(key)}</h2>
                {areaSub(key) && <span className="text-xs text-ink-soft">{areaSub(key)}</span>}
                {items.length === 0 && (
                  <span className="rounded-md px-1.5 py-0.5 text-xs font-semibold" style={{ background: "#E7EFE9", color: "#3F6B52" }}>
                    異常なし
                  </span>
                )}
              </div>

              <div className="space-y-3">
                {items.map((it) => (
                  <ItemCard key={it.id} item={it} signedMap={signedMap} />
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </Shell>
  );
}

function ItemCard({ item, signedMap }: { item: Item; signedMap: Map<string, string> }) {
  const finalSymptoms = item.symptoms ?? [];
  const draft = item.ai_assisted ? item.ai_draft : null;

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-card">
      {/* 写真 */}
      {item.item_photos.length > 0 && (
        <div className="flex gap-2 overflow-x-auto p-3" style={{ borderBottom: "1px solid var(--line)" }}>
          {item.item_photos.map((p) => {
            const url = signedMap.get(p.storage_path);
            return url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={p.id}
                src={url}
                alt=""
                className="h-28 w-28 flex-shrink-0 rounded-lg object-cover"
                style={{ border: "1px solid var(--line)" }}
              />
            ) : (
              <div
                key={p.id}
                className="flex h-28 w-28 flex-shrink-0 items-center justify-center rounded-lg text-xs text-ink-soft"
                style={{ background: "var(--wash)", border: "1px solid var(--line)" }}
              >
                画像なし
              </div>
            );
          })}
        </div>
      )}

      <div className="p-4">
        {draft ? (
          <Comparison
            draft={draft}
            finalPoint={item.point ?? ""}
            finalSymptoms={finalSymptoms}
            finalComment={item.comment ?? ""}
          />
        ) : (
          <div>
            <div className="mb-1.5 flex items-center gap-2">
              {item.point && <Chip>{item.point}</Chip>}
              {finalSymptoms.map((s) => (
                <Chip key={s} tone="hanko">
                  {s}
                </Chip>
              ))}
              <span className="ml-auto text-[11px] font-semibold text-ink-soft">手動入力</span>
            </div>
            {item.comment && <p className="text-sm text-ink-soft">{item.comment}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

// AI下書き vs 入居者の最終版
function Comparison({
  draft,
  finalPoint,
  finalSymptoms,
  finalComment,
}: {
  draft: PhotoAnalysis;
  finalPoint: string;
  finalSymptoms: string[];
  finalComment: string;
}) {
  const draftSymptoms = draft.symptoms ?? [];
  const added = finalSymptoms.filter((s) => !draftSymptoms.includes(s));
  const removed = draftSymptoms.filter((s) => !finalSymptoms.includes(s));
  const pointChanged = (draft.point ?? "") !== finalPoint;
  const commentChanged = (draft.comment ?? "").trim() !== finalComment.trim();
  const untouched = !pointChanged && !commentChanged && added.length === 0 && removed.length === 0;

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <span className="inline-flex items-center gap-1 text-xs font-bold" style={{ color: "#9E2B20" }}>
          <Sparkles size={13} /> AIアシスト
        </span>
        <span
          className="rounded-md px-1.5 py-0.5 text-[11px] font-semibold"
          style={untouched ? { background: "#E7EFE9", color: "#3F6B52" } : { background: "#FBEED0", color: "#8A6410" }}
        >
          {untouched ? "AI下書きをそのまま採用" : "入居者が修正"}
        </span>
        <span className="ml-auto font-mono text-[11px] text-ink-soft">確度 {conf(draft.confidence)}</span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {/* AI下書き */}
        <Panel title="AIの下書き" tone="ai">
          <Kv label="箇所" value={draft.point || "—"} />
          <KvChips label="状態" items={draftSymptoms} />
          <KvText label="コメント" value={draft.comment || "—"} />
        </Panel>

        {/* 最終版 */}
        <Panel title="入居者の最終版" tone="final">
          <Kv label="箇所" value={finalPoint || "—"} changed={pointChanged} />
          <div className="mb-2">
            <div className="mb-1 text-[11px] font-semibold text-ink-soft">状態</div>
            <div className="flex flex-wrap gap-1">
              {finalSymptoms.length === 0 && <span className="text-sm text-ink-soft">—</span>}
              {finalSymptoms.map((s) => (
                <Chip key={s} tone={added.includes(s) ? "add" : "hanko"}>
                  {s}
                </Chip>
              ))}
              {removed.map((s) => (
                <Chip key={s} tone="removed">
                  {s}
                </Chip>
              ))}
            </div>
          </div>
          <KvText label="コメント" value={finalComment || "—"} changed={commentChanged} />
        </Panel>
      </div>
    </div>
  );
}

function Panel({ title, tone, children }: { title: string; tone: "ai" | "final"; children: React.ReactNode }) {
  const style = tone === "ai" ? { background: "#FBF6F5" } : { background: "var(--paper)" };
  return (
    <div className="rounded-xl p-3" style={{ ...style, border: "1px solid var(--line)" }}>
      <div className="mb-2 flex items-center gap-1 text-[11px] font-bold text-ink-soft">
        {tone === "final" && <ArrowRight size={12} />}
        {title}
      </div>
      {children}
    </div>
  );
}

function Kv({ label, value, changed }: { label: string; value: string; changed?: boolean }) {
  return (
    <div className="mb-2">
      <div className="text-[11px] font-semibold text-ink-soft">{label}</div>
      <div className="text-sm font-semibold" style={changed ? { color: "#8A6410" } : undefined}>
        {value}
        {changed && <span className="ml-1 text-[10px] font-normal">（変更）</span>}
      </div>
    </div>
  );
}

function KvText({ label, value, changed }: { label: string; value: string; changed?: boolean }) {
  return (
    <div>
      <div className="text-[11px] font-semibold text-ink-soft">{label}</div>
      <p className="text-sm" style={changed ? { color: "#8A6410" } : { color: "var(--ink)" }}>
        {value}
        {changed && <span className="ml-1 text-[10px] text-ink-soft">（変更）</span>}
      </p>
    </div>
  );
}

function KvChips({ label, items }: { label: string; items: string[] }) {
  return (
    <div className="mb-2">
      <div className="mb-1 text-[11px] font-semibold text-ink-soft">{label}</div>
      <div className="flex flex-wrap gap-1">
        {items.length === 0 && <span className="text-sm text-ink-soft">—</span>}
        {items.map((s) => (
          <Chip key={s} tone="hanko">
            {s}
          </Chip>
        ))}
      </div>
    </div>
  );
}

function Chip({ children, tone = "ink" }: { children: React.ReactNode; tone?: "ink" | "hanko" | "add" | "removed" }) {
  const map = {
    ink: { bg: "var(--wash)", fg: "var(--ink)", extra: {} },
    hanko: { bg: "#F6E4E1", fg: "#9E2B20", extra: {} },
    add: { bg: "#E7EFE9", fg: "#3F6B52", extra: {} },
    removed: { bg: "transparent", fg: "var(--ink-soft)", extra: { textDecoration: "line-through", border: "1px dashed var(--line)" } },
  } as const;
  const s = map[tone];
  return (
    <span className="rounded-md px-1.5 py-0.5 text-xs font-semibold" style={{ background: s.bg, color: s.fg, ...s.extra }}>
      {children}
    </span>
  );
}

function conf(c: PhotoAnalysis["confidence"]) {
  return c === "high" ? "高" : c === "medium" ? "中" : "低";
}

function Shell({ children, backHref = "/admin" }: { children: React.ReactNode; backHref?: string }) {
  return (
    <main className="mx-auto min-h-screen w-full max-w-2xl px-5 py-8 font-sans">
      <div className="mb-4 flex items-center gap-2">
        <Link
          href={backHref}
          className="focus-ring flex items-center gap-1 rounded-full border border-line bg-card px-3 py-1.5 text-sm font-semibold"
        >
          <ChevronLeft size={16} /> 一覧
        </Link>
        <span className="text-xs font-bold tracking-widest text-ink-soft">ADMIN / 提出詳細</span>
        <div className="ml-auto">
          <SignOutButton />
        </div>
      </div>
      {children}
    </main>
  );
}
