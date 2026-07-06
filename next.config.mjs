/** @type {import('next').NextConfig} */
const nextConfig = {
  // Supabase Storage の署名付きURLで画像を表示する場合はここにホストを追加します。
  // images: { remotePatterns: [{ protocol: "https", hostname: "*.supabase.co" }] },

  // 提出PDFの日本語フォントを、サーバー関数のバンドルに含める（Vercel等でのfs読み込み用）
  outputFileTracingIncludes: {
    "/api/admin/export/inspection/[inspectionId]/pdf": ["./src/server/fonts/**"],
  },
};
export default nextConfig;
