import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { getCaller, isOrgAdmin } from "@/lib/admin/orgAccess";
import { SignOutButton } from "@/components/admin/SignOutButton";
import { PropertyForm, CreateUnitForm } from "@/components/admin/PropertyDetailClient";

export const dynamic = "force-dynamic";

interface UnitRow {
  id: string;
  room_label: string;
  layout_type: string | null;
  layout_config: unknown;
}

export default async function PropertyDetailPage({
  params,
}: {
  params: Promise<{ propertyId: string }>;
}) {
  const { propertyId } = await params;
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return <Shell><Card>Supabase の設定が不足しています。</Card></Shell>;
  }

  const user = await getCaller();
  if (!user) redirect(`/admin/login?redirect=/admin/properties/${propertyId}`);

  const admin = createSupabaseAdmin();
  const { data: property } = await admin
    .from("properties")
    .select("id, name, lessor, organization_id")
    .eq("id", propertyId)
    .maybeSingle();

  if (!property) return <Shell email={user.email ?? null}><Card>物件が見つかりませんでした。</Card></Shell>;
  if (!(await isOrgAdmin(admin, property.organization_id as string, user.id))) {
    return <Shell email={user.email ?? null}><Card><span className="font-semibold text-hanko">この物件を管理する権限がありません。</span></Card></Shell>;
  }

  const { data: unitRows } = await admin
    .from("units")
    .select("id, room_label, layout_type, layout_config")
    .eq("property_id", propertyId)
    .order("room_label");
  const units = (unitRows ?? []) as unknown as UnitRow[];

  // 呼び出し元が admin の組織（移動先候補）
  const { data: memberRows } = await admin
    .from("organization_members")
    .select("organization_id, role, organizations(name)")
    .eq("user_id", user.id)
    .eq("role", "admin");
  const adminOrgs = ((memberRows ?? []) as unknown as { organization_id: string; organizations: { name: string } | { name: string }[] | null }[])
    .map((m) => ({
      id: m.organization_id,
      name: (Array.isArray(m.organizations) ? m.organizations[0]?.name : m.organizations?.name) ?? "組織",
    }));

  return (
    <Shell email={user.email ?? null} title={property.name as string}>
      <PropertyForm
        property={{ id: property.id as string, name: property.name as string, lessor: (property.lessor as string | null) ?? "" }}
        orgs={adminOrgs}
        currentOrgId={property.organization_id as string}
      />

      <div className="mt-5">
        <CreateUnitForm propertyId={propertyId} />
      </div>

      <div className="mt-4 space-y-2">
        <div className="text-sm font-bold">部屋（{units.length}）</div>
        {units.length === 0 ? (
          <p className="rounded-xl border border-line bg-card p-4 text-sm text-ink-soft">部屋がありません。上のフォームから追加してください。</p>
        ) : (
          units.map((u) => (
            <Link
              key={u.id}
              href={`/admin/units/${u.id}`}
              className="focus-ring flex items-center justify-between rounded-xl border border-line bg-card px-4 py-3"
            >
              <div className="flex items-center gap-2">
                <span className="font-semibold">{u.room_label}</span>
                {u.layout_type && <span className="text-xs text-ink-soft">{u.layout_type}</span>}
                {u.layout_config ? (
                  <span className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold" style={{ background: "#F6E4E1", color: "#9E2B20" }}>
                    <Sparkles size={10} /> カスタム
                  </span>
                ) : (
                  <span className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-ink-soft" style={{ background: "var(--wash)" }}>既定</span>
                )}
              </div>
              <ChevronRight size={18} className="text-ink-soft" />
            </Link>
          ))
        )}
      </div>
    </Shell>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-line bg-card p-4 text-sm">{children}</p>;
}

function Shell({ children, email, title }: { children: React.ReactNode; email?: string | null; title?: string }) {
  return (
    <main className="mx-auto min-h-screen w-full max-w-2xl px-5 py-8 font-sans">
      <div className="mb-4 flex items-center gap-2">
        <Link href="/admin/properties" className="focus-ring flex items-center gap-1 rounded-full border border-line bg-card px-3 py-1.5 text-sm font-semibold">
          <ChevronLeft size={16} /> 物件一覧
        </Link>
        <span className="text-xs font-bold tracking-widest text-ink-soft">ADMIN / 物件</span>
        {email ? <div className="ml-auto"><SignOutButton /></div> : null}
      </div>
      {title && <h1 className="mb-4 text-2xl font-bold">{title}</h1>}
      {children}
    </main>
  );
}
