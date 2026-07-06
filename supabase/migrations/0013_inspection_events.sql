-- ============================================================
-- 対応履歴（ステータス変更・対応メモ）
--   kind='status' … from_status → to_status の変更
--   kind='note'   … スタッフの対応メモ（note）
--   actor_email は作成時のスナップショット（表示用、変更に追随しない）
-- 閲覧は「その提出を閲覧できる組織メンバー」に限定（can_read_inspection, 0005）。
-- 追加はサーバー(service role)経由のみ。0012 の後に実行してください。
-- ============================================================
create table if not exists public.inspection_events (
  id            uuid primary key default gen_random_uuid(),
  inspection_id uuid not null references public.inspections(id) on delete cascade,
  actor_id      uuid references auth.users(id) on delete set null,
  actor_email   text,
  kind          text not null,               -- 'status' | 'note'
  from_status   text,
  to_status     text,
  note          text,
  created_at    timestamptz not null default now()
);
create index if not exists idx_events_inspection on public.inspection_events(inspection_id, created_at desc);

alter table public.inspection_events enable row level security;

-- 閲覧: その提出を閲覧できる組織メンバーのみ（追加・更新はRLSなし=サーバー経由のみ）
drop policy if exists "read events (org)" on public.inspection_events;
create policy "read events (org)" on public.inspection_events for select to authenticated
  using (public.can_read_inspection(inspection_id));
