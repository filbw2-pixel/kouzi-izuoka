-- ============================================================
-- 部屋・チェック項目のDB化: ユニットごとに間取り/箇所/状態タグを持つ。
-- layout_config = { areas: [{id,name,sub,geo:[x,y,w,h],points:[...]}], symptoms: [...] }
-- 未設定(null)のユニットはアプリ側の DEFAULT_LAYOUT にフォールバックする。
-- 0006_inspection_links.sql の後に実行してください。
-- ============================================================
alter table public.units
  add column if not exists layout_config jsonb;
