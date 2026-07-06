-- ============================================================
-- 認証済み(管理会社)ユーザーが写真バケットを閲覧できるようにする。
-- 管理画面の署名付きURL発行に必要。
-- 0001〜0003 の後に実行してください。
-- ============================================================
drop policy if exists "auth read inspection photos" on storage.objects;
create policy "auth read inspection photos"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'inspection-photos');
