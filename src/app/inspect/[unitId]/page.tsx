import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { createSupabaseServer } from "@/lib/supabase/server";
import { InspectionFlow } from "@/components/inspection/InspectionFlow";
import { tokenRequired, validateInspectionToken } from "@/lib/links";
import { resolveLayout } from "@/lib/areas";
import type { Unit } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function InspectPage({
  params,
  searchParams,
}: {
  params: Promise<{ unitId: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { unitId } = await params;
  const { token } = await searchParams;
  const supabase = await createSupabaseServer();

  const { data } = await supabase
    .from("units")
    .select("id, room_label, layout_type, layout_config, properties(name, lessor)")
    .eq("id", unitId)
    .single();

  if (!data) {
    return (
      <Notice title="部屋が見つかりませんでした">
        URLをご確認ください。Supabase の設定・シード投入がまだの場合は README をご覧ください。
      </Notice>
    );
  }

  // トークン検証（本番は必須）
  if (tokenRequired()) {
    const link = await validateInspectionToken(unitId, token);
    if (!link) {
      return (
        <Notice title="リンクが無効です" icon>
          このリンクは無効か、有効期限が切れているか、失効しています。お手数ですが、管理会社から最新の入居者リンクを受け取ってください。
        </Notice>
      );
    }
  }

  const prop = Array.isArray(data.properties) ? data.properties[0] : data.properties;
  const unit: Unit = {
    id: data.id,
    roomLabel: data.room_label,
    layoutType: data.layout_type,
    property: { name: prop?.name ?? "物件", lessor: prop?.lessor ?? "貸主" },
    layout: resolveLayout(data.layout_config),
  };

  return <InspectionFlow unit={unit} token={token} />;
}

function Notice({ title, children, icon }: { title: string; children: React.ReactNode; icon?: boolean }) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center gap-4 px-6 text-center font-sans">
      {icon && <ShieldAlert size={40} style={{ color: "var(--hanko)" }} />}
      <p className="text-lg font-bold">{title}</p>
      <p className="text-sm text-ink-soft">{children}</p>
      <Link href="/" className="text-sm font-semibold text-hanko">
        トップに戻る
      </Link>
    </main>
  );
}
