import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, Link2 } from "lucide-react";
import { createSupabaseServer } from "@/lib/supabase/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { SignOutButton } from "@/components/admin/SignOutButton";
import { LinksManager, type UnitWithLinks, type LinkRow } from "@/components/admin/LinksManager";

export const dynamic = "force-dynamic";

interface MyMembership {
  organization_id: string;
}

export default async function LinksPage() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return (
      <Shell>
        <Card>Supabase が未設定です。</Card>
      </Shell>
    );
  }

  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/admin/login?redirect=/admin/links");

  const { data: mine } = await supabase.from("organization_members").select("organization_id");
  const orgIds = ((mine ?? []) as MyMembership[]).map((m) => m.organization_id);

  if (orgIds.length === 0) {
    return (
      <Shell email={user.email ?? null}>
        <Card>
          <span className="font-semibold text-hanko">どの組織にも所属していません。</span>
        </Card>
      </Shell>
    );
  }

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return (
      <Shell email={user.email ?? null}>
        <Card>
          <span className="font-semibold text-hanko">SUPABASE_SERVICE_ROLE_KEY が未設定です。</span>
        </Card>
      </Shell>
    );
  }

  const admin = createSupabaseAdmin();

  // 所属組織の物件 → 部屋 → 有効なリンク
  const { data: props } = await admin
    .from("properties")
    .select("id, name")
    .in("organization_id", orgIds);
  const propMap = new Map<string, string>((props ?? []).map((p) => [p.id as string, p.name as string]));
  const propIds = [...propMap.keys()];

  let units: UnitWithLinks[] = [];
  if (propIds.length) {
    const { data: unitRows } = await admin
      .from("units")
      .select("id, room_label, layout_type, property_id")
      .in("property_id", propIds)
      .order("room_label");
    const unitIds = (unitRows ?? []).map((u) => u.id as string);

    const linksByUnit = new Map<string, LinkRow[]>();
    if (unitIds.length) {
      const { data: links } = await admin
        .from("inspection_links")
        .select("id, token, unit_id, expires_at, use_count, last_used_at, max_uses")
        .in("unit_id", unitIds)
        .eq("revoked", false)
        .order("created_at", { ascending: false });
      for (const l of links ?? []) {
        const arr = linksByUnit.get(l.unit_id as string) ?? [];
        arr.push(l as LinkRow);
        linksByUnit.set(l.unit_id as string, arr);
      }
    }

    units = (unitRows ?? []).map((u) => ({
      id: u.id as string,
      room_label: u.room_label as string,
      layout_type: (u.layout_type as string | null) ?? null,
      property_name: propMap.get(u.property_id as string) ?? "物件",
      links: linksByUnit.get(u.id as string) ?? [],
    }));
  }

  return (
    <Shell email={user.email ?? null}>
      <p className="mb-4 text-sm text-ink-soft">
        部屋ごとに入居者用リンクを発行し、コピーして入居者へ共有します。トークンの無い/失効/期限切れのリンクからは開けません。
      </p>
      <LinksManager units={units} />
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
        <Link
          href="/admin"
          className="focus-ring flex items-center gap-1 rounded-full border border-line bg-card px-3 py-1.5 text-sm font-semibold"
        >
          <ChevronLeft size={16} /> 一覧
        </Link>
        <span className="text-xs font-bold tracking-widest text-ink-soft">ADMIN / 入居者リンク</span>
        {email ? (
          <div className="ml-auto">
            <SignOutButton />
          </div>
        ) : null}
      </div>
      <div className="mb-4 flex items-center gap-2">
        <Link2 size={22} />
        <h1 className="text-2xl font-bold">入居者リンク</h1>
      </div>
      {children}
    </main>
  );
}
