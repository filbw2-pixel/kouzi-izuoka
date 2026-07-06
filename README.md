# 入居時チェック（入居者用）— Next.js + Supabase

賃貸の「入居時チェックシート」を電子化するWebアプリの土台です。入居者がスマホで部屋の間取り図をタップして各部屋を見て回り、キズ・汚れを写真＋コメントで報告し、管理会社へ送信します。

- **フロントエンド**: Next.js 15 (App Router) / TypeScript / Tailwind CSS
- **バックエンド**: Supabase（Postgres / Storage）
- サンプル物件: グロースハイツ新石切Ⅱ 105号室（1LDK）

## 画面
- `/` トップ（物件一覧）
- `/inspect/[unitId]?token=...` 入居者フロー（情報入力 → 間取りマップ → 部屋ごとの報告 → 確認 → 送信 → 完了）。**有効なトークンが必要**
- `/admin/login` 管理会社ログイン（Supabase Auth・メール/パスワード）
- `/admin` 管理会社向けの提出一覧（**ログイン必須**）
- `/admin/members` 組織メンバー管理（追加・招待・ロール変更・削除。管理者のみ操作可）
- `/admin/links` 入居者リンクの発行・コピー・失効（部屋ごと）
- `/admin/dashboard` ダッシュボード（ステータス集計・物件別・最近の提出）
- `/admin/organizations` 組織（管理会社）の作成・改名・削除、通知設定（Slack/メール）、所属の確認（管理者のみ）
- `/admin/properties` 物件の一覧・追加、`/admin/properties/[id]` 物件編集＋部屋の追加＋**別組織への移動**、`/admin/units/[id]` 部屋編集＋レイアウトのビジュアル編集（ドラッグ）（管理者のみ）
- `/admin/[inspectionId]` 提出の詳細。写真は Storage の署名付きURLで表示し、AIアシスト報告は「AIの下書き」と「入居者の最終版」を並べて比較表示（変更箇所をハイライト）。PDF/印刷・CSV出力への導線あり。
- `/admin/[inspectionId]/print` 提出証の印刷用ビュー（ブラウザの「PDFで保存」で保管用PDFに）
- `POST /api/inspections` 送信の受け口（DB書き込み＋写真アップロード）

## AIアシスト（写真からのキズ検知・コメント自動生成）

入居者が写真を追加した瞬間に、AIがその画像を解析して「箇所・状態タグ・コメント下書き」を自動で埋めます。入居者は内容を確認・修正してから報告を追加できます。AIが下書きした報告には「AI下書き」バッジが付き、`inspection_items.ai_assisted` に記録されます。

### 仕組み
```
写真追加 → POST /api/analyze-photo → src/lib/ai/analyzePhoto.ts
        → プロバイダ(Gemini / Anthropic / mock)へ画像を送信
        → 構造化JSON { hasIssue, point, symptoms[], comment, confidence } を返す
        → 空のフィールドだけを下書きで埋める（入力済みは尊重）
```
候補外の箇所・タグはサーバー側で除外し、常に安全な形に正規化します。

### プロバイダ設定（`.env.local`）
| 変数 | 説明 |
| --- | --- |
| `AI_PROVIDER` | `gemini` / `anthropic` / `mock`（未設定なら鍵の有無で自動判定、無ければ mock） |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | Gemini 用（既定モデル `gemini-2.5-flash`） |
| `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` | Claude 用（既定 `claude-3-5-sonnet-latest`） |

`mock` はキー不要のダミー応答なので、セットアップ直後から動作確認できます。実運用では Gemini か Anthropic を設定してください。プロバイダの追加は `src/lib/ai/analyzePhoto.ts` に関数を足すだけです。

### 精度・運用のヒント
- 出力は必ず入居者が確認する前提のUIにしています（AIの下書きを最終確定にしない）。
- `temperature` は低め（0.2）で、写真から視認できるものだけを対象にするようプロンプトで制約しています。
- **画像圧縮**: 写真は送信前にクライアントで長辺 1600px・JPEG 品質 0.72 に圧縮し、AI解析とアップロードを高速化しています（`src/lib/imageCompress.ts`。上限や品質はここで調整可能。縮小不要な小さい画像や圧縮で軽くならない画像は元のまま扱います）。

## セットアップ

> 本番/検証環境（Supabase + Vercel）へのデプロイと通し確認の手順は **[DEPLOY.md](./DEPLOY.md)** にまとめています。以下はローカル開発向けです。

