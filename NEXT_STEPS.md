# 開発ステータス / 次回の再開メモ

最終更新: 2026-07-04 (22)

## 直近の締め（2026-07-04）
Git はクリーン、型チェック・Lint・テスト・ビルドOK。CI/テスト整備まで完了。
バックログ3点（検索/期間フィルタ・自分の担当＋担当者通知・重なり検知の回転対応）＋CI・テストを完了。
（前回2026-07-03: 担当者アサイン → 回転対応 → PDFサーバー生成、DEPLOY.md）
主要フロー（組織→物件→部屋→レイアウト→入居者リンク/QR→提出→通知→ステータス/担当/履歴→PDF/CSV→ダッシュボード）は画面から一通り回せる状態。

**次回の再開ポイント**: まず環境を立ち上げ（下記「次回、最初にやること」）、以下から着手。
1. できれば一度、本物のSupabase＋デプロイ環境で通しで動作確認（RLS/Storage/認証/HEIC等はローカルで出ない）。
2. 機能バックログ（下記「次に進める候補」）: 提出の検索・期間フィルタ / 自分の担当フィルタ＋担当者通知 など。

## 直近セッションの記録
2026-07-04 に完了:
- CI（GitHub Actions: typecheck→lint→test→build）＋ Vitest 純粋関数テスト49件
- 幾何ロジックを src/lib/geometry.ts に切り出し（LayoutEditorから利用・テスト対象化）
- 提出の検索（入居者名）・期間フィルタ＋CSVの絞り込み反映
- 「自分の担当」フィルタ＋担当者アサイン時の本人通知（Slack/メール）
- 重なり検知の回転対応（SAT/分離軸判定に置き換え、geometry.tsへ集約）
- CI・テスト整備（Vitest 49件、GitHub Actions で typecheck/lint/test/build）

2026-07-03 に完了:
- 提出詳細のPDF/CSV出力（PDF=印刷ビュー `/admin/[id]/print`、CSV=明細/一覧のダウンロード）
- 組織作成・物件↔組織割当のUI（`/admin/organizations`、物件詳細で別組織へ移動）
- Storage署名付きURLの厳格化（`0008`：所属組織メンバーのみ写真閲覧可）
- レイアウトのビジュアル（ドラッグ）編集（`/admin/units/[id]`）
- 提出時の通知（組織ごとのSlack/メール通知、テスト送信つき）
- メンバー一覧の検索/ページング＋招待リンク（SMTP設定手順も追記）
- 入居者リンクのQRコード表示＋単回利用（1回のみ有効）オプション
- レイアウト編集の強化（グリッドスナップ・重なり検知・複製・矢印キー）
- 提出のステータス管理（未対応/対応中/完了、一覧フィルタ＋詳細で変更）
- 対応履歴（ステータス変更の自動記録＋対応メモ）
- ダッシュボード（ステータス集計・物件別・最近の提出）
- ステータスの担当者アサイン（詳細で担当者を割り当て・履歴記録）
- レイアウトの回転対応（部屋ごとに rot、FloorPlan/エディタに反映、回転リサイズ）
- PDFのサーバー生成（日本語フォント同梱、写真つき、ダウンロード直結）
- DEPLOY.md 作成（Supabase+Vercel のデプロイ/通し確認手順、READMEから参照）

2026-07-02 に完了:
- `7e880c0` 組織メンバー管理UI（`/admin/members`）
- `8f6cc7d` 入居者リンクのトークン化（`/admin/links`）
- `3e89eb1` 部屋・チェック項目のDB化（`units.layout_config`）
- `8b8828a` 物件・部屋・レイアウトの管理UI（`/admin/properties`・`/admin/units/[id]`）

**次回の再開ポイント**: 「次に進める候補」の上から（提出の検索・期間フィルタ、自分の担当フィルタ など）。
まず環境を立ち上げる（下記「次回、最初にやること」）。Git はクリーン。

