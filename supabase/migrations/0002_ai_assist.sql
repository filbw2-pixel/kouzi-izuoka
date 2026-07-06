-- ============================================================
-- AIアシスト: 各報告がAIの下書きから作られたかを記録
-- 0001_init.sql の後に実行してください。
-- ============================================================
alter table public.inspection_items
  add column if not exists ai_assisted boolean not null default false;
