import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, Boxes } from "lucide-react";
import { createSupabaseServer } from "@/lib/supabase/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { SignOutButton } from "@/components/admin/SignOutButton";
import { OrganizationsClient, type Org } from "@/components/admin/OrganizationsClient";

export const dynamic = "force-dynamic";

interface Membership {
  organization_id: string;
  role: string;
}
interface OrgRow {
  id: string;
  name: string;
  notify_slack_webhook: string | null;
  notify_email: string | null;
  properties: { count: number }[];
  organization_members: { count: number }[];
}

export default async function OrganizationsPage() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return <Shell><Card>Supabase が未設定です。</Card></Shell>;
  }
  const supabase = await createSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/admin/login?redirect=/admin/organizations");

  const { data: mine } = await supabase.from("organization_members").select("organization_id, role");
  const memberships = (mine ?? []) as Membership[];
  const roleById = new Map(memberships.map((m) => [m.organization_id, m.role]));
  const orgIds = memberships.map((m) => m.organization_id);

  let orgs: Org[] = [];
  if (orgIds.length && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const admin = createSupabaseAdmin();
    const { data } = await admin
      .from("organizations")
      .select("id, name, notify_slack_webhook, notify_email, properties(count), organization_members(count)")
      .in("id", orgIds)
      .order("name");
    orgs = ((data ?? []) as unknown as OrgRow[]).map((o) => {
      const role = roleById.get(o.id) ?? "member";
      const admin = role === "admin";
      return {
        id: o.id,
        name: o.name,
        role,
        property_count: o.properties?.[0]?.count ?? 0,
        member_count: o.organization_members?.[0]?.count ?? 0,
        // 通知先は admin のみに渡す
        notify_slack_webhook: admin ? o.notify_slack_webhook : null,
        notify_email: admin ? o.notify_email : null,
      };
    });
  }

  return (
    <Shell email={user.email ?? null}>
      <p className="mb-4 text-sm text-ink-soft">
        所属する組織（管理会社）の一覧です。新しい組織を作成すると、あなたが管理者になります。物件の割り当ては各物件の編集画面から行えます。
      </p>
      <OrganizationsClient initialOrgs={orgs} />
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
        <span className="text-xs font-bold tracking-widest text-ink-soft">ADMIN / 組織</span>
        {email ? <div className="ml-auto"><SignOutButton /></div> : null}
      </div>
      <div className="mb-4 flex items-center gap-2">
        <Boxes size={22} />
        <h1 className="text-2xl font-bold">組織</h1>
      </div>
      {children}
    </main>
  );
}