## いまの状態（動作確認済み）
- Next.js 15 (App Router / TypeScript) + Tailwind + Supabase の土台。
- `npm run build`（型チェック・Lint・全ルート）がクリーンに通る。
- 実装済みの機能:
  - 入居者フロー `/inspect/[unitId]`（情報入力 → 間取りマップ → 部屋ごとの報告 → 確認 → 送信 → 完了）
  - 送信の受け口 `POST /api/inspections`（DB書き込み + 写真を Storage にアップロード。入居者はログイン不要）
  - AIアシスト `POST /api/analyze-photo`（写真解析で箇所・状態・コメント下書きを自動生成。Gemini / Anthropic / mock 切替、既定 mock）
  - クライアント画像圧縮（`src/lib/imageCompress.ts`：長辺1600px・JPEG0.72。AI解析/アップロード高速化）
  - 管理会社 提出一覧 `/admin` と 詳細 `/admin/[inspectionId]`（署名付きURL + AI下書きvs最終版の比較）
  - **管理画面の認証保護（← 今回追加）**
    - Supabase Auth（メール/パスワード）でログイン。`/admin/login` を追加。
    - `src/middleware.ts`（matcher `/admin/:path*`）で未ログインを弾き、各ページでも `getUser()` で二重確認。
    - 管理画面の読み取りを service_role → **ログインユーザーのセッション（RLS準拠）** に変更。
    - 写真の署名付きURLも認証セッションで発行（storageポリシー `0004_auth_storage.sql` 追加）。
    - ヘッダにログアウトボタン。入居者フローには影響なし。
  - **マルチテナント化（← 今回追加）**
    - `organizations` / `organization_members` / `properties.organization_id` を追加。
    - 提出データの閲覧RLSを「所属組織の物件のみ」に変更（`can_read_inspection`/`can_read_item` の security definer 関数で判定）。
    - 管理一覧に所属組織名を表示。未所属アカウントには所属登録を促すメッセージ。
    - seed に組織「株式会社TAC」を追加、`seed_membership.sql` で管理ユーザーを組織へ登録。
  - **組織メンバー管理UI（← 今回追加）** `/admin/members`
    - 追加/招待（既存ユーザーは即追加、未登録メールは inviteUserByEmail で招待）、ロール変更、削除。
    - 操作はその組織のadminのみ。API `/api/org/members` がサーバーで admin 判定→service_roleで実行。
    - メール一覧もサーバー経由（auth.usersはRLS保護のため）。最後のadminの降格/削除は防止。
    - 管理一覧ヘッダに「メンバー管理」リンクを追加。
  - **入居者リンクのトークン化（← 今回追加）**
    - `inspection_links`（トークン/期限/失効/利用記録）を追加、`inspections.link_id` で提出と紐付け。
    - `/admin/links` で部屋ごとにリンク発行・コピー・失効。
    - 入居者ページ表示時と送信APIの両方でサーバー検証。無効/失効/期限切れは拒否。
    - `INSPECT_REQUIRE_TOKEN=false` でローカル時のみ検証オフ可能。
  - **部屋・チェック項目のDB化（← 今回追加）**
    - `units.layout_config`(jsonb) にユニット別の間取り/箇所/状態タグを保持（migration 0007）。
    - `resolveLayout()` で検証、未設定は `DEFAULT_LAYOUT` にフォールバック。
    - 入居者フロー・管理の提出詳細・AIの状態タグ候補が、すべてユニット設定で動くよう配線。
    - seedに 201号室（カスタム1R）を追加し、105号室（既定）との違いを確認可能。
  - **物件・部屋・レイアウトの管理UI（← 今回追加）**
    - `/admin/properties`（一覧・追加）、`/admin/properties/[id]`（物件編集＋部屋追加）、`/admin/units/[id]`（部屋編集＋レイアウトJSONエディタ＋間取りプレビュー）。
    - API `/api/org/properties`・`/api/org/units`（作成/編集/削除）。構造変更は組織adminのみ、実行はservice role。
    - 安全策: 部屋が残る物件は削除不可、提出のある部屋は削除不可。保存時に `validateLayout()` で検証。
    - 管理ヘッダに「物件・部屋」リンクを追加。
  - **提出詳細のPDF/CSV出力（← 今回追加）**
    - PDF: `/admin/[id]/print` の印刷最適化ビュー（写真付き提出証、ブラウザでPDF保存）。
    - CSV: 提出明細（`/api/admin/export/inspection/[id]`）と一覧サマリ（`/api/admin/export/inspections`）。UTF-8 BOM付き。
    - いずれもセッション＋RLSに従い、所属組織の提出のみ対象。
  - **組織作成・物件↔組織割当UI（← 今回追加）**
    - `/admin/organizations`: 組織の作成（作成者=admin）・改名・削除（物件が残ると削除不可）。
    - 物件詳細で所属組織を変更（移動元・移動先の両方が admin であること）。
    - API `/api/org/organizations`、`/api/org/properties` の PATCH に組織移動を追加。
  - **Storage署名付きURLの厳格化（← 今回追加）**
    - `0008_storage_tighten.sql`: 写真バケットの読取を「パス先頭 inspection_id の提出を閲覧できる組織メンバー」に限定。
    - 旧 `0004` の「認証済みなら全読取」ポリシーを置換。
  - **レイアウトのビジュアル（ドラッグ）編集（← 今回追加）**
    - `src/components/admin/LayoutEditor.tsx`: SVGキャンバスで部屋をドラッグ移動・右下ハンドルでリサイズ。
    - 部屋の追加/削除、名前・補足・箇所（1行1つ）・状態タグの編集、既定読込/カスタム解除、JSON読み取り併記。
    - 保存時は `validateLayout()` で検証して `/api/org/units` PATCH。旧JSONエディタは置換。
  - **提出時の通知（← 今回追加）**
    - `organizations.notify_slack_webhook` / `notify_email`（migration 0009）。
    - `/admin/organizations` の「通知設定」で保存＋「テスト送信」。API `/api/org/notify/test`。
    - 提出API末尾で組織の通知先へ送信（`src/lib/notify.ts`。Slack互換Webhook＋Resendメール、非同期・失敗握りつぶし）。
    - メールは `RESEND_API_KEY`/`NOTIFY_EMAIL_FROM` 設定時のみ。
  - **メンバー一覧の検索/ページング＋招待（← 今回追加）**
    - `org_members_page()`（0010）で email 検索＋20件ページング。`listUsers` 全件突合を廃止。
    - メンバー画面を単一組織＋タブ切替＋検索フォーム＋前後ページングに刷新。
    - 招待は `generateLink(invite)` でユーザー作成＋招待リンクを返し、UIでコピー共有可能（SMTP未設定でも運用可）。
    - READMEに SMTP 設定手順（Authentication → SMTP / URL Configuration）を追記。
  - **入居者リンクのQR/単回利用（← 今回追加）**
    - `inspection_links.max_uses`（0011）。1回のみ有効=1、無制限=null。`validateInspectionToken` で `use_count>=max_uses` を無効化。
    - `/admin/links` に「1回のみ有効」チェックとQR表示（`qrcode.react`、クライアントSVG生成）。
    - 発行APIに `singleUse`、一覧に「使用済み（無効）」表示。
  - **レイアウト編集の強化（← 今回追加）**
    - グリッドスナップ（10px・切替）、重なり検知（橙で警告）、部屋の複製、矢印キー微調整（Shiftで10px）。
    - 回転は共有データモデル（geo）と全描画箇所の改修が必要なため今回は見送り。
  - **提出のステータス管理（← 今回追加）**
    - `inspections.status`（submitted/in_progress/done）＋ `status_updated_at`（0012）。定義は `src/lib/status.ts`。
    - 一覧にステータスタブ＋バッジ、詳細に `StatusControl`。更新は `/api/org/inspections`（組織メンバー、service role実行）。
  - **対応履歴（← 今回追加）**
    - `inspection_events`（0013、kind=status/note）。閲覧RLSは can_read_inspection、追加はサーバー経由。
    - ステータス変更時に自動記録、詳細で対応メモ（`AddNoteForm`）を追記。担当者メール・日時のスナップショット。
  - **ダッシュボード（← 今回追加）**
    - `/admin/dashboard`：ステータス集計・分布バー・物件別内訳・最近の提出。RLSで自組織のみ。管理ヘッダにリンク。
  - **担当者アサイン（← 今回追加）**
    - `inspections.assignee_id`（0014）。詳細に `AssigneeControl`（組織メンバーから選択・未割り当て可）。
    - `/api/org/inspections` PATCH に assignee 分岐（メンバー検証＋履歴 kind=assign）。候補は `org_members_page` で解決。
  - **レイアウトの回転対応（← 今回追加）**
    - `AreaConfig.rot`（任意・度）。`resolveLayout`/`validateLayout` で正規化（既定0・後方互換）。
    - `FloorPlan` と `LayoutEditor` に中心まわりの `rotate` 変換を適用。選択パネルに±15°/0°の回転操作。
    - 回転中のリサイズは画面デルタをローカル軸へ変換（-θ回転）。マイグレーション不要（JSON内）。
  - **PDFのサーバー生成（← 今回追加）**
    - `GET /api/admin/export/inspection/[id]/pdf`。`pdf-lib`+`@pdf-lib/fontkit` でサブセット埋め込み。
    - 日本語フォント `src/server/fonts/SawarabiGothic-Regular.ttf`（SIL OFL）を同梱。`next.config.mjs` の outputFileTracingIncludes でバンドル。
    - 写真は署名付きURL→バイト列を embedJpg/embedPng（最大80枚）、A4自動ページ送り。ビルダは `src/lib/pdf/inspectionPdf.ts`。
    - 詳細ページに「PDF」ダウンロード導線を追加（印刷ビューも併存）。