### 1. 依存関係
```bash
npm install
```

### 2. Supabase プロジェクトを用意
[supabase.com](https://supabase.com) でプロジェクトを作成し、`.env.example` を `.env.local` にコピーして値を設定します。

```bash
cp .env.example .env.local
```

| 変数 | 取得場所 |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Project Settings → API → anon public |
| `SUPABASE_SERVICE_ROLE_KEY` | Project Settings → API → service_role（**サーバー専用・非公開**） |
| `INSPECT_REQUIRE_TOKEN` | 入居者リンクのトークン必須化（本番 `true`／ローカル確認は `false`） |

### 3. スキーマとサンプルデータを投入
Supabase の SQL Editor で、次の順に実行します。

1. `supabase/migrations/0001_init.sql` … テーブル・RLS・Storageバケット
2. `supabase/migrations/0002_ai_assist.sql` … AI下書きフラグ（`ai_assisted`）
3. `supabase/migrations/0003_ai_draft.sql` … AIの元の下書き（`ai_draft`／比較用）
4. `supabase/migrations/0004_auth_storage.sql` … 認証ユーザーの写真閲覧ポリシー
5. `supabase/migrations/0005_multitenant.sql` … 組織・所属とテナント別RLS
6. `supabase/migrations/0006_inspection_links.sql` … 入居者リンク（トークン）
7. `supabase/migrations/0007_unit_layout.sql` … ユニット別の部屋設定（`layout_config`）
8. `supabase/migrations/0008_storage_tighten.sql` … 写真閲覧を所属組織メンバーに限定
9. `supabase/migrations/0009_org_notify.sql` … 組織ごとの通知先設定
10. `supabase/migrations/0010_member_search.sql` … メンバー検索/ページング関数
11. `supabase/migrations/0011_link_single_use.sql` … 入居者リンクの単回利用（`max_uses`）
12. `supabase/migrations/0012_inspection_status.sql` … 提出ステータス（`status_updated_at`）
13. `supabase/migrations/0013_inspection_events.sql` … 対応履歴（`inspection_events`）
14. `supabase/migrations/0014_inspection_assignee.sql` … 担当者アサイン（`assignee_id`）
15. `supabase/seed.sql` … サンプル物件・組織・部屋（105号室＝既定レイアウト／201号室＝カスタム1R）

> supabase CLI を使う場合は `supabase db push` と `supabase db seed` でも可。

### 4. 起動
```bash
npm run dev
```
`http://localhost:3000` を開き、物件を選ぶと入居者フローが始まります。

## データモデル
```
properties ──< units ──< inspections ──< inspection_areas   （確認した部屋。報告0件でも記録）
                                    └──< inspection_items ──< item_photos
```
- `inspections` … 1回の提出（氏名・電話・確認日・物件）
- `inspection_items` … 個別の報告（部屋 `area_key` / 箇所 `point` / 状態 `symptoms[]` / メモ）
- `item_photos` … Storage 上の画像パス

写真は Storage の `inspection-photos` バケット（非公開）に保存されます。表示は署名付きURLで行う想定です。

## 物件・部屋・レイアウトの管理（画面から）
管理者は `/admin/organizations`・`/admin/properties` から、SQLを触らずに組織・物件・部屋・レイアウトを編集できます。

- **物件**: 追加・名称/貸主の編集・削除（部屋が残る物件は削除不可）。
- **部屋**: 物件配下で号室・タイプを追加/編集/削除（提出済みの記録がある部屋は削除不可）。
- **レイアウト**: 各部屋の `layout_config` をJSONで編集。間取り図プレビュー付き、「既定を読み込む」「カスタムを解除して既定に戻す」も可能。保存時はサーバーで `validateLayout()` により検証します。
- **権限**: 構造の変更は組織の**管理者(admin)**のみ。認証はセッション、実行は service role（API `/api/org/properties`・`/api/org/units`）。

## 認証（管理会社ログイン）
`/admin` 配下は Supabase Auth（メール/パスワード）で保護されています。

- **アクセス制御**: `src/middleware.ts`（`matcher: /admin/:path*`）が全 `/admin` リクエストでセッションを確認し、未ログインなら `/admin/login` へリダイレクト。各ページでも `getUser()` で二重に確認します。入居者フロー（`/inspect`）には影響しません。
- **閲覧**: 管理画面は `service_role` ではなく**ログインユーザーのセッション（anonキー + Cookie）**で読み取り、RLS（`authenticated` のみ select 可）で保護します。
- **写真**: 非公開バケットの画像は署名付きURL（有効期限10分）で表示します。storageポリシーは**その提出を閲覧できる組織メンバーのみ**に限定（`0008_storage_tighten.sql`。パス先頭の inspection_id を `can_read_inspection()` で判定）。

### 管理ユーザーの作成と組織への追加
1. Supabase ダッシュボード → Authentication → Users → *Add user* でメール/パスワードを発行（ダッシュボード作成のユーザーは確認済み）。
2. `supabase/seed_membership.sql` の `email` を作成したアドレスに変更して SQL Editor で実行（サンプル組織「株式会社TAC」に所属させる）。
3. `/admin/login` からログイン。所属組織の物件の提出だけが表示されます。

## 部屋・チェック項目の設定（ユニット別）
部屋の構成（間取り図・箇所・状態タグ）は `units.layout_config`(jsonb) にユニットごとに持たせます。未設定のユニットはアプリ側の `DEFAULT_LAYOUT`（`src/lib/areas.ts`）にフォールバックします。

- 形式: `{ "areas": [{ "id", "name", "sub", "geo": [x,y,w,h], "points": [...] }], "symptoms": [...] }`
  - `geo` は間取り図SVG（viewBox 300×412）上の矩形。`points` はその部屋の箇所候補、`symptoms` は状態タグ。
- 検証: `resolveLayout()` が jsonb を安全に検証し、壊れていればデフォルトへフォールバックします。
- 反映先: 入居者フロー（間取り図・箇所・状態タグ）と、管理の提出詳細（部屋名・並び順）の両方がこの設定で動きます。提出時の `area_key` は当時の設定のIDを保存します。
- AIアシストの状態タグ候補も、このユニットの `symptoms` を使います。
- サンプル: `105号室` は `layout_config` 未設定（＝既定レイアウト）、`201号室` はカスタムの 1R レイアウト。切り替えると間取り・項目が変わります。
- 編集は画面から可能: `/admin/units/[id]` の「レイアウト編集」で、間取り図上の部屋を**ドラッグで移動・右下でリサイズ・矢印キーで微調整**し、名前・箇所・状態タグを編集して保存できます（JSONは読み取り用に併記）。管理者のみ。
  - 強化点: **グリッドスナップ**（10px単位、切替可）、**重なり検知**（回転を考慮した分離軸判定で、重なった部屋を橙で警告表示）、部屋の**複製**、**回転**（15°単位、中心まわり）、矢印キー移動（Shiftで10px単位）。
  - 回転は各部屋の任意 `rot`（度）として `layout_config` に保存。入居者の間取り図（`FloorPlan`）と編集キャンバスの両方に反映され、回転中のリサイズはその部屋のローカル軸で行われます。

## 入居者リンク（トークン化）
入居者フロー `/inspect/[unitId]` は、管理会社が発行した**トークン付きリンク**からのみ開けます。トークンの無い/失効/期限切れのURLは、ページも送信も拒否されます。

- **発行**: `/admin/links` で部屋ごとに発行（有効期限は無期限/7/14/30日、「1回のみ有効」も選択可）。生成URL `…/inspect/<unitId>?token=<...>` をコピー、または表示される**QRコード**を読み取ってもらって共有します。
- **単回利用**: 「1回のみ有効」で発行すると `max_uses=1` となり、1回提出されると自動的に無効になります（`use_count >= max_uses` で判定）。一覧に「使用済み（無効）」と表示されます。
- **QRコード**: 各リンクの「QR」ボタンでQRを表示（`qrcode.react` によりクライアント側でSVG生成、外部送信なし）。
- **検証**: 入居者ページの表示時と送信API `POST /api/inspections` の両方でサーバー(service role)がトークンを検証します（`src/lib/links.ts`）。
- **失効・記録**: いつでも失効可能。提出回数（`use_count`）と最終利用（`last_used_at`）を記録し、提出は `inspections.link_id` に紐づきます。
- **トークンは推測不可能なランダム値**（`crypto.randomBytes`）でDB(`inspection_links`)に保存。RLSは有効化しつつ匿名/認証ユーザー向けポリシーを持たせず、アクセスはすべてサーバー経由に限定しています。
- **開発モード**: `.env.local` の `INSPECT_REQUIRE_TOKEN=false` で検証を無効化でき、トップページに直リンクが出ます（ローカル確認用。本番は `true`）。

## 出力（PDF / CSV）
- **PDF（ダウンロード）**: 詳細ページの「PDF」から `GET /api/admin/export/inspection/[id]/pdf` を呼ぶと、**サーバー生成のPDFを直接ダウンロード**できます。日本語フォント（Sawarabi Gothic）を同梱し、`pdf-lib` + `@pdf-lib/fontkit` でサブセット化して埋め込むため、日本語・写真つきのPDFがそのまま保存できます。写真は署名付きURLから取得して埋め込み（最大80枚）、A4で自動ページ送り。
  - フォントは `src/server/fonts/SawarabiGothic-Regular.ttf`（SIL OFL）。サーバー関数へ含めるため `next.config.mjs` の `outputFileTracingIncludes` で当該ルートにバンドルしています。
- **PDF（印刷ビュー）**: `/admin/[id]/print` は印刷最適化ビューで、ブラウザの印刷（Cmd/Ctrl+P → 「PDFで保存」）でも保管用PDFにできます（サーバー生成の代替）。
- **CSV（明細）**: 提出詳細の「CSV」で、その提出の項目（物件/号室/氏名/確認日/部屋/箇所/状態/コメント/AI下書き/写真枚数）を書き出します。異常なしの部屋も1行含めます。
- **CSV（一覧）**: 提出一覧の「CSVで書き出し」で、閲覧できる提出のサマリ（日時/物件/号室/氏名/報告件数/AI件数）を書き出します。
- いずれもUTF-8 BOM付きでExcelでも文字化けしません。出力はログインユーザーのセッション＋RLSに従うため、所属組織の提出だけが対象です（API `/api/admin/export/...`）。

## 提出時の通知
入居者が提出すると、その部屋の組織に設定された通知先へ知らせます（提出処理は通知の成否に影響されません）。

- **設定**: `/admin/organizations` の各組織「通知設定」で、Slack互換Webhook URL と 通知先メールを保存できます（管理者のみ）。「テスト送信」で疎通確認も可能。
- **Slack**: Incoming Webhook（`{"text":...}` をPOST）に対応。キー不要で、Slack以外でも同形式を受ける先なら利用可。
- **メール**: `RESEND_API_KEY` と `NOTIFY_EMAIL_FROM` を設定すると [Resend](https://resend.com) 経由で送信します（未設定ならメールはスキップ）。
- **リンク**: 通知本文の詳細URLは `NEXT_PUBLIC_APP_URL`（未設定時はリクエストのホスト）から生成します。
- 実装: `src/lib/notify.ts`、送信は提出API `POST /api/inspections` の末尾（非同期・失敗は握りつぶし）。

## 提出のステータス管理
提出には対応ステータス（`inspections.status`）があり、`submitted`(未対応) → `in_progress`(対応中) → `done`(完了) のワークフローで扱います。

- **一覧**: `/admin` の上部タブで未対応/対応中/完了に絞り込み。各行に色付きバッジを表示。
- **詳細**: `/admin/[id]` の「対応ステータス」でワンタップ変更。変更時に `status_updated_at` を記録します。
- **権限**: 変更はその提出が属する**組織のメンバー**なら可（`/api/org/inspections` がサーバーで所属を確認し `service_role` で実行）。定義は `src/lib/status.ts` に集約。
- **一覧の絞り込み**: `/admin` で入居者名の検索、提出日の期間（from/to）、ステータス、**自分の担当**（`assignee_id` = 自分）で絞り込めます。CSV書き出しは現在の絞り込み条件をそのまま反映します（`src/lib/admin/inspectionFilter.ts` に集約）。
- **担当者アサイン**: 詳細ページで対応担当（組織メンバー）を割り当て・変更できます（`inspections.assignee_id`）。担当者は所属組織のメンバーであることをサーバーで検証し、変更は履歴にも記録します。割り当て時は**担当者本人へ通知**します（組織のSlack互換Webhookへ投稿＋Resend設定時は本人へメール）。
- **対応履歴**: 詳細ページに「対応履歴」を表示。ステータス変更・担当者変更は自動で記録され、スタッフは**対応メモ**を追記できます（`inspection_events`。閲覧は組織メンバー、追加はサーバー経由）。担当者メール・日時のスナップショットを残します。

## ダッシュボード
`/admin/dashboard` で、所属組織の提出をまとめて把握できます（RLSで自組織のみ集計）。

- ステータス別の件数（未対応/対応中/完了）と合計、分布バー、報告件数・AI下書き件数。
- **物件別**の件数とステータス内訳、**最近の提出**一覧（詳細へのリンク付き）。

## マルチテナント（組織単位の分離）
- `organizations`（管理会社）／`organization_members`（authユーザー↔組織）／`properties.organization_id` で、ユーザーの所属組織を管理します。
- 提出データ（inspections / items / areas / photos）の閲覧RLSは、**その物件の組織に所属するユーザーだけ**が select 可（判定は `security definer` 関数 `can_read_inspection` / `can_read_item`）。「A社の担当者はA社の物件だけ」を実現します。
- どの組織にも未所属のアカウントでログインすると、一覧は空になり、所属登録を促すメッセージが出ます。

### メンバー管理（画面から）
`/admin/members` で、所属組織のメンバーを画面から管理できます。組織が複数ある場合はタブで切り替えます。
- **検索・ページング**: メールで絞り込み、20件ずつページング。一覧・検索は `org_members_page()`（security definer, service role専用）で `auth.users` と結合して解決します（`listUsers` 全件突合を廃止）。
- **追加 / 招待**: メールを入力して追加。既存ユーザーは即時追加、未登録は `generateLink(invite)` でユーザー作成＋**招待リンク**を発行します。SMTPを設定していれば招待メールも送信され、未設定でも発行された招待リンクを画面でコピーして本人に共有できます。
- **ロール変更 / 削除**: メンバー ↔ 管理者、組織から外す。**最後の管理者**の降格・削除はできません（ロックアウト防止）。
- 権限: 変更は**その組織の管理者(admin)のみ**。`/api/org/members` がサーバー側でadminを毎回検証し `service_role` で実行します。

#### 招待メール（SMTP）の設定
Supabaseの招待メールを実際に送るには、ダッシュボードの Authentication → **SMTP Settings** で送信元SMTPを設定します（未設定でも上記の招待リンク共有で運用可能）。メールのリダイレクト先は Authentication → URL Configuration の Site URL / Redirect URLs に本番URLを登録してください。

## セキュリティの考え方
- **物件・部屋**は匿名で閲覧可（入居者ページの表示に必要）。
- **提出データの書き込み**はサーバーの API ルート経由で `service_role` を使い RLS をバイパス（`SUPABASE_SERVICE_ROLE_KEY` はクライアントに出しません）。入居者はログイン不要で送信できます。
- **提出データ・写真の閲覧**はログイン必須＋RLSで保護。

### 本番前にやること（TODO）
1. 入居者フローを、物件・部屋に紐づく**署名付きリンク（トークン）**からのみ開けるようにする（無関係な提出を防ぐ）。
2. 部屋・チェック項目の構成（`src/lib/areas.ts`）を、ユニットごとにDBで持たせて可変にする。
3. 提出詳細のPDF/CSV出力（管理会社の保管用）。
4. Storage の署名付きURLを、パス先頭のinspection_id経由で組織チェックする厳格化。
5. メンバー一覧のメール解決をページング/検索に（現状は listUsers 全件突合）。

## 主なファイル
```
src/
  app/
    page.tsx                     トップ（物件一覧）
    inspect/[unitId]/page.tsx    入居者フロー（サーバーでunit取得）
    admin/page.tsx               提出一覧（デモ）
    api/inspections/route.ts     送信の受け口
  components/inspection/
    InspectionFlow.tsx           フロー本体（クライアント）
    FloorPlan.tsx                間取り図
    AreaSheet.tsx                部屋の報告入力
    ui.tsx                       共通UI部品
  lib/
    areas.ts / types.ts / tokens.ts
    supabase/{client,server,admin}.ts
supabase/
  migrations/0001_init.sql
  seed.sql
```

## テスト / CI
純粋関数のユニットテストを Vitest で用意しています（`test/`）。

```bash
npm test          # vitest run（1回実行）
npm run test:watch
npm run typecheck  # tsc --noEmit
```

対象: レイアウト検証・解決（`validateLayout`/`resolveLayout`）、CSV生成、ステータス、一覧フィルタ（`inspectionFilter`）、幾何（回転・SAT重なり判定・座標変換 `geometry`）、通知メッセージ、トークン必須フラグ。

GitHub Actions（`.github/workflows/ci.yml`）で、push / PR ごとに **型チェック → Lint → テスト → ビルド** を自動実行します。ビルドは環境変数なしでも通ります（各ページは未設定時に安全側で表示）。
