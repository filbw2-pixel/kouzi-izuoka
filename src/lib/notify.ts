// 提出時の通知。Slack互換Webhookと（設定時のみ）Resendメールに送る。
// いずれも失敗しても例外を投げず boolean を返す（提出処理を止めない）。

export interface OrgNotifyConfig {
  notify_slack_webhook: string | null;
  notify_email: string | null;
}

export interface SubmissionNotice {
  propertyName: string;
  roomLabel: string;
  residentName: string;
  confirmedOn: string;
  reportCount: number;
  inspectionId: string;
  baseUrl: string;
}

export function buildMessage(n: SubmissionNotice): string {
  const detail = n.baseUrl ? `\n詳細: ${n.baseUrl}/admin/${n.inspectionId}` : "";
  return (
    `入居時チェックが提出されました\n` +
    `物件: ${n.propertyName} ${n.roomLabel}\n` +
    `入居者: ${n.residentName}\n` +
    `確認日: ${n.confirmedOn}\n` +
    `報告: ${n.reportCount}件` +
    detail
  );
}

async function postWebhook(url: string, text: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function sendEmail(to: string, subject: string, text: string): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.NOTIFY_EMAIL_FROM;
  if (!key || !from) return false; // メール送信は未設定ならスキップ
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to, subject, text }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// 設定済みチャンネルへ通知。結果（成功したチャンネル）を返す。
export async function notifySubmission(
  cfg: OrgNotifyConfig,
  n: SubmissionNotice,
): Promise<{ slack: boolean; email: boolean }> {
  const text = buildMessage(n);
  const result = { slack: false, email: false };
  if (cfg.notify_slack_webhook) {
    result.slack = await postWebhook(cfg.notify_slack_webhook, text);
  }
  if (cfg.notify_email) {
    result.email = await sendEmail(cfg.notify_email, `【入居時チェック】${n.propertyName} ${n.roomLabel}`, text);
  }
  return result;
}

export interface AssignmentNotice {
  assigneeEmail: string;
  propertyName: string;
  roomLabel: string;
  inspectionId: string;
  baseUrl: string;
}

// 担当者アサイン時の通知。
//  - 組織のSlack互換Webhookが設定されていれば投稿
//  - Resend が設定されていれば担当者本人へメール
export async function notifyAssignment(
  webhook: string | null,
  n: AssignmentNotice,
): Promise<{ slack: boolean; email: boolean }> {
  const link = n.baseUrl ? `\n${n.baseUrl}/admin/${n.inspectionId}` : "";
  const result = { slack: false, email: false };
  if (webhook) {
    result.slack = await postWebhook(webhook, `担当者アサイン: ${n.propertyName} ${n.roomLabel} → ${n.assigneeEmail}${link}`);
  }
  result.email = await sendEmail(
    n.assigneeEmail,
    `【入居時チェック】担当に割り当てられました：${n.propertyName} ${n.roomLabel}`,
    `あなたが次の提出の担当になりました。\n物件: ${n.propertyName} ${n.roomLabel}${link}`,
  );
  return result;
}
export function baseUrlFromRequest(req: Request): string {
  if (process.env.NEXT_PUBLIC_APP_URL) return process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  const h = req.headers;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return host ? `${proto}://${host}` : "";
}
