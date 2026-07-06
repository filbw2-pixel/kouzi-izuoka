import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, Users, Link2, Building2, Download, Boxes, LayoutDashboard, Search, UserCog } from "lucide-react";
import { createSupabaseServer } from "@/lib/supabase/server";
import { SignOutButton } from "@/components/admin/SignOutButton";
import { STATUS_ORDER, STATUS_LABEL, STATUS_STYLE, isStatus, statusLabel, type InspectionStatus } from "@/lib/status";
import { parseInspectionFilters, applyInspectionFilters, filtersToQuery, hasAnyFilter } from "@/lib/admin/inspectionFilter";

export const dynamic = "force-dynamic";

interface Row {
  id: string;
  resident_name: string;
  confirmed_on: string;
  submitted_at: string;
  status: string | null;
  units: { room_label: string; properties: { name: string } | { name: string }[] } | null;
  inspection_items: { id: string; ai_assisted: boolean }[];
}

interface Membership {
  organizations: { name: string } | { name: string }[] | null;
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; from?: string; to?: string; mine?: string }>;
}) {
  const sp = await searchParams;
  const filters = parseInspectionFilters(sp);
  const statusFilter = filters.status;
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return (
      <Shell email={null}>
        <p className="rounded-xl border border-line bg-card p-4 text-sm">
          <span className="font-semibold text-hanko">Supabase が未設定です。</span>
          <span className="mt-1 block text-ink-soft">
            <code>.env.local</code> を設定してください。
          </span>
        </p>
      </Shell>
    );
  }

  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/admin/login"); // ミドルウェアに加えた二重防御

  // 所属組織（マルチテナント）
  const { data: memberships } = await supabase
    .from("organization_members")
    .select("organizations(name)");
  const orgNames = ((memberships ?? []) as unknown as Membership[])
    .map((m) => (Array.isArray(m.organizations) ? m.organizations[0]?.name : m.organizations?.name))
    .filter((n): n is string => !!n);

  if (orgNames.length === 0) {
    return (
      <Shell email={user.email ?? null} orgNames={[]}>
        <div className="rounded-xl border border-line bg-card p-4 text-sm">
          <p className="font-semibold text-hanko">この管理アカウントは、まだどの組織にも所属していません。</p>
          <p className="mt-1 text-ink-soft">
            <code>supabase/seed_membership.sql</code> のメールをあなたのアドレスに変更して実行するか、既存の管理者に組織への追加を依頼してください。所属すると、その組織の物件の提出だけが表示されます。
          </p>
        </div>
      </Shell>
    );
  }

  // RLS(所属組織の物件のみ)に従って閲覧
  let query = supabase
    .from("inspections")
    .select("id, resident_name, confirmed_on, submitted_at, status, units(room_label, properties(name)), inspection_items(id, ai_assisted)")
    .order("submitted_at", { ascending: false })
    .limit(200);
  query = applyInspectionFilters(query, filters, user.id);
  const { data, error } = await query;

  const rows = (data ?? []) as unknown as Row[];

  return (
    <Shell email={user.email ?? null} orgNames={orgNames}>
      {error && <p className="text-sm text-hanko">読み込みエラー: {error.message}</p>}

      {/* 絞り込み */}
      <div className="mb-3 space-y-2">
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/admin${filtersToQuery(filters, { status: "" })}`}
            className="focus-ring rounded-full border px-3 py-1.5 text-xs font-semibold"
            style={!statusFilter ? { background: "var(--ink)", color: "var(--paper)", borderColor: "var(--ink)" } : { background: "var(--card)", borderColor: "var(--line)" }}
          >
            すべて
          </Link>
          {STATUS_ORDER.map((s) => {
            const active = statusFilter === s;
            const st = STATUS_STYLE[s];
            return (
              <Link
                key={s}
                href={`/admin${filtersToQuery(filters, { status: s })}`}
                className="focus-ring rounded-full border px-3 py-1.5 text-xs font-semibold"
                style={active ? { background: st.bg, color: st.fg, borderColor: st.fg } : { background: "var(--card)", borderColor: "var(--line)" }}
              >
                {STATUS_LABEL[s]}
              </Link>
            );
          })}
          <Link
            href={`/admin${filtersToQuery(filters, { mine: filters.mine ? "" : "1" })}`}
            className="focus-ring inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold"
            style={filters.mine ? { background: "var(--ink)", color: "var(--paper)", borderColor: "var(--ink)" } : { background: "var(--card)", borderColor: "var(--line)" }}
          >
            <UserCog size={12} /> 自分の担当
          </Link>
        </div>

        <form action="/admin" method="get" className="flex flex-wrap items-center gap-2">
          {filters.status && <input type="hidden" name="status" value={filters.status} />}
          {filters.mine && <input type="hidden" name="mine" value="1" />}
          <div className="flex flex-1 items-center gap-2 rounded-xl border border-line bg-card px-3 py-2">
            <Search size={15} className="text-ink-soft" />
            <input name="q" defaultValue={filters.q} placeholder="入居者名で検索" className="w-full bg-transparent text-sm outline-none" />
          </div>
          <input type="date" name="from" defaultValue={filters.from} className="rounded-xl border border-line bg-card px-2 py-2 text-sm outline-none" />
          <span className="text-xs text-ink-soft">〜</span>
          <input type="date" name="to" defaultValue={filters.to} className="rounded-xl border border-line bg-card px-2 py-2 text-sm outline-none" />
          <button className="focus-ring rounded-xl border border-line bg-card px-3 py-2 text-sm font-semibold">絞り込み</button>
          {hasAnyFilter(filters) && (
            <Link href="/admin" className="text-xs font-semibold text-hanko">クリア</Link>
          )}
        </form>
      </div>

      {rows.length > 0 && (
        <div className="mb-3 flex justify-end">
          <a
            href={`/api/admin/export/inspections${filtersToQuery(filters)}`}
            className="focus-ring inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1.5 text-xs font-semibold"
          >
            <Download size={13} /> CSVで書き出し
          </a>
        </div>
      )}

      {rows.length === 0 ? (
        <p className="rounded-xl border border-line bg-card p-4 text-sm text-ink-soft">
          {hasAnyFilter(filters) ? "条件に一致する提出はありません。絞り込みを変えてお試しください。" : "まだ提出はありません。入居者フローから送信するとここに表示されます。"}
        </p>
      ) : (
        <div className="space-y-2">
          {rows.map((r) => {
            const prop = Array.isArray(r.units?.properties) ? r.units?.properties[0] : r.units?.properties;
            const count = r.inspection_items?.length ?? 0;
            const aiCount = r.inspection_items?.filter((i) => i.ai_assisted).length ?? 0;
            return (
              <Link
                key={r.id}
                href={`/admin/${r.id}`}
                className="focus-ring flex items-center justify-between rounded-xl border border-line bg-card px-4 py-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">
                      {prop?.name ?? "物件"} {r.units?.room_label ?? ""}
                    </span>
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                      style={{ background: STATUS_STYLE[(isStatus(r.status) ? r.status : "submitted") as InspectionStatus].bg, color: STATUS_STYLE[(isStatus(r.status) ? r.status : "submitted") as InspectionStatus].fg }}
                    >
                      {statusLabel(r.status)}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-ink-soft">
                    {r.resident_name}・確認日 {r.confirmed_on}
                    {aiCount > 0 ? `・AI ${aiCount}件` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="font-mono text-lg font-bold text-hanko">{count}</div>
                    <div className="text-xs text-ink-soft">件の報告</div>
                  </div>
                  <ChevronRight size={18} className="text-ink-soft" />
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </Shell>
  );
}

function Shell({
  children,
  email,
  orgNames = [],
}: {
  children: React.ReactNode;
  email: string | null;
  orgNames?: string[];
}) {
  return (
    <main className="mx-auto min-h-screen w-full max-w-md px-6 py-10 font-sans">
      <div className="mb-1 flex items-center justify-between">
        <p className="text-xs font-bold tracking-widest text-ink-soft">ADMIN</p>
        {email ? (
          <div className="flex items-center gap-2">
            <Link
              href="/admin/dashboard"
              className="focus-ring inline-flex items-center gap-1 rounded-full border border-line bg-card px-3 py-1.5 text-xs font-semibold"
            >
              <LayoutDashboard size={13} /> ダッシュボード
            </Link>
            <Link
              href="/admin/organizations"
              className="focus-ring inline-flex items-center gap-1 rounded-full border border-line bg-card px-3 py-1.5 text-xs font-semibold"
            >
              <Boxes size={13} /> 組織
            </Link>
            <Link
              href="/admin/properties"
              className="focus-ring inline-flex items-center gap-1 rounded-full border border-line bg-card px-3 py-1.5 text-xs font-semibold"
            >
              <Building2 size={13} /> 物件・部屋
            </Link>
            <Link
              href="/admin/links"
              className="focus-ring inline-flex items-center gap-1 rounded-full border border-line bg-card px-3 py-1.5 text-xs font-semibold"
            >
              <Link2 size={13} /> 入居者リンク
            </Link>
            <Link
              href="/admin/members"
              className="focus-ring inline-flex items-center gap-1 rounded-full border border-line bg-card px-3 py-1.5 text-xs font-semibold"
            >
              <Users size={13} /> メンバー管理
            </Link>
            <SignOutButton />
          </div>
        ) : (
          <Link href="/" className="text-sm font-semibold text-hanko">トップ</Link>
        )}
      </div>
      <h1 className="mb-1 text-2xl font-bold">提出一覧</h1>
      <p className="mb-6 text-sm text-ink-soft">
        {orgNames.length > 0 ? (
          <span className="font-semibold text-ink">{orgNames.join("・")}</span>
        ) : (
          "入居者から届いた入居時チェックの一覧です。"
        )}
        {email ? <span className="ml-1 text-ink-soft">（{email}）</span> : null}
      </p>
      {children}
    </main>
  );
}
