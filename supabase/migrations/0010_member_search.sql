-- ============================================================
-- メンバー一覧の検索/ページング（service role専用の security definer 関数）
-- auth.users を参照するため anon/authenticated には非公開。
-- 0009 の後に実行してください。
-- ============================================================

-- メールから既存ユーザーIDを引く（listUsers 全件突合の置き換え）
create or replace function public.get_user_id_by_email(p_email text)
returns uuid
language sql security definer stable set search_path = public, auth
as $$
  select id from auth.users where lower(email) = lower(p_email) limit 1;
$$;

-- 組織メンバーの検索＋ページング（total を各行に付与）
create or replace function public.org_members_page(p_org uuid, p_q text, p_limit int, p_offset int)
returns table (user_id uuid, email text, role text, created_at timestamptz, total bigint)
language sql security definer stable set search_path = public, auth
as $$
  with base as (
    select m.user_id, u.email::text as email, m.role, m.created_at
    from public.organization_members m
    join auth.users u on u.id = m.user_id
    where m.organization_id = p_org
      and (coalesce(p_q, '') = '' or u.email ilike '%' || p_q || '%')
  )
  select b.user_id, b.email, b.role, b.created_at,
         (select count(*) from base)::bigint as total
  from base b
  order by (b.role = 'admin') desc, b.email
  limit greatest(coalesce(p_limit, 20), 1)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke all on function public.get_user_id_by_email(text) from public;
revoke all on function public.org_members_page(uuid, text, int, int) from public;
grant execute on function public.get_user_id_by_email(text) to service_role;
grant execute on function public.org_members_page(uuid, text, int, int) to service_role;
