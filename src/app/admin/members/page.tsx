import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, Users, Search } from "lucide-react";
import { createSupabaseServer } from "@/lib/supabase/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { SignOutButton } from "@/components/admin/SignOutButton";
import { MembersClient, type MemberRow } from "@/components/admin/MembersClient";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 20;

interface MyMembership {
  organization_id: string;
  role: string;
  organizations: { name: string } | { name: string }[] | null;
}
interface MemberPageRow {
  user_id: string;
  email: string;
  role: string;
  created_at: string;
  total: number;
}

export default async function MembersPage({
  searchParams,
}: {
  searchParams: Promise<{ org?: string; q?: string; page?: string }>;
}) {
  const sp = await searchParams;
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return <Shell><Card>Supabase が未設定です。<code>.env.local</code> を設定してください。</Card></Shell>;
  }

  const supabase = await createSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/admin/login?redirect=/admin/members");

  const { data: mine } = await supabase
    .from("organization_members")
    .select("organization_id, role, organizations(name)");
  const myMemberships = (mine ?? []) as unknown as MyMembership[];

  if (myMemberships.length === 0) {
    return (
      <Shell email={user.email ?? null}>
        <Card>
          <span className="font-semibold text-hanko">どの組織にも所属していません。</span>
          <span className="mt-1 block text-ink-soft">
            <code>/admin/organizations</code> で組織を作成するか、既存の管理者に追加を依頼してください。
          </span>
        </Card>
      </Shell>
    );
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return (
      <Shell email={user.email ?? null}>
        <Card><span className="font-semibold text-hanko">SUPABASE_SERVICE_ROLE_KEY が未設定です。</span></Card>
      </Shell>
    );
  }

  const orgName = (m: MyMembership) => (Array.isArray(m.organizations) ? m.organizations[0]?.name : m.organizations?.name) ?? "組織";
  const orgOptions = myMemberships.map((m) => ({ id: m.organization_id, name: orgName(m), role: m.role }));
  const selected = orgOptions.find((o) => o.id === sp.org) ?? orgOptions[0];
  const isAdmin = selected.role === "admin";
  const q = (sp.q ?? "").trim();
  const page = Math.max(1, Number(sp.page) || 1);
  const offset = (page - 1) * PAGE_SIZE;

  const admin = createSupabaseAdmin();
  const { data: rows } = await admin.rpc("org_members_page", {
    p_org: selected.id,
    p_q: q,
    p_limit: PAGE_SIZE,
    p_offset: offset,
  });
  const pageRows = (rows ?? []) as MemberPageRow[];
  const total = pageRows[0]?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const members: MemberRow[] = pageRows.map((r) => ({ userId: r.user_id, email: r.email, role: r.role }));

  const qs = (over: Record<string, string | number>) => {
    const p = new URLSearchParams({ org: selected.id, ...(q ? { q } : {}), ...Object.fromEntries(Object.entries(over).map(([k, v]) => [k, String(v)])) });
    return `/admin/members?${p.toString()}`;
  };

  return (
    <Shell email={user.email ?? null}>
      {orgOptions.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {orgOptions.map((o) => (
            <Link
              key={o.id}
              href={`/admin/members?org=${o.id}`}
              className="focus-ring rounded-full border px-3 py-1.5 text-xs font-semibold"
              style={o.id === selected.id ? { background: "var(--ink)", color: "var(--paper)", borderColor: "var(--ink)" } : { background: "var(--card)", borderColor: "var(--line)" }}
            >
              {o.name}
            </Link>
          ))}
        </div>
      )}

      {/* 検索 */}
      <form action="/admin/members" method="get" className="mb-4 flex items-center gap-2">
        <input type="hidden" name="org" value={selected.id} />
        <div className="flex flex-1 items-center gap-2 rounded-xl border border-line bg-card px-3 py-2">
          <Search size={15} className="text-ink-soft" />
          <input
            name="q"
            defaultValue={q}
            placeholder="メールで検索"
            className="w-full bg-transparent text-sm outline-none"
          />
        </div>
        <button className="focus-ring rounded-xl border border-line bg-card px-3 py-2 text-sm font-semibold">検索</button>
        {q && (
          <Link href={`/admin/members?org=${selected.id}`} className="text-xs font-semibold text-hanko">
            クリア
          </Link>
        )}
      </form>

      <div className="mb-2 text-xs text-ink-soft">
        {selected.name}・{total} 名{q ? `（「${q}」で絞り込み）` : ""}
      </div>

      <MembersClient
        key={`${selected.id}-${q}-${page}`}
        orgId={selected.id}
        isAdmin={isAdmin}
        callerId={user.id}
        members={members}
      />

      {/* ページング */}
      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm">
          {page > 1 ? (
            <Link href={qs({ page: page - 1 })} className="focus-ring rounded-lg border border-line bg-card px-3 py-1.5 font-semibold">前へ</Link>
          ) : <span />}
          <span className="text-xs text-ink-soft">{page} / {totalPages}</span>
          {page < totalPages ? (
            <Link href={qs({ page: page + 1 })} className="focus-ring rounded-lg border border-line bg-card px-3 py-1.5 font-semibold">次へ</Link>
          ) : <span />}
        </div>
      )}
    </Shell>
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
        <span className="text-xs font-bold tracking-widest text-ink-soft">ADMIN / メンバー管理</span>
        {email ? <div className="ml-auto"><SignOutButton /></div> : null}
      </div>
      <div className="mb-5 flex items-center gap-2">
        <Users size={22} />
        <h1 className="text-2xl font-bold">メンバー管理</h1>
      </div>
      {children}
    </main>
  );
}
