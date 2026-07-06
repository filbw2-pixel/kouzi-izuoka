-- ============================================================
-- 管理ユーザーを組織に追加する（マルチテナントの所属登録）
-- 事前に Supabase ダッシュボード(Authentication → Users)でユーザーを作成し、
-- 下の email を作成したアドレスに書き換えて実行してください。
-- ============================================================
insert into public.organization_members (organization_id, user_id, role)
select
  '22222222-2222-2222-2222-222222222222',  -- 株式会社TAC（seed.sql と同じID）
  u.id,
  'admin'
from auth.users u
where u.email = 'admin@example.com'          -- ← 作成した管理ユーザーのメールに変更
on conflict (organization_id, user_id) do nothing;
