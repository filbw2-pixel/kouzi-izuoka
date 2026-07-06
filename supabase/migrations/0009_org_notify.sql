-- ============================================================
-- 提出時の通知: 組織ごとの通知先設定
--   notify_slack_webhook … Slack互換のIncoming Webhook URL（{"text":...}をPOST）
--   notify_email          … 通知先メールアドレス（送信には RESEND_API_KEY 等が必要）
-- 0008 の後に実行してください。
-- ============================================================
alter table public.organizations
  add column if not exists notify_slack_webhook text,
  add column if not exists notify_email text;
