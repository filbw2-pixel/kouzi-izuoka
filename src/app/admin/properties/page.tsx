import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, ChevronRight, Building2 } from "lucide-react";
import { createSupabaseServer } from "@/lib/supabase/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { SignOutButton } from "@/components/admin/SignOutButton";
import { CreatePropertyForm } from "@/components/admin/CreatePropertyForm";

export const dynamic = "force-dynamic";

interface MyMembership {
  organization_id: string;
  role: string;
  organizations: { name: string } | { name: string }[] | null;
}
interface PropRow {
  id: string;
  name: string;
  lessor: string | null;
  organization_id: string;
  units: { count: number }[];
}

export default async function PropertiesPage() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return <Shell><Card>Supabase が未設定です。</Card></Shell>;
  }
  const supabase = await createSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/admin/login?redirect=/admin/properties");

  const { data: mine } = await supabase
    .from("organization_members")
    .select("organization_id, role, organizations(name)");
  const memberships = (mine ?? []) as unknown as MyMembership[];
  const orgName = (m: MyMembership) => (Array.isArray(m.organizations) ? m.organizations[0]?.name : m.organizations?.name) ?? "組織";
  const adminOrgs = memberships.filter((m) => m.role === "admin").map((m) => ({ id: m.organization_id, name: orgName(m) }));

  if (adminOrgs.length === 0) {
    return (
      <Shell email={user.email ?? null}>
        <Card>
          <span className="font-semibold text-hanko">物件・部屋の管理は管理者（admin）のみ行えます。</span>
          <span className="mt-1 block text-ink-soft">管理者権限を持つ組織がありません。</span>
        </Card>
      </Shell>
    );
  }

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return <Shell email={user.email ?? null}><Card><span className="font-semibold text-hanko">SUPABASE_SERVICE_ROLE_KEY が未設定です。</span></Card></Shell>;
  }

  const admin = createSupabaseAdmin();
  const { data: props } = await admin
    .from("properties")
    .select("id, name, lessor, organization_id, units(count)")
    .in("organization_id", adminOrgs.map((o) => o.id))
    .order("name");
  const properties = (props ?? []) as unknown as PropRow[];

  return (
    <Shell email={user.email ?? null}>
      <CreatePropertyForm orgs={adminOrgs} />

      <div className="mt-4 space-y-2">
        {properties.length === 0 ? (
          <p className="rounded-xl border border-line bg-card p-4 text-sm text-ink-soft">
            物件がありません。上のフォームから追加してください。
          </p>
        ) : (
          properties.map((p) => {
            const unitCount = p.units?.[0]?.count ?? 0;
            return (
              <Link
                key={p.id}
                href={`/admin/properties/${p.id}`}
                className="focus-ring flex items-center justify-between rounded-xl border border-line bg-card px-4 py-3"
              >
                <div>
                  <div className="font-semibold">{p.name}</div>
                  <div className="mt-0.5 text-xs text-ink-soft">
                    {p.lessor ?? "—"}・{unitCount} 部屋
                  </div>
                </div>
                <ChevronRight size={18} className="text-ink-soft" />
              </Link>
            );
          })
        )}
      </div>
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
        <span className="text-xs font-bold tracking-widest text-ink-soft">ADMIN / 物件・部屋</span>
        {email ? <div className="ml-auto"><SignOutButton /></div> : null}
      </div>
      <div className="mb-4 flex items-center gap-2">
        <Building2 size={22} />
        <h1 className="text-2xl font-bold">物件・部屋</h1>
      </div>
      {children}
    </main>
  );
}