## 次回、最初にやること（環境の立ち上げ）
```bash
npm install
cp .env.example .env.local   # 値を設定
```
Supabase の SQL Editor で順に実行:
1. `supabase/migrations/0001_init.sql`
2. `supabase/migrations/0002_ai_assist.sql`
3. `supabase/migrations/0003_ai_draft.sql`
4. `supabase/migrations/0004_auth_storage.sql`
5. `supabase/migrations/0005_multitenant.sql`
6. `supabase/migrations/0006_inspection_links.sql`
7. `supabase/migrations/0007_unit_layout.sql`
8. `supabase/migrations/0008_storage_tighten.sql`
9. `supabase/migrations/0009_org_notify.sql`
10. `supabase/migrations/0010_member_search.sql`
11. `supabase/migrations/0011_link_single_use.sql`
12. `supabase/migrations/0012_inspection_status.sql`
13. `supabase/migrations/0013_inspection_events.sql`
14. `supabase/migrations/0014_inspection_assignee.sql`
15. `supabase/seed.sql`

**管理ユーザーを作成**: ダッシュボード → Authentication → Users → Add user（確認済みで作成される）。
**組織に所属させる**: `supabase/seed_membership.sql` の email を作成したアドレスに変えて実行（未所属だと一覧が空になる）。
```bash
npm run dev   # http://localhost:3000
# /admin を開くと /admin/login にリダイレクト → 作成したユーザーでログイン
```
AIを本物にするには `.env.local` に `AI_PROVIDER=gemini` と `GEMINI_API_KEY`。

