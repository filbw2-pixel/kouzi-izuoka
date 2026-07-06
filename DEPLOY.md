# デプロイ手順（検証環境の立ち上げ）

このアプリ（groa-inspection）を Supabase + Vercel で動かし、実機で通しの動作確認をするための手順です。所要時間は 30〜45 分ほど。ローカルだけで試したい場合は末尾の「ローカルで動かす」を参照してください。

---

## 0. 前提

- Node.js 18.18 以上（Vercel は自動。ローカル実行時のみ必要）
- Supabase アカウント（無料枠で可）
- GitHub アカウント + Vercel アカウント（Vercel 以外でも可。末尾「Vercel 以外」参照）

このリポジトリの構成で必要なものはすべて同梱済みです（マイグレーション `0001`〜`0014`、`seed.sql`、日本語PDFフォント `src/server/fonts/`）。

---

## 1. Supabase プロジェクトを作成

1. Supabase で新規プロジェクトを作成（リージョンは Tokyo 推奨）。
2. **Project Settings → API** で以下を控える（あとで環境変数に使う）:
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon` `public` key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` key → `SUPABASE_SERVICE_ROLE_KEY`（**サーバー専用。絶対に公開しない**）

---

## 2. スキーマ投入（マイグレーション → シード）

**SQL Editor** で、`supabase/migrations/` を番号順に **1ファイルずつ全文貼り付けて実行**します。順序が重要です。

```
0001_init.sql               # テーブル/RLS + Storageバケット(inspection-photos)作成
0002_ai_assist.sql
0003_ai_draft.sql
0004_auth_storage.sql
0005_multitenant.sql        # 組織・所属・テナント別RLS
0006_inspection_links.sql
0007_unit_layout.sql
0008_storage_tighten.sql    # 写真の閲覧を組織メンバーに限定（0004を置換）
0009_org_notify.sql
0010_member_search.sql
0011_link_single_use.sql
0012_inspection_status.sql
0013_inspection_events.sql
0014_inspection_assignee.sql
```

続いて **`supabase/seed.sql`** を実行（サンプルの組織「株式会社TAC」・物件・部屋 105/201 が入ります）。

> Supabase CLI を使う場合は `supabase link` 後に `supabase db push` でも可。上記は GUI での最短手順です。

### バケットの確認
`0001` 実行後、**Storage** に `inspection-photos`（非公開）が作られます。作られていなければ 0001 が最後まで通っていません。

---

## 3. 管理ユーザーを作成して組織に所属させる

1. **Authentication → Users → Add user** で自分のメール＋パスワードのユーザーを作成（"Auto Confirm" を有効に）。
2. `supabase/seed_membership.sql` を開き、`admin@example.com` を**作成したメールに書き換えて** SQL Editor で実行。
   - これで自分が「株式会社TAC」の管理者（admin）になります。所属していないと `/admin` に何も出ません。

---

## 4. Vercel にデプロイ

1. このリポジトリを GitHub に push（zip を展開 → `git init` → push、または既存リポジトリへ）。
2. Vercel で **Add New → Project → Import** でそのリポジトリを選択（フレームワークは Next.js を自動検出）。
3. **Environment Variables** に最低限、以下を設定:

   | 変数 | 必須 | 値 |
   |---|---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | ✅ | 手順1のProject URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ | 手順1のanonキー |
   | `SUPABASE_SERVICE_ROLE_KEY` | ✅ | 手順1のservice_roleキー |
   | `INSPECT_REQUIRE_TOKEN` | 推奨 | `true`（本番はトークン必須） |
   | `NEXT_PUBLIC_APP_URL` | 任意 | デプロイ後のURL（通知メッセージのリンク用） |
   | `AI_PROVIDER` | 任意 | `mock`（既定）/ `gemini` / `anthropic` |
   | `GEMINI_API_KEY` / `GEMINI_MODEL` | AI利用時 | Gemini を使う場合 |
   | `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` | AI利用時 | Claude を使う場合 |
   | `RESEND_API_KEY` / `NOTIFY_EMAIL_FROM` | 任意 | 通知メールを送る場合 |

   全項目は `.env.example` にあります。
4. **Deploy**。完了すると `https://<プロジェクト名>.vercel.app` が発行されます。**これが検証環境のURL**です。
5. （任意）`NEXT_PUBLIC_APP_URL` を発行URLに設定して再デプロイすると、通知メッセージ内リンクが正しくなります。

