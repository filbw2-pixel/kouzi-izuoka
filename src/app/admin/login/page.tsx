"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, Lock } from "lucide-react";
import { createSupabaseBrowser } from "@/lib/supabase/client";

function LoginForm() {
  const router = useRouter();
  const sp = useSearchParams();
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const configured = !!process.env.NEXT_PUBLIC_SUPABASE_URL;

  async function signIn() {
    if (!email || !pw) return;
    setBusy(true);
    setErr(null);
    try {
      const supabase = createSupabaseBrowser();
      const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
      if (error) {
        setErr("メールアドレスまたはパスワードが違います。");
        setBusy(false);
        return;
      }
      const dest = sp.get("redirect") || "/admin";
      router.push(dest);
      router.refresh();
    } catch {
      setErr("ログインに失敗しました。時間をおいて再度お試しください。");
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center px-6 font-sans">
      <div className="mb-6">
        <div
          className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl"
          style={{ background: "var(--ink)", color: "var(--paper)" }}
        >
          <Lock size={20} />
        </div>
        <p className="text-xs font-bold tracking-widest text-ink-soft">ADMIN</p>
        <h1 className="mt-1 text-2xl font-bold">管理会社ログイン</h1>
        <p className="mt-1 text-sm text-ink-soft">提出された入居時チェックを閲覧するにはログインしてください。</p>
      </div>

      {!configured ? (
        <p className="rounded-xl border border-line bg-card p-4 text-sm">
          <span className="font-semibold text-hanko">Supabase が未設定です。</span>
          <span className="mt-1 block text-ink-soft">
            <code>.env.local</code> を設定し、管理ユーザーを作成してください（README 参照）。
          </span>
        </p>
      ) : (
        <div className="space-y-3">
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">メールアドレス</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              placeholder="admin@example.com"
              className="w-full rounded-xl border border-line bg-card px-3 py-3 text-base outline-none"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">パスワード</span>
            <input
              type="password"
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              autoComplete="current-password"
              onKeyDown={(e) => e.key === "Enter" && signIn()}
              placeholder="••••••••"
              className="w-full rounded-xl border border-line bg-card px-3 py-3 text-base outline-none"
            />
          </label>

          {err && <p className="text-sm text-hanko">{err}</p>}

          <button
            onClick={signIn}
            disabled={busy || !email || !pw}
            className="focus-ring flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-base font-bold"
            style={{
              background: busy || !email || !pw ? "#B7B2A6" : "var(--ink)",
              color: "var(--paper)",
            }}
          >
            {busy ? <Loader2 size={18} className="animate-spin" /> : null}
            ログイン
          </button>

          <p className="pt-2 text-xs text-ink-soft">
            アカウントは Supabase ダッシュボード（Authentication → Users）で発行します。
          </p>
        </div>
      )}
    </main>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
