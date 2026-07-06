-- ============================================================
-- 入居時チェック 初期スキーマ
-- Supabase SQL Editor に貼り付けて実行、または supabase CLI で適用します。
-- ============================================================

-- ---------- 物件・部屋 ----------
create table if not exists public.properties (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,                 -- 例: グロースハイツ新石切Ⅱ
  lessor     text not null,                 -- 貸主 例: 株式会社TAC
  created_at timestamptz not null default now()
);

create table if not exists public.units (
  id           uuid primary key default gen_random_uuid(),
  property_id  uuid not null references public.properties(id) on delete cascade,
  room_label   text not null,               -- 例: 105号室
  layout_type  text,                        -- 例: 1LDK
  created_at   timestamptz not null default now()
);

-- ---------- 入居時チェック（1回の提出） ----------
create table if not exists public.inspections (
  id             uuid primary key default gen_random_uuid(),
  unit_id        uuid not null references public.units(id) on delete cascade,
  resident_name  text not null,
  resident_phone text,
  confirmed_on   date not null,
  status         text not null default 'submitted',   -- draft | submitted
  submitted_at   timestamptz not null default now(),
  created_at     timestamptz not null default now()
);

-- 確認済みの部屋（報告0件でも「確認した」記録を残す）
create table if not exists public.inspection_areas (
  id            uuid primary key default gen_random_uuid(),
  inspection_id uuid not null references public.inspections(id) on delete cascade,
  area_key      text not null,              -- 'ldk', 'yoshitsu' ...
  confirmed     boolean not null default true,
  unique (inspection_id, area_key)
);

-- 個別の報告項目（キズ・汚れなど）
create table if not exists public.inspection_items (
  id            uuid primary key default gen_random_uuid(),
  inspection_id uuid not null references public.inspections(id) on delete cascade,
  area_key      text not null,              -- どの部屋か
  point         text,                       -- 箇所 例: フローリング
  symptoms      text[] not null default '{}',  -- 状態 例: {キズ,へこみ}
  comment       text,
  sort_order    int not null default 0,
  created_at    timestamptz not null default now()
);

-- 報告に添付された写真（Supabase Storage 上のパス）
create table if not exists public.item_photos (
  id           uuid primary key default gen_random_uuid(),
  item_id      uuid not null references public.inspection_items(id) on delete cascade,
  storage_path text not null,               -- inspection-photos バケット内のパス
  created_at   timestamptz not null default now()
);

create index if not exists idx_units_property on public.units(property_id);
create index if not exists idx_inspections_unit on public.inspections(unit_id);
create index if not exists idx_items_inspection on public.inspection_items(inspection_id);
create index if not exists idx_areas_inspection on public.inspection_areas(inspection_id);
create index if not exists idx_photos_item on public.item_photos(item_id);

-- ============================================================
-- Row Level Security
--   物件・部屋: 誰でも閲覧可（入居者ページの表示に必要）
--   提出データ: 書き込みはサーバー(service role)経由でRLSをバイパス。
--   閲覧はログイン済み(管理会社)のみ許可 → 本番で認証を導入する前提。
-- ============================================================
alter table public.properties       enable row level security;
alter table public.units            enable row level security;
alter table public.inspections      enable row level security;
alter table public.inspection_areas enable row level security;
alter table public.inspection_items enable row level security;
alter table public.item_photos      enable row level security;

-- 物件・部屋は匿名でも閲覧可
drop policy if exists "read properties" on public.properties;
create policy "read properties" on public.properties for select using (true);

drop policy if exists "read units" on public.units;
create policy "read units" on public.units for select using (true);

-- 提出データはログイン済みユーザーのみ閲覧可
drop policy if exists "read inspections (auth)" on public.inspections;
create policy "read inspections (auth)" on public.inspections for select to authenticated using (true);

drop policy if exists "read areas (auth)" on public.inspection_areas;
create policy "read areas (auth)" on public.inspection_areas for select to authenticated using (true);

drop policy if exists "read items (auth)" on public.inspection_items;
create policy "read items (auth)" on public.inspection_items for select to authenticated using (true);

drop policy if exists "read photos (auth)" on public.item_photos;
create policy "read photos (auth)" on public.item_photos for select to authenticated using (true);

-- ============================================================
-- Storage: 写真バケット（非公開）
--   アップロードはサーバー(service role)から実行。
--   表示は署名付きURLで行う想定。
-- ============================================================
insert into storage.buckets (id, name, public)
values ('inspection-photos', 'inspection-photos', false)
on conflict (id) do nothing;
