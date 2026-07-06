import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, ChevronRight, LayoutDashboard } from "lucide-react";
import { createSupabaseServer } from "@/lib/supabase/server";
import { SignOutButton } from "@/components/admin/SignOutButton";
import { STATUS_ORDER, STATUS_LABEL, STATUS_STYLE, isStatus, statusLabel, type InspectionStatus } from "@/lib/status";

export const dynamic = "force-dynamic";

type PropRef = { id: string; name: string } | { id: string; name: string }[] | null;
interface Row {
  id: string;
  status: string | null;
  submitted_at: string;
  resident_name: string;
  units: { room_label: string; properties: PropRef } | null;
  inspection_items: { id: string; ai_assisted: boolean }[];
}

export default async function DashboardPage() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return <Shell><Card>Supabase が未設定です。</Card></Shell>;
  }
  const supabase = await createSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/admin/login?redirect=/admin/dashboard");

  const { data: mine } = await supabase.from("organization_members").select("organization_id");
  if (!mine || mine.length === 0) {
    return <Shell email={user.email ?? null}><Card><span className="font-semibold text-hanko">どの組織にも所属していません。</span></Card></Shell>;
  }

  const { data } = await supabase
    .from("inspections")
    .select("id, status, submitted_at, resident_name, units(room_label, properties(id, name)), inspection_items(id, ai_assisted)")
    .order("submitted_at", { ascending: false })
    .limit(1000);
  const rows = (data ?? []) as unknown as Row[];

  const st = (r: Row): InspectionStatus => (isStatus(r.status) ? r.status : "submitted");
  const byStatus: Record<InspectionStatus, number> = { submitted: 0, in_progress: 0, done: 0 };
  let totalReports = 0;
  let aiReports = 0;
  const perProp = new Map<string, { name: string; total: number } & Record<InspectionStatus, number>>();

  for (const r of rows) {
    byStatus[st(r)]++;
    totalReports += r.inspection_items?.length ?? 0;
    aiReports += r.inspection_items?.filter((i) => i.ai_assisted).length ?? 0;
    const prop = Array.isArray(r.units?.properties) ? r.units?.properties[0] : r.units?.properties;
    const pid = prop?.id ?? "unknown";
    const cur = perProp.get(pid) ?? { name: prop?.name ?? "物件", total: 0, submitted: 0, in_progress: 0, done: 0 };
    cur.total++;
    cur[st(r)]++;
    perProp.set(pid, cur);
  }
  const total = rows.length;
  const properties = [...perProp.values()].sort((a, b) => b.total - a.total);
  const recent = rows.slice(0, 6);

  return (
    <Shell email={user.email ?? null}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatCard label="合計" value={total} />
        {STATUS_ORDER.map((s) => (
          <StatCard key={s} label={STATUS_LABEL[s]} value={byStatus[s]} color={STATUS_STYLE[s]} />
        ))}
      </div>

      {total > 0 && (
        <div className="mt-4">
          <div className="flex h-3 overflow-hidden rounded-full">
            {STATUS_ORDER.map((s) =>
              byStatus[s] > 0 ? (
                <div key={s} style={{ width: `${(byStatus[s] / total) * 100}%`, background: STATUS_STYLE[s].fg }} title={`${STATUS_LABEL[s]} ${byStatus[s]}`} />
              ) : null,
            )}
          </div>
          <div className="mt-1 text-xs text-ink-soft">報告 合計 {totalReports} 件（うちAI下書き {aiReports} 件）</div>
        </div>
      )}

      <h2 className="mb-2 mt-6 text-sm font-bold">物件別</h2>
      {properties.length === 0 ? (
        <Card>提出はまだありません。</Card>
      ) : (
        <div className="space-y-2">
          {properties.map((p) => (
            <div key={p.name} className="rounded-xl border border-line bg-card p-3">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="font-semibold">{p.name}</span>
                <span className="text-xs text-ink-soft">{p.total} 件</span>
              </div>
              <div className="flex h-2.5 overflow-hidden rounded-full">
                {STATUS_ORDER.map((s) =>
                  p[s] > 0 ? <div key={s} style={{ width: `${(p[s] / p.total) * 100}%`, background: STATUS_STYLE[s].fg }} /> : null,
                )}
              </div>
              <div className="mt-1.5 flex gap-3 text-[11px] text-ink-soft">
                {STATUS_ORDER.map((s) => (
                  <span key={s}>
                    <span style={{ color: STATUS_STYLE[s].fg }}>●</span> {STATUS_LABEL[s]} {p[s]}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <h2 className="mb-2 mt-6 text-sm font-bold">最近の提出</h2>
      {recent.length === 0 ? (
        <Card>提出はまだありません。</Card>
      ) : (
        <div className="space-y-2">
          {recent.map((r) => {
            const prop = Array.isArray(r.units?.properties) ? r.units?.properties[0] : r.units?.properties;
            const style = STATUS_STYLE[st(r)];
            return (
              <Link key={r.id} href={`/admin/${r.id}`} className="focus-ring flex items-center justify-between rounded-xl border border-line bg-card px-4 py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{prop?.name ?? "物件"} {r.units?.room_label ?? ""}</span>
                    <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: style.bg, color: style.fg }}>{statusLabel(r.status)}</span>
                  </div>
                  <div className="mt-0.5 text-xs text-ink-soft">{r.resident_name}・{new Date(r.submitted_at).toLocaleDateString("ja-JP")}</div>
                </div>
                <ChevronRight size={18} className="text-ink-soft" />
              </Link>
            );
          })}
        </div>
      )}
    </Shell>
  );
}

function StatCard({ label, value, color }: { label: string; value: number; color?: { bg: string; fg: string } }) {
  return (
    <div className="rounded-xl border border-line bg-card p-3 text-center">
      <div className="font-mono text-2xl font-bold" style={{ color: color?.fg ?? "var(--ink)" }}>{value}</div>
      <div className="text-xs text-ink-soft">{label}</div>
    </div>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-line bg-card p-4 text-sm">{children}</p>;
}

function Shell({ children, email }: { children: React.ReactNode; email?: string | null }) {
  return (
    <main className="mx-auto min-h-screen w-full max-w-2xl px-5 py-8 font-sans">
      <div className="mb-4 flex items-center gap-2">
        <Link href="/admin" className="focus-ring flex items-center gap-1 rounded-full border border-line bg-card px-3 py-1.5 text-sm font-semibold">
          <ChevronLeft size={16} /> 一覧
        </Link>
        <span className="text-xs font-bold tracking-widest text-ink-soft">ADMIN / ダッシュボード</span>
        {email ? <div className="ml-auto"><SignOutButton /></div> : null}
      </div>
      <div className="mb-4 flex items-center gap-2">
        <LayoutDashboard size={22} />
        <h1 className="text-2xl font-bold">ダッシュボード</h1>
      </div>
      {children}
    </main>
  );
}
