-- ============================================================
-- 提出の担当者アサイン
--   assignee_id … 対応担当の auth.users。null = 未割り当て。
--   担当者は「その提出の組織メンバー」であることをアプリ側で検証する。
-- 0013 の後に実行してください。
-- ============================================================
alter table public.inspections
  add column if not exists assignee_id uuid references auth.users(id) on delete set null;

create index if not exists idx_inspections_assignee on public.inspections(assignee_id);
