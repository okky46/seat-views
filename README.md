# SeatView（仮） — ライブ会場 座席ビュー 3Dシミュレーター

座席番号だけで「その席からステージがどう見えるか」を3Dで確認できる**非公式**Webアプリです。
本リポジトリは要件定義書 v1.5 の **P1（コアエンジン）＋P2（機能実装）** の実装です。

- ダミー会場「サンプルアリーナ」（楕円フロア 78m×114m）1件で、エンジンの全機能を検証できます。
- 実在会場のデータ整備（P3）、AdSense/アフィリエイトの実タグ投入は本スコープ外です。

---

## 技術スタック / 設計方針

| 項目 | 採用 | 理由 |
|---|---|---|
| フレームワーク | **Astro（SSG）＋ Reactアイランド** | 会場ごとの静的ページ・SEO/OGP（FR-01, NFR-04）・AdSense審査向け静的コンテンツ（FR-11/12）をSSGネイティブで満たす。3Dビューアは1会場=1アイランド（`client:only`）に隔離し、トップページには3Dコードを載せない（NFR-01）。 |
| 3D | **Three.js + @react-three/fiber + drei** | 要件指定。座席・観客・ペンライトはインスタンシング描画。 |
| 言語 | **TypeScript** | 必須。 |
| データ | **静的JSON + zod** | ランタイムDB不要。CIでスキーマ検証。 |
| ホスティング | **Cloudflare Pages**（`output: 'static'`、SSR不可） | 無料枠・ランタイムコストゼロ（NFR-03）。 |

**最重要の設計判断（§4.1）**: 「会場＝データ、エンジン＝共通」のパラメトリック方式。
会場固有のジオメトリ・ブロック配置を一切ハードコードせず、`data/venues/*.json` から3Dジオメトリと座席座標を生成します。**新しいJSONを置けば新会場が生えます。**

---

## セットアップ・起動

前提: Node.js 20+。

```bash
npm install
npm run dev        # 開発サーバ（http://localhost:4321）
```

その他のコマンド:

```bash
npm test           # logic/ のユニットテスト（Vitest）
npm run validate:data  # 会場・双眼鏡JSONのzod検証 + 座席座標の健全性チェック
npm run typecheck  # astro check（型検査）
npm run build      # 静的ビルド（dist/ に出力）
npm run preview    # ビルド成果物のローカル確認
```

### 環境変数

`.env.example` をコピーして `.env` を作成してください。

| 変数 | 用途 |
|---|---|
| `PUBLIC_ADS_ENABLED` | `true` で広告スロットを実タグ差し込み用に切替（審査前は `false`）。 |
| `PUBLIC_CF_ANALYTICS_TOKEN` | Cloudflare Web Analytics のトークン（未設定なら解析タグ非出力）。 |

---

## Cloudflare Pages へのデプロイ

完全な静的サイトなので、Pages に GitHub 連携するだけで動きます。

1. Cloudflare ダッシュボード → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**。
2. 本リポジトリを選択。
3. ビルド設定:
   - **Framework preset**: `Astro`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
   - **Node version**: 環境変数 `NODE_VERSION=20`（必要に応じて）
4. 環境変数（任意）: `PUBLIC_ADS_ENABLED`, `PUBLIC_CF_ANALYTICS_TOKEN`。
5. デプロイ。以後、対象ブランチへの push で自動デプロイされます。

> SSRは使用していないため、Functions/Workers の設定は不要です。会場ページは
> `/venue/{id}/index.html` として事前生成されます。

---

## リポジトリ構成

```
src/
├─ engine/      venue JSON → 描画モデル（ジオメトリ/座席座標/照明）
├─ logic/       距離・視角・双眼鏡・座席座標・URL の純粋関数（テスト対象）
├─ config/      閾値(thresholds) と文言(copy)。i18n可能な定数として外出し
├─ components/  UI（3Dシーン、座席セレクタ、HUD、双眼鏡パネル、広告スロット）
│  └─ three/    r3fシーン部品
├─ data/schema/ zodスキーマ・型
├─ layouts/     Astroレイアウト
├─ lib/         データローダ・計測合成
└─ pages/       ルーティング/SSG（トップ・会場・静的ページ）
data/
├─ venues/*.json   会場データ（サンプルアリーナ）
└─ binoculars.json 双眼鏡（プレースホルダ）
docs/
├─ venue-authoring.md         新会場の追加手順
└─ requirements-traceability.md 要件ID対応表
tests/          logic/・engine/ のテスト
scripts/        validate-data.ts（CI用データ検証）
```

---

## 計算ロジック（§5）と精度

座席座標・距離・視角・双眼鏡倍率は `src/logic/` の**純粋関数**として実装し、`tests/` でユニットテスト（計24件）を用意しています。閾値・換算文言は `src/config/thresholds.ts` / `src/config/copy.ts` に外出ししています。

- 座席座標: `logic/seatCoords.ts`（直線/湾曲ブロック、`ltr`/`rtl`/`center-out`（中央振り分け）の3付番方式）。
- 視角: `θ = 2·atan(h/2d)`、見かけpx: `1080·tan(θ/2)/tan(FOV/2)`（`logic/apparentSize.ts`）。
- 双眼鏡: `下限=ceil(d/15)`, `上限=ceil(d/8)`、10倍超で防振推奨（`logic/binoculars.ts`）。

**本プロダクトの中核価値は座席位置の推測精度**であり、造形のリアリティより座標の正確さを常に優先しています（§4.3）。

---

## 要件対応・仕様解釈

- 実装した要件IDと未実装/簡略化の理由: [`docs/requirements-traceability.md`](docs/requirements-traceability.md)
- 新会場の追加手順（成果物）: [`docs/venue-authoring.md`](docs/venue-authoring.md)

---

## 権利・免責（§10）

- 本サービスは各会場・興行主とは無関係の**非公式**サービスです。
- 座席表・図面**画像はリポジトリに含めていません**。掲載するのは公開寸法・構造データから独自生成した3Dモデルのみ。
- 実在アーティストの名前・写真・肖像は使用せず、演者ダミーは無地の人型です。
- アフィリエイトリンクには `rel="sponsored noopener"` と「PR」表記を付与します。
