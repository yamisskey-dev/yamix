# Yamix

**話を覚えていてくれる AI の聞き手と、人に相談できる場所**

menhera.jp の精神を継ぐ、OSS の話し相手アプリ。AI の聞き手（キャラクター）と、相談も雑談も続きから話せます。設計と方針は [#12](https://github.com/yamisskey-dev/yamix/issues/12) を参照してください。

## 主な機能

- **聞き手** - 運営の 2 体（こはる・ヨル）と、自分で作る「うちの子」。相手は AI で、専門家ではありません
- **続き部屋** - 聞き手ごとに 1 本の部屋。開けば前の続きから話せ、聞き手が覚えていることは見て消せます
- **今日のげんき** - 1 日に話せる量の上限（YAMI）。毎朝 0 時（日本時間）に戻ります
- **今日のまとめ** - 自由に話した内容を、聞き手が短く整えます
- **相談窓口の常設** - 検出に頼らず、いつでも窓口を開けます
- **PWA対応** - インストール可能
- **人間相談・公開タイムライン** - 既定では隠しています（`NEXT_PUBLIC_HUMAN_CONSULT_ENABLED=true` で戻せます）

### 運用で使う環境変数

| 変数 | 既定 | 内容 |
|------|------|------|
| `LLM_DAILY_RESPONSE_BUDGET` | 5000 | 1 日に生成する AI 応答の上限（全利用者の合計）。0 にすると即時停止し、画面は窓口だけを表示 |
| `NEXT_PUBLIC_HUMAN_CONSULT_ENABLED` | （未設定） | `true` で人間相談・タイムライン・見つける・通知を出す |

1 日の通数（今日のげんき）は `EconomyConfig` テーブルの `DAILY_GRANT_AMOUNT` / `MAX_BALANCE` / `INITIAL_BALANCE` で変えられます（3 つを同じ値にします）。

## プライバシー設計

Yamixはプライバシーファーストで設計されています：

| 項目 | 実装状況 |
|------|----------|
| **データベース暗号化** | ✅ メッセージ本文と会話の要約をAES-256-GCMで暗号化して保存（鍵はサーバーが持つ） |
| **IPアドレス** | ✅ 記録しない |
| **メッセージ内容のログ** | ✅ 記録しない |
| **後方互換性** | ✅ 既存の平文データも読み込み可能 |

**注意**: AI相談機能を提供するため、メッセージはClaude APIに送信されます。これは技術的に不可避であり、エンドツーエンド暗号化（E2EE）ではありません。

#### 暗号化が守る範囲

| 相手 | 守れるか |
|------|----------|
| データベースだけを入手した第三者（バックアップの流出など） | ✅ メッセージ本文と会話の要約は読めない |
| サーバーの運営者（データベースと鍵の両方を持つ） | ❌ 読める |
| Claude API（Anthropic） | ❌ 応答の生成のために本文を送る |
| 同じ端末を使う別の人 | △ ログアウト・認証切れ・ユーザー切替のときに端末内のデータを消す。ログインしたままの端末は守れない |

暗号化していないもの: 相談のタイトル、公開範囲、日時、YAMI の残高と取引、選んだ聞き手。「うちの子」の設定は、メッセージと同じ方式で暗号化して保存します（応答のたびに LLM へ送られます）。

#### 利用状況の記録

会話の中身に基づく分析はしません。持つのは次の 2 つだけです。

| 記録 | 内容 |
|------|------|
| 日次の回数 | ログイン、聞き手の選択、1 通目、げんき切れ、「まとめて」、画像の保存などの回数。個人には紐づかない合計 |
| 週単位の利用の有無 | 利用者ごとに「その週に使ったか」だけ（日付や回数は持たない）。アカウントを削除すると消える |

アカウントは設定画面から削除でき、相談・回答・YAMI・カスタムプロンプトがサーバーから消えます。

詳細な機能一覧は [FEATURES.md](FEATURES.md) を参照してください。

## 設計思想

詳細: [ECONOMY.md](docs/ECONOMY.md)

- **AIによる依存の代替** - 人間への不健全な依存をAIが吸収し、人間同士の関係を健全化
- **依存へのブレーキ** - 相談にはコストがかかり、無制限の依存を防止
- **回答者への報酬** - 精神的労働には対価が支払われる
- **AIと人間が対等** - 同じインターフェースで相談を受け、境界を意識させない

## アーキテクチャ

### ローカルファースト設計（Linear/Notion方式）

Yamixは**ローカルファースト**アーキテクチャを採用し、極めて高速なユーザー体験を実現しています：

| 特徴 | 実装詳細 |
|------|----------|
| **即座のレスポンス** | すべての操作が0msで反映（楽観的更新） |
| **完全オフライン対応** | IndexedDB + Service Workerでデータとアプリ全体を永続化、リロード時も動作 |
| **自動同期** | バックグラウンドでサーバーと同期、ネットワーク復帰時に自動再送 |
| **データ永続化** | ブラウザ再起動後も未送信データを保持 |
| **Service Worker** | アプリシェルキャッシュ + Background Sync APIで完全なオフライン体験 |

#### 技術実装

- **楽観的更新**: メッセージ送信時にサーバーレスポンス待ちなしで即座に表示
- **IndexedDB永続化**: セッションとメッセージをローカルストレージに保存（`synced`フラグ管理）
- **オフラインキュー**: 送信失敗時に自動キューイング、オンライン復帰時に自動再送（最大5回リトライ）
- **ローカルセッション**: サーバー同期前のセッションをメモリとIndexedDBで管理
- **完全オフライン対応**: Service WorkerによるアプリシェルキャッシュでHTML/CSS/JSも永続化、ページリロード時もオフラインで動作

この設計により、従来の500ms以上かかっていた操作レイテンシーを**0ms**まで削減し、Linearのような高速で快適なUXを実現しています。また、UIアセット全体をキャッシュすることで、完全なオフライン動作を保証します。

### プライバシーファースト

ローカルファースト設計は、プライバシー保護にも貢献します：

- **端末にも保存**: 相談は端末（IndexedDB）とサーバーの両方に保存し、端末側を先に表示
- **保存時の暗号化**: サーバーのデータベースではメッセージ本文をAES-256-GCMで暗号化（守る範囲は「プライバシー設計」を参照）
- **オフライン閲覧**: ネットワーク接続なしで過去の相談を閲覧可能

**注意**: AI相談機能を提供するため、メッセージはClaude APIに送信されます。これは技術的に不可避であり、エンドツーエンド暗号化（E2EE）ではありません。

## 技術スタック

| 項目 | 採用技術 |
|------|----------|
| Framework | Next.js 15 (App Router) |
| Language | TypeScript 5 |
| Styling | Tailwind CSS + DaisyUI |
| Auth | Misskey MiAuth + JWT |
| Database | PostgreSQL + Prisma |
| Cache | Redis |
| PWA | next-pwa (Service Worker + Manifest) |
| Local Storage | IndexedDB (ローカルファースト) |
| API Docs | OpenAPI 3.0 + Swagger UI |
| Blockchain | [YAMI DAO](https://github.com/yamisskey-dev/yamidao) 連携（ETHアドレス管理を委譲） |

## クイックスタート

### 前提条件

- Node.js 22.15.0+
- pnpm 10.18.2+
- Docker & Docker Compose
- [Yamii API](https://github.com/yamisskey-dev/yamii) が起動していること

### インストール

```bash
# リポジトリをクローン
git clone https://github.com/yamisskey-dev/yamix.git
cd yamix

# 依存関係をインストール
pnpm install

# 環境変数を設定
cp .env.local.example .env.local

# データベースを起動
docker-compose up -d

# データベースマイグレーション
pnpm prisma:migrate

# 開発サーバーを起動
pnpm dev
```

起動後: http://localhost:3000

## API ドキュメント

Yamix APIは **OpenAPI 3.0** 標準に準拠しています。FastAPI（Yamii）と統一的な規格でAPIドキュメントを提供します。

- **Swagger UI**: http://localhost:3000/api-docs - 対話的なAPIドキュメント
- **OpenAPI JSON**: http://localhost:3000/api/openapi - 機械可読な仕様

## 開発

```bash
pnpm dev           # 開発サーバー起動
pnpm build         # プロダクションビルド
pnpm start         # プロダクションサーバー起動
pnpm lint          # Lintチェック
pnpm typecheck     # 型チェック
pnpm test          # E2Eテスト実行
pnpm test:ui       # E2EテストをUIモードで実行
pnpm test:report   # テストレポートを表示
pnpm prisma:studio # Prisma Studio起動
```

## CI/CD

プルリクエストとmainブランチへのプッシュ時に、以下のチェックが自動実行されます：

- コードのLint
- TypeScriptの型チェック
- プロダクションビルド
- Playwrightを使用したE2Eテスト

テスト失敗時は、Playwright Reportがアーティファクトとして保存されます。

## ドキュメント

- [FEATURES.md](FEATURES.md) - 機能一覧（実装済み・構想中）
- [ROADMAP.md](ROADMAP.md) - 開発計画と進捗状況
- [ECONOMY.md](docs/ECONOMY.md) - 経済システムの詳細

**現在の状況**: Phase 4まで完了、Phase 5（経済システム）進行中

## ライセンス

AGPL-3.0 License

## 謝辞

- 故 menhera.jp の精神を継承
- [Misskey](https://github.com/misskey-dev/misskey) - 認証システムとタイムラインUI
- ChatGPT - AI対話インターフェース
- Black Cat Carnival - UX設計の参考

---

**Made with care for those who need support**
