-- ============================================================
-- AIの元の下書きを保存し、入居者の最終版と比較できるようにする
-- 0002_ai_assist.sql の後に実行してください。
--   ai_draft 例: {"hasIssue":true,"point":"フローリング",
--                 "symptoms":["キズ"],"comment":"…","confidence":"medium"}
-- ============================================================
alter table public.inspection_items
  add column if not exists ai_draft jsonb;
