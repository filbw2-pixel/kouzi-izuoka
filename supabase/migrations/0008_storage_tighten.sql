-- ============================================================
-- Storage署名付きURLの厳格化
-- 旧: 認証済みなら写真バケット全体を読める（0004）
-- 新: パス先頭の inspection_id を見て、その提出を閲覧できる組織メンバーのみ許可
--     （can_read_inspection は 0005 で定義済みの security definer 関数）
-- パスは "<inspectionId>/<itemId>/<uuid>-<name>" の形式。
-- 0004〜0007 の後に実行してください。
-- ============================================================
drop policy if exists "auth read inspection photos" on storage.objects;
drop policy if exists "org can read inspection photos" on storage.objects;

create policy "org can read inspection photos"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'inspection-photos'
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    and public.can_read_inspection( ((storage.foldername(name))[1])::uuid )
  );
