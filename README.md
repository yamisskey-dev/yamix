<p align="center">
  <img src="public/yamix-logo.svg" alt="Yamix" width="96" height="96">
</p>

# Yamix

**病んでても、だるくても、話しかけていい場所。AI にも、人にも相談できます。**

menhera.jp の精神を継ぐ、OSS の人生相談プラットフォーム。Misskey のアカウントでログインし、AI と人間の両方に相談できます。AI 相談では、話す相手（プロンプト）を選び、自分で作り、ほかの人と分け合えます。

設計と方針は [#12](https://github.com/yamisskey-dev/yamix/issues/12) にあります。

## 主な機能

### 相談

- **AI・人間相談** - 非公開（AI だけ）、公開、指名の 3 種類。AI と人間の両方から回答を受け取れます
- **匿名オプション** - 匿名での相談・回答
- **公開タイムライン・見つける** - Misskey 風の相談の共有
- **通知・ブックマーク・ブロック**

### AI 相談のプロンプト

- **プロンプト** - AI の話し方や人柄を決める設定。相談を始めるときに選びます。相手は AI で、専門家ではありません
  - 運営のプロンプト: 藍、唯
  - 自分で作るプロンプト: 1 人 10 個まで。名前、自由記述のプロンプト、アイコン（画像をアップロード）
- **みんなのプロンプト** - 自分で作ったプロンプトを共有し、ほかの人のプロンプトを取り込めます。取り込むのは写しです。URL と性的な内容を含むものは共有できません
- **今日のげんき** - 1 日に AI と話せる量の上限（YAMI）。毎朝 0 時（日本時間）に戻ります
- **今日のまとめ** - 話した内容を、AI が短く整えます
- **AI が覚えていること** - AI が持っている会話の要約を見て、消せます
- **画像にする** - プロンプトの紹介カードや AI の返事を、端末の中で画像にします

### 安全

- **相談窓口の常設** - 検出に頼らず、いつでも窓口を開けます
- **危機の検出** - つらさが強いと判定したときは、プロンプトの設定に関係なく落ち着いた応答に切り替え、窓口を表示します
- **性的な内容は扱いません** - AI の応答の出力側でも検出して差し替えます

### そのほか

- **ログインしなくても最初の画面が見える** - 送信するときにログインを求めます
- **PWA 対応** - インストールできます

詳細な機能一覧は [FEATURES.md](FEATURES.md) を参照してください。

## プライバシー設計

| 項目 | 実装状況 |
|------|----------|
| **データベース暗号化** | ✅ メッセージ本文、会話の要約、自分で作ったプロンプトを AES-256-GCM で暗号化して保存（鍵はサーバーが持つ） |
| **IP アドレス** | ✅ 記録しない |
| **メッセージ内容のログ** | ✅ 記録しない |
| **Misskey のアクセストークン** | ✅ 保存しない（求める権限は `read:account` だけ） |

**注意**: AI 相談機能を提供するため、メッセージは Claude API に送信されます。エンドツーエンド暗号化（E2EE）ではありません。

### 暗号化が守る範囲

| 相手 | 守れるか |
|------|----------|
| データベースだけを入手した第三者（バックアップの流出など） | ✅ メッセージ本文、会話の要約、自分で作ったプロンプトは読めない |
| サーバーの運営者（データベースと鍵の両方を持つ） | ❌ 読める |
| Claude API（Anthropic） | ❌ 応答の生成のために、本文・要約・選んだプロンプトを送る |
| 同じ端末を使う別の人 | △ ログアウト・認証切れ・ユーザー切替のときに端末内のデータを消す。ログインしたままの端末は守れない |

暗号化していないもの: 相談のタイトル、公開範囲、日時、YAMI の残高と取引、どのプロンプトを選んだか、**共有したプロンプト**（名前・紹介文・全文・アイコンが、ほかの利用者に見えます）。

### 利用状況の記録

会話の中身に基づく分析はしません。持つのは次の 2 つだけです。

| 記録 | 内容 |
|------|------|
| 日次の回数 | ログイン、プロンプトの選択、1 通目、げんき切れ、「まとめて」、画像の保存などの回数。個人には紐づかない合計 |
| 週単位の利用の有無 | 利用者ごとに「その週に使ったか」だけ（日付や回数は持たない）。アカウントを削除すると消える |

アカウントは設定画面から削除でき、相談・回答・YAMI・自分で作ったプロンプトがサーバーから消えます。

## 設計思想

- **AI による依存の代替** - 人間への不健全な依存を AI が吸収し、人間同士の関係を健全化する
- **依存へのブレーキ** - AI と話せる量に 1 日の上限（YAMI）を置く。製品をつまらなくすることをブレーキにしない
- **回答者への報酬** - 人の相談に答える精神的労働には、対価（YAMI）が支払われる
- **AI と人間が対等** - 同じインターフェースで相談を受ける

YAMI は換金できません（購入・換金の API は止めています）。経済システムの詳細は [ECONOMY.md](docs/ECONOMY.md) にありますが、換金と DAO 連携の記述は現在の方針（#12）より古いものです。

## アーキテクチャ

### ローカルファースト

- **楽観的更新** - 送信したメッセージは、サーバーの応答を待たずに表示します
- **端末にも保存** - 相談は端末（IndexedDB）とサーバーの両方に保存し、端末側を先に表示します
- **オフラインキュー** - 送信に失敗したメッセージは、オンラインに戻ったときに再送します
- **Service Worker** - アプリの画面をキャッシュします。API の応答は、許可した経路だけをキャッシュします

### Yamii（AI 相談 API）

AI の応答は [Yamii](https://github.com/yamisskey-dev/yamii)（FastAPI）が生成します。このリポジトリには submodule として入っています。Yamii は利用者ごとの状態を持たず、会話の履歴・要約・プロンプトは、リクエストのたびに Yamix から渡します。

## 技術スタック

| 項目 | 採用技術 |
|------|----------|
| Framework | Next.js 16 (App Router) + React 19 |
| Language | TypeScript 5 |
| Styling | Tailwind CSS 4 + daisyUI 5 |
| Auth | Misskey MiAuth + JWT |
| Database | PostgreSQL + Prisma 6 |
| Cache | Redis / Valkey |
| PWA | Serwist（Service Worker） |
| Local Storage | IndexedDB |
| Test | Vitest |
| API Docs | OpenAPI 3.0 + Swagger UI |
| AI | Yamii（FastAPI + Claude API） |

## クイックスタート（開発）

### 前提条件

- Node.js 22.15.0 以上
- pnpm 10.18.2 以上
- Docker と Docker Compose
- uv（Yamii を動かす場合）

### インストール

```bash
# submodule（yamii）ごとクローン
git clone --recursive https://github.com/yamisskey-dev/yamix.git
cd yamix

# 依存関係をインストール
pnpm install

# 環境変数を設定
cp .env.local.example .env.local

# PostgreSQL と Redis を起動
docker compose -f docker-compose.dev.yml up -d

# スキーマを反映
pnpm prisma db push

# 開発サーバーを起動
pnpm dev
```

起動後: http://localhost:3000

AI の応答には Yamii が必要です。`yamii/` で `uv run fastapi dev yamii/api/main.py` を実行します（設定は [yamii/README.md](yamii/README.md)）。

## デプロイ

`docker-compose.yml` で、Yamix・Yamii・PostgreSQL・Valkey をまとめて起動します。

```bash
git pull
git submodule update --init --recursive
docker compose up -d --build
```

- スキーマは、コンテナの起動時に `prisma db push` で反映されます。列や表が消える変更があると、起動せずに止まります（先に手で移行します）
- Yamii は submodule です。Yamii 側の変更を先に push・マージしてから、Yamix を更新します

### 運用で使う設定

| 設定 | 既定 | 内容 |
|------|------|------|
| `LLM_DAILY_RESPONSE_BUDGET`（環境変数） | 5000 | 1 日に生成する AI 応答の上限（全利用者の合計）。0 にすると即時停止し、画面は窓口だけを表示します。`docker-compose.yml` の `yamix` の `environment` に足して渡します |
| `DAILY_GRANT_AMOUNT` / `MAX_BALANCE` / `INITIAL_BALANCE`（`EconomyConfig` テーブル） | 50 | 1 日の通数（今日のげんき）。3 つを同じ値にします |

## API ドキュメント

- **Swagger UI**: http://localhost:3000/api-docs
- **OpenAPI JSON**: http://localhost:3000/api/openapi

## 開発

```bash
pnpm dev             # 開発サーバー起動
pnpm build           # プロダクションビルド
pnpm lint            # Lint チェック
pnpm typecheck       # 型チェック
pnpm test            # 単体テスト（Vitest）
pnpm prisma:studio   # Prisma Studio 起動

# Yamii のテスト
cd yamii && uv run --extra test pytest
```

## CI

プルリクエストと `main` への push で、次が自動実行されます。

- Lint と型チェック
- 単体テスト（Vitest）
- Yamii の単体テスト（pytest）
- プロダクションビルド

## ドキュメント

- [#12](https://github.com/yamisskey-dev/yamix/issues/12) - 現在の設計と方針、残っている作業、残余リスク
- [FEATURES.md](FEATURES.md) - 機能一覧
- [ROADMAP.md](ROADMAP.md) - 以前の開発計画（Phase 5 の換金と Phase 6 の DAO は止めています）
- [ECONOMY.md](docs/ECONOMY.md) - 経済システムの詳細

## ライセンス

AGPL-3.0 License

## 謝辞

- 故 menhera.jp の精神を継承
- [Misskey](https://github.com/misskey-dev/misskey) - 認証とタイムラインの UI
- [藍](https://github.com/syuilo/ai)、[唯](https://github.com/yamisskey-dev/yui) - 運営のプロンプトの元になったキャラクター
- ChatGPT - AI 対話のインターフェース
- Zeta、Awarefy、キモチプラス、Black Cat Carnival - 設計の参考

---

**Made with care for those who need support**
