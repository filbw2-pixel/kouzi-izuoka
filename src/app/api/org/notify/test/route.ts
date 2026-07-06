import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { getCaller, isOrgAdmin } from "@/lib/admin/orgAccess";
import { notifySubmission, baseUrlFromRequest, type OrgNotifyConfig } from "@/lib/notify";

export const runtime = "nodejs";

// 通知先へテスト送信（admin のみ）
export async function POST(req: Request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY が未設定です" }, { status: 500 });
  }
  const body = await req.json().catch(() => ({}));
  const organizationId = typeof body.organizationId === "string" ? body.organizationId : "";
  if (!organizationId) return NextResponse.json({ error: "organizationId が必要です" }, { status: 400 });

  const user = await getCaller();
  if (!user) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const admin = createSupabaseAdmin();
  if (!(await isOrgAdmin(admin, organizationId, user.id))) {
    return NextResponse.json({ error: "この組織の管理権限がありません" }, { status: 403 });
  }

  const { data: org } = await admin
    .from("organizations")
    .select("name, notify_slack_webhook, notify_email")
    .eq("id", organizationId)
    .maybeSingle();
  if (!org) return NextResponse.json({ error: "組織が見つかりません" }, { status: 404 });

  const cfg = org as unknown as OrgNotifyConfig;
  if (!cfg.notify_slack_webhook && !cfg.notify_email) {
    return NextResponse.json({ error: "通知先が未設定です。先に保存してください。" }, { status: 400 });
  }

  const result = await notifySubmission(cfg, {
    propertyName: "（テスト）",
    roomLabel: org.name as string,
    residentName: "テスト送信",
    confirmedOn: new Date().toISOString().slice(0, 10),
    reportCount: 0,
    inspectionId: "test",
    baseUrl: baseUrlFromRequest(req),
  });

  return NextResponse.json({
    ok: true,
    result,
    note:
      cfg.notify_email && !result.email
        ? "メールはRESEND_API_KEY/NOTIFY_EMAIL_FROMの設定が必要です"
        : undefined,
  });
}
