import Link from "next/link";
import { ChevronRight, Link2 } from "lucide-react";
import { createSupabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function Home() {
  const supabase = await createSupabaseServer();
  const { data: units, error } = await supabase
    .from("units")
    .select("id, room_label, layout_type, properties(name)")
    .order("created_at", { ascending: true });

  const configured = !!process.env.NEXT_PUBLIC_SUPABASE_URL;
  const requireToken = process.env.INSPECT_REQUIRE_TOKEN !== "false";

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col px-6 py-12 font-sans">
      <p className="text-xs font-bold tracking-widest text-ink-soft">MOVE-IN INSPECTION</p>
      <h1 className="mt-3 text-2xl font-bold">入居時チェック</h1>
      <p className="mt-2 text-sm text-ink-soft">
        入居者が部屋の状況を写真で記録・報告するアプリです。
        {requireToken
          ? "入居者は管理会社が発行したリンクから開始します。"
          : "物件を選んで開始してください。"}
      </p>

      {!configured && (
        <div className="mt-6 rounded-xl border border-line bg-card p-4 text-sm">
          <p className="font-semibold text-hanko">Supabase が未設定です</p>
          <p className="mt-1 text-ink-soft">
            <code>.env.local</code> に接続情報を設定し、<code>supabase/migrations</code> と{" "}
            <code>supabase/seed.sql</code> を実行してください。詳しくは README を参照。
          </p>
        </div>
      )}

      {requireToken ? (
        <div className="mt-8 rounded-xl border border-line bg-card p-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Link2 size={16} /> 入居者リンクはトークン制です
          </div>
          <p className="mt-1 text-sm text-ink-soft">
            各部屋の入居者用リンクは管理画面で発行し、入居者に共有します。トークンの無いURLからは開けません。
          </p>
          <Link href="/admin/links" className="mt-3 inline-block text-sm font-semibold text-hanko">
            管理画面でリンクを発行する →
          </Link>
        </div>
      ) : (
        <div className="mt-8 space-y-2">
          <p className="mb-1 text-xs text-ink-soft">開発モード（トークン検証オフ）</p>
          {(units ?? []).map((u) => {
            const prop = Array.isArray(u.properties) ? u.properties[0] : u.properties;
            return (
              <Link
                key={u.id}
                href={`/inspect/${u.id}`}
                className="focus-ring flex items-center justify-between rounded-xl border border-line bg-card px-4 py-3.5"
              >
                <span>
                  <span className="font-semibold">{prop?.name ?? "物件"}</span>
                  <span className="ml-2 text-sm text-ink-soft">
                    {u.room_label}
                    {u.layout_type ? `・${u.layout_type}` : ""}
                  </span>
                </span>
                <ChevronRight size={18} className="text-ink-soft" />
              </Link>
            );
          })}
          {configured && !error && (units ?? []).length === 0 && (
            <p className="rounded-xl border border-line bg-card p-4 text-sm text-ink-soft">
              物件が登録されていません。<code>supabase/seed.sql</code> を実行するとサンプルが追加されます。
            </p>
          )}
        </div>
      )}

      <div className="mt-auto pt-10">
        <Link href="/admin" className="text-sm font-semibold text-hanko">
          管理会社向け：提出一覧を見る →
        </Link>
      </div>
    </main>
  );
}
