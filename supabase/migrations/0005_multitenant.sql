-- ============================================================
-- マルチテナント化: 管理ユーザーを組織(管理会社)に紐づけ、
-- 提出データの閲覧を「所属組織の物件のみ」に絞る。
-- 0001〜0004 の後に実行してください。
-- ============================================================

-- ---------- 組織（管理会社） ----------
create table if not exists public.organizations (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  created_at timestamptz not null default now()
);

-- 物件を組織に紐づける
alter table public.properties
  add column if not exists organization_id uuid references public.organizations(id) on delete set null;
create index if not exists idx_properties_org on public.properties(organization_id);

-- 所属（authユーザー ↔ 組織）
create table if not exists public.organization_members (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id         uuid not null references auth.users(id) on delete cascade,
  role            text not null default 'member',
  created_at      timestamptz not null default now(),
  primary key (organization_id, user_id)
);
create index if not exists idx_org_members_user on public.organization_members(user_id);

alter table public.organizations       enable row level security;
alter table public.organization_members enable row level security;

-- 自分が所属する組織を閲覧可
drop policy if exists "read own orgs" on public.organizations;
create policy "read own orgs" on public.organizations for select to authenticated
  using (
    exists (
      select 1 from public.organization_members m
      where m.organization_id = organizations.id and m.user_id = auth.uid()
    )
  );

-- 自分の所属レコードを閲覧可
drop policy if exists "read own memberships" on public.organization_members;
create policy "read own memberships" on public.organization_members for select to authenticated
  using (user_id = auth.uid());

-- ============================================================
-- 判定ヘルパ（security definer で内部の結合はRLSをバイパス）
-- ============================================================
create or replace function public.can_read_inspection(insp uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.inspections i
    join public.units u             on u.id = i.unit_id
    join public.properties p        on p.id = u.property_id
    join public.organization_members m on m.organization_id = p.organization_id
    where i.id = insp and m.user_id = auth.uid()
  );
$$;

create or replace function public.can_read_item(itm uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.inspection_items it
    where it.id = itm and public.can_read_inspection(it.inspection_id)
  );
$$;

-- ============================================================
-- 提出データの閲覧を組織所属に限定（0001の "(auth) 全件可" を置換）
-- ============================================================
drop policy if exists "read inspections (auth)" on public.inspections;
drop policy if exists "read inspections (org)"  on public.inspections;
create policy "read inspections (org)" on public.inspections for select to authenticated
  using (public.can_read_inspection(id));

drop policy if exists "read areas (auth)" on public.inspection_areas;
drop policy if exists "read areas (org)"  on public.inspection_areas;
create policy "read areas (org)" on public.inspection_areas for select to authenticated
  using (public.can_read_inspection(inspection_id));

drop policy if exists "read items (auth)" on public.inspection_items;
drop policy if exists "read items (org)"  on public.inspection_items;
create policy "read items (org)" on public.inspection_items for select to authenticated
  using (public.can_read_inspection(inspection_id));

drop policy if exists "read photos (auth)" on public.item_photos;
drop policy if exists "read photos (org)"  on public.item_photos;
create policy "read photos (org)" on public.item_photos for select to authenticated
  using (public.can_read_item(item_id));
