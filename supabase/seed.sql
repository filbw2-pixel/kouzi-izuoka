-- ============================================================
-- サンプルデータ（PDFの物件）
-- 0001〜0005 の後に流してください。
-- ============================================================

-- 管理会社（組織）
insert into public.organizations (id, name)
values ('22222222-2222-2222-2222-222222222222', '株式会社TAC')
on conflict (id) do nothing;

-- 物件（組織に紐づけ）
insert into public.properties (id, name, lessor, organization_id)
values (
  '11111111-1111-1111-1111-111111111111',
  'グロースハイツ新石切Ⅱ',
  '株式会社TAC',
  '22222222-2222-2222-2222-222222222222'
)
on conflict (id) do update set organization_id = excluded.organization_id;

-- 部屋
insert into public.units (id, property_id, room_label, layout_type)
values (
  '00000000-0000-0000-0000-000000000105',
  '11111111-1111-1111-1111-111111111111',
  '105号室',
  '1LDK'
)
on conflict (id) do nothing;

-- 管理ユーザーを組織に追加するには supabase/seed_membership.sql を参照。

-- ============================================================
-- 部屋設定(layout_config)のデモ:
--   105号室 … layout_config は未設定 → アプリの DEFAULT_LAYOUT にフォールバック
--   201号室 … 1R のカスタム設定を持たせ、間取り・チェック項目が変わることを示す
-- ============================================================
insert into public.units (id, property_id, room_label, layout_type, layout_config)
values (
  '00000000-0000-0000-0000-000000000201',
  '11111111-1111-1111-1111-111111111111',
  '201号室',
  '1R',
  '{
    "areas": [
      {"id":"washitsu","name":"洋室","sub":"6.0畳","geo":[140,30,130,250],
       "points":["フローリング","壁紙","天井","窓・サッシ","クローゼット","照明","その他"]},
      {"id":"unitbath","name":"ユニットバス","sub":"","geo":[30,30,90,90],
       "points":["浴槽","便器","洗面","壁・床","換気","その他"]},
      {"id":"kitchen","name":"キッチン","sub":"","geo":[30,130,90,150],
       "points":["シンク","コンロ","床","壁","収納","その他"]},
      {"id":"genkan","name":"玄関","sub":"","geo":[30,300,90,70],
       "points":["床・土間","ドア・鍵","壁","照明","その他"]},
      {"id":"balcony","name":"バルコニー","sub":"","geo":[140,300,130,40],
       "points":["床","手すり","排水","その他"]}
    ],
    "symptoms": ["キズ","汚れ","へこみ","破損","変色","動作不良","その他"]
  }'::jsonb
)
on conflict (id) do update set layout_config = excluded.layout_config;