---

## 5. 通しの動作確認（実機チェックリスト）

発行URLで、次の順に確認します。

1. `/admin/login` で手順3のユーザーでログイン → `/admin` に一覧が出る。
2. `/admin/organizations` … 組織が見える（通知設定も任意で）。
3. `/admin/properties` → 物件 → 部屋 → **レイアウト編集**（ドラッグ/回転/スナップ）で保存。
4. `/admin/links` … 部屋の入居者リンクを発行（「1回のみ有効」やQRも確認）。
5. **スマホ**でそのリンク（またはQR）を開く → 間取りから部屋を選び、写真＋コメントで報告 → 送信。
   - AIを有効化していれば、写真から下書きが出る（`AI_PROVIDER=mock` ならダミー応答）。
6. `/admin` に提出が出る → 詳細で **ステータス変更・担当者アサイン・対応メモ**、**PDF ダウンロード**・**CSV**、印刷ビューを確認。
7. `/admin/dashboard` … 集計・物件別・最近の提出が反映される。

特にローカルで出ない項目（ここで初めて検証できる）:
- RLS（他組織の提出が見えない）／Storage 署名付きURL（組織メンバーのみ写真閲覧）
- 認証リダイレクト（未ログインで `/admin` → ログインへ）
- iPhone の HEIC 写真 → クライアント圧縮 → アップロード → PDF 埋め込み

---

## 6. 任意設定

### AIアシスト（実プロバイダ）
`AI_PROVIDER=gemini` + `GEMINI_API_KEY` を設定すると、写真からキズ検知・コメント下書きが実際に動きます（`gemini-2.5-flash` 既定）。未設定時は `mock` で安全に動作。

### 招待メール（SMTP）
メンバー招待メールを送るには **Authentication → SMTP Settings** に送信元SMTPを設定。未設定でも招待は可能で、`/admin/members` で発行される**招待リンクをコピー**して本人に共有できます。**Authentication → URL Configuration** の Site URL / Redirect URLs にデプロイURLを登録してください。

### 提出通知
`/admin/organizations` の各組織「通知設定」で Slack互換Webhook / 通知先メールを設定（メール送信は `RESEND_API_KEY` + `NOTIFY_EMAIL_FROM` が必要）。「テスト送信」で疎通確認できます。

---

## 7. ローカルで動かす（デプロイ前の試運転）

```bash
npm install
cp .env.example .env.local   # 手順1の値を記入
npm run dev                  # http://localhost:3000
```

- Supabase は手順2〜3を済ませておく（ローカルでも同じSupabaseにつなげばOK）。
- 手軽に入居者フローだけ試すなら `.env.local` で `INSPECT_REQUIRE_TOKEN=false` にすると、トップページに直リンクが出てトークン無しで `/inspect/[unitId]` を開けます（**本番では true に戻す**）。

---

## 8. Vercel 以外（Docker / セルフホスト）

Next.js 15 の標準構成なので、`npm run build` → `npm start`（Node 実行）で任意のホストに置けます。PDF生成のフォントは `next.config.mjs` の `outputFileTracingIncludes` で関数バンドルに含めています。コンテナ化する場合は `.next` とともに `src/server/fonts/` を確実に含めてください。環境変数は手順4と同じです。必要なら Dockerfile を用意しますのでお知らせください。

---

## つまずきやすい点

- **`/admin` が空 / 「どの組織にも所属していません」** → 手順3の `seed_membership.sql`（メール書き換え）を実行したか確認。
- **写真が表示されない / 提出できない** → `SUPABASE_SERVICE_ROLE_KEY` 未設定、または `0008` 未適用。マイグレーションを最後まで流したか確認。
- **入居者リンクが「無効」** → `INSPECT_REQUIRE_TOKEN=true` の場合はトークン必須。`/admin/links` から発行したURL/QRを使う。単回利用は1回提出で無効化。
- **PDFで日本語が出ない/500** → フォント `src/server/fonts/SawarabiGothic-Regular.ttf` が含まれているか、`next.config.mjs` の tracing 設定があるか確認（このリポジトリでは設定済み）。
- **メール招待が届かない** → SMTP未設定が原因。招待リンクのコピー共有で代替可。
