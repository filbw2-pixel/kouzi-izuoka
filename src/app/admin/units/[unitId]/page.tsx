import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { getCaller, isOrgAdmin } from "@/lib/admin/orgAccess";
import { resolveLayout } from "@/lib/areas";
import { SignOutButton } from "@/components/admin/SignOutButton";
import { UnitForm } from "@/components/admin/UnitDetailClient";
import { LayoutEditor } from "@/components/admin/LayoutEditor";

export const dynamic = "force-dynamic";

export default async function UnitDetailPage({
  params,
}: {
  params: Promise<{ unitId: string }>;
}) {
  const { unitId } = await params;
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return <Shell><Card>Supabase の設定が不足しています。</Card></Shell>;
  }

  const user = await getCaller();
  if (!user) redirect(`/admin/login?redirect=/admin/units/${unitId}`);

  const admin = createSupabaseAdmin();
  const { data: unit } = await admin
    .from("units")
    .select("id, room_label, layout_type, layout_config, property_id, properties(name, organization_id)")
    .eq("id", unitId)
    .maybeSingle();

  if (!unit) return <Shell email={user.email ?? null}><Card>部屋が見つかりませんでした。</Card></Shell>;
  const prop = Array.isArray(unit.properties) ? unit.properties[0] : unit.properties;
  const orgId = prop?.organization_id as string | undefined;
  if (!orgId || !(await isOrgAdmin(admin, orgId, user.id))) {
    return <Shell email={user.email ?? null}><Card><span className="font-semibold text-hanko">この部屋を管理する権限がありません。</span></Card></Shell>;
  }

  const { count } = await admin
    .from("inspections")
    .select("id", { count: "exact", head: true })
    .eq("unit_id", unitId);

  const hasCustom = !!unit.layout_config;
  const initial = resolveLayout(unit.layout_config);
  const propertyId = unit.property_id as string;

  return (
    <Shell email={user.email ?? null} backHref={`/admin/properties/${propertyId}`}>
      <div className="mb-4">
        <div className="text-xs text-ink-soft">{prop?.name ?? "物件"}</div>
        <h1 className="text-2xl font-bold">
          {unit.room_label as string}
          {unit.layout_type && <span className="ml-2 text-sm font-normal text-ink-soft">{unit.layout_type as string}</span>}
        </h1>
      </div>

      <UnitForm
        unit={{ id: unit.id as string, room_label: unit.room_label as string, layout_type: (unit.layout_type as string | null) ?? null }}
        propertyId={propertyId}
        inspectionCount={count ?? 0}
      />

      <div className="mt-5">
        <LayoutEditor unitId={unit.id as string} initial={initial} hasCustom={hasCustom} />
      </div>
    </Shell>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-line bg-card p-4 text-sm">{children}</p>;
}

function Shell({ children, email, backHref }: { children: React.ReactNode; email?: string | null; backHref?: string }) {
  return (
    <main className="mx-auto min-h-screen w-full max-w-3xl px-5 py-8 font-sans">
      <div className="mb-4 flex items-center gap-2">
        <Link href={backHref ?? "/admin/properties"} className="focus-ring flex items-center gap-1 rounded-full border border-line bg-card px-3 py-1.5 text-sm font-semibold">
          <ChevronLeft size={16} /> 物件
        </Link>
        <span className="text-xs font-bold tracking-widest text-ink-soft">ADMIN / 部屋</span>
        {email ? <div className="ml-auto"><SignOutButton /></div> : null}
      </div>
      {children}
    </main>
  );
}
