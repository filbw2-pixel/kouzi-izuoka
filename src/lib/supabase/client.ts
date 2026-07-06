import { createBrowserClient } from "@supabase/ssr";

// ブラウザ（クライアントコンポーネント）用。anon キーで動作します。
export function createSupabaseBrowser() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