## 次に進める候補（おすすめ順）
1. 本番セットアップ（Supabase+デプロイ）を実機で通しで確認（DEPLOY.md 参照）。
2. 公開API（/api/inspections, /api/analyze-photo）のレート制限・アップロード枚数/サイズ/MIME検証。
3. 未対応の滞留アラート（一定期間 未対応/対応中 のままの提出を定期通知）。
4. コンポーネントの結合テスト（任意。現状はロジックの純粋関数テストのみ）。

## 注意点 / 既知の割り切り
- RLSは組織単位で分離済み。組織・メンバー・物件・部屋・レイアウトはすべて画面から管理可能。写真の署名付きURLも組織メンバーに限定済み。
- 一般公開のサインアップは用意していない（管理ユーザーはダッシュボードで発行）。
- AIプロバイダの既定は `mock`。実運用では gemini か anthropic を設定。
- まだリモートリポジトリへは push していない（ローカルにコミットのみ）。

## 主要ファイルの地図
```
src/middleware.ts                     /admin の認証ガード（今回追加）
src/lib/supabase/middleware.ts        セッション更新+リダイレクト（今回追加）
src/lib/supabase/{client,server,admin}.ts  ブラウザ / 認証セッション / service_role
src/app/admin/login/page.tsx          ログイン画面（今回追加）
src/components/admin/SignOutButton.tsx ログアウト（今回追加）
src/app/admin/page.tsx                提出一覧（認証+RLSで閲覧）
src/app/admin/[inspectionId]/page.tsx 提出詳細（署名付きURL + AI比較）
src/app/admin/members/page.tsx        組織メンバー管理（今回追加）
src/app/api/org/members/route.ts      メンバー追加/招待/ロール変更/削除API（今回追加）
src/components/admin/MembersClient.tsx メンバー管理UI
src/app/admin/links/page.tsx          入居者リンク管理（今回追加）
src/components/admin/LinksManager.tsx  リンク発行/コピー/失効UI（今回追加）
src/app/api/org/links/route.ts        リンク発行/失効API（今回追加）
src/lib/links.ts                      トークン検証
src/lib/areas.ts                      部屋設定の既定値 + resolveLayout + validateLayout
src/lib/admin/orgAccess.ts            物件/部屋の権限ヘルパ（今回追加）
src/app/admin/properties/**           物件・部屋の管理画面（今回追加）
src/app/admin/units/[unitId]/page.tsx 部屋編集＋レイアウト編集（今回追加）
src/app/api/org/properties/route.ts   物件API（今回追加）
src/app/api/org/units/route.ts        部屋API
src/app/admin/[inspectionId]/print/page.tsx  提出証の印刷ビュー（今回追加）
src/app/api/admin/export/**           CSV出力API（今回追加）
src/lib/csv.ts                        CSVヘルパ
src/app/admin/organizations/page.tsx  組織の管理画面（今回追加）
src/components/admin/OrganizationsClient.tsx 組織UI（今回追加）
src/app/api/org/organizations/route.ts 組織API
src/components/admin/LayoutEditor.tsx  レイアウトのドラッグ編集＋回転（今回更新）
src/lib/notify.ts                     通知（Slack/メール）（今回追加）
src/app/api/org/notify/test/route.ts  通知テスト送信
src/app/admin/members/page.tsx        メンバー検索/ページング（今回更新）
src/components/admin/MembersClient.tsx 単一組織メンバーUI＋招待リンク
src/components/admin/LinksManager.tsx  入居者リンク＋QR＋単回利用
src/lib/status.ts                     提出ステータス定義（今回追加）
src/components/admin/StatusControl.tsx ステータス変更UI（今回追加）
src/app/api/org/inspections/route.ts  ステータス更新＋対応メモAPI（今回更新）
src/components/admin/AddNoteForm.tsx  対応メモ追加UI（今回追加）
src/app/admin/dashboard/page.tsx      ダッシュボード
src/components/admin/AssigneeControl.tsx 担当者アサインUI
src/lib/pdf/inspectionPdf.ts          PDFビルダ（今回追加）
src/app/api/admin/export/inspection/[inspectionId]/pdf/route.ts  PDF出力
src/lib/admin/inspectionFilter.ts     一覧の検索/期間/担当フィルタ共通化
src/lib/geometry.ts                   幾何（回転/SAT/座標変換・テスト対象）（今回追加）
test/                                 Vitest 純粋関数テスト（今回追加）
.github/workflows/ci.yml              CI（typecheck/lint/test/build）（今回追加）
vitest.config.ts                      Vitest設定（@ エイリアス）（今回追加）
src/server/fonts/SawarabiGothic-Regular.ttf  同梱フォント（今回追加）
src/components/admin/CreatePropertyForm.tsx / PropertyDetailClient.tsx / UnitDetailClient.tsx  管理UI（今回追加）
src/app/inspect/[unitId]/page.tsx     入居者フローの入口
src/components/inspection/            フロー本体・間取り図・部屋シート・共通UI
src/lib/ai/analyzePhoto.ts            AI解析（プロバイダ切替の中心）
src/lib/imageCompress.ts              クライアント画像圧縮
src/app/api/analyze-photo/route.ts    写真解析エンドポイント
src/app/api/inspections/route.ts      送信の保存 + 画像アップロード + ai_draft保存
supabase/migrations/*.sql（0005=マルチテナント）, seed.sql, seed_membership.sql
```
詳細は README.md を参照。
