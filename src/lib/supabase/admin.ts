import { createClient } from "@supabase/supabase-js";

// サーバー専用。service role キーでRLSをバイパスします。
// 入居者の送信データ書き込み・画像アップロード・管理画面の閲覧に使用。
// ※ このモジュールをクライアントから import しないこと。
export function createSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
