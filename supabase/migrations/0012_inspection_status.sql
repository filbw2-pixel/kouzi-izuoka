-- ============================================================
-- 提出のステータス管理
--   inspections.status は既存（'submitted' 既定）。ワークフローで
--   'submitted'(未対応) → 'in_progress'(対応中) → 'done'(完了) を使う。
--   status_updated_at … 最後にステータスを変更した時刻。
-- 0011 の後に実行してください。
-- ============================================================
alter table public.inspections
  add column if not exists status_updated_at timestamptz;

create index if not exists idx_inspections_status on public.inspections(status);
