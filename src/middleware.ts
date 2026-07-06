import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  return await updateSession(request);
}

// /admin 配下のみ認証を要求（入居者フローには影響しない）
export const config = {
  matcher: ["/admin/:path*"],
};
