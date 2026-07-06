-- ============================================================
-- 入居者リンクのトークン化
-- 管理会社が部屋ごとに発行する、推測不可能なトークン付きリンク。
-- 失効(revoked)・期限(expires_at)・利用記録(use_count/last_used_at)を持つ。
-- 検証・発行・失効はすべてサーバー(service role)経由で行うため、
-- RLSは有効化しつつ anon/authenticated 向けポリシーは作らない（直接アクセス不可）。
-- 0005_multitenant.sql の後に実行してください。
-- ============================================================
create table if not exists public.inspection_links (
  id           uuid primary key default gen_random_uuid(),
  token        text not null unique,          -- URLに載る推測不可能な値
  unit_id      uuid not null references public.units(id) on delete cascade,
  created_by   uuid references auth.users(id) on delete set null,
  expires_at   timestamptz,                   -- null = 無期限
  revoked      boolean not null default false,
  use_count    int not null default 0,
  last_used_at timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists idx_links_unit  on public.inspection_links(unit_id);
create index if not exists idx_links_token on public.inspection_links(token);

-- どのリンク経由の提出かを記録
alter table public.inspections
  add column if not exists link_id uuid references public.inspection_links(id) on delete set null;

alter table public.inspection_links enable row level security;
-- ポリシーは作らない = anon/authenticated からの直接アクセス不可（サーバー経由のみ）
