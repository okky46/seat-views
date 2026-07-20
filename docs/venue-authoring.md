# 新会場の追加ガイド

**会場追加が本プロダクトの成長そのものです。** このドキュメントは成果物の一部であり、
新しい会場を `data/venues/<id>.json` として追加する手順を示します。エンジンはこの
JSONだけから3Dジオメトリと座席座標を生成するため、**コードの変更は不要**です。

> スキーマの正本は `src/data/schema/venue.ts`（zod）です。迷ったらそこを参照してください。

---

## 0. 全体の流れ

1. 寸法・構造の情報を集める（下記「情報源」）。
2. `data/venues/<id>.json` を作る（既存の `sample-arena.json` を雛形に）。
3. `npm run validate:data` でスキーマ・座席座標を検証。
4. `npm run dev` で俯瞰ビューを見て、外形・ブロック配置・段差を目視確認。
5. `confidence` と `sources` を必ず記録。

---

## 1. 情報源（優先順・§4.4）

1. **会場公式サイトの施設概要**（寸法・キャパの「数値」）… `confidence: official`
2. **Web上の平面座席図**（公式/チケット/ファンサイト）… ブロック配置・列数・席数・付番規則・通路位置を**読み取る**
3. 自治体・建築系の公開資料
4. 地図サービスの**衛星写真からの寸法実測**… `confidence: measured`
5. 過去公演参加者のブログ・SNS報告（アリーナ構成・ステージパターン用）… `confidence: estimated`

> ⚠️ 座席図・図面は**構造を数値に起こすため**に参照します。画像の転載・埋め込み・
> 直接トレースは行いません（§10）。読み取った根拠は `sources` に文字列で記録します。

---

## 2. 座標系の規約

- 原点 = アリーナフロア中心、床面 = `y=0`、単位 = メートル。
- 方位 `facing`（度）は **+z軸を0度**とし、「座席が向く方向」を表す。
  - `forward = (sin(facing), 0, cos(facing))`。例: `facing=180` は -z を向く。
- **行(row)** は舞台と逆方向（forwardの反対）へ伸び、`riserPerRow` で段差を上がる。
- **席(seat)** は forward を上から見て右方向へ伸びる。
- `origin` = **1列目1番席**の座席座標（§4.3 の式どおり、全付番方式で共通）。
  - 直線: `座席位置 = origin + rowDir×(row-1)×rowPitch + rightDir×rel(seat)×seatPitch`。`rel(1)=0` なので **seat=1 は origin に一致**する。
  - `seatNumbering` は「1番席からの相対位置」を吸収する:
    - `ltr` … 1番が origin 側の端、番号昇順に右へ。
    - `rtl` … 1番が反対端、番号が増えると origin 側へ。
    - `center-out` … 1番が中央付近（ほぼブロック中心）、奇数/偶数で両翼へ。

---

## 3. 必須フィールドの要点

### floor / roofHeight / landmarks（FR-13）
- `floor.shape`: `rect | oval | octagon | fan`。外形が一目で分かるよう選ぶ。
- `landmarks`: 大型ビジョン・PA卓・照明タワー等を `pos`/`size` で配置（遮蔽・目印）。

### stands[].blocks[]（常設スタンド）
- 直線ブロック: `origin, facing, rows, seatsPerRow, rowPitch, seatPitch, riserPerRow`。
- 湾曲ブロック: `curve: { centerX, centerZ, radius, arcStartDeg, arcEndDeg }` を指定。
  `radius` は1列目の半径、後方の列ほど半径が増える。
  **席は宣言した円弧 `[arcStartDeg, arcEndDeg]` 全体に等分配置される**（座席図から読み取った弧の端点を正としてそのまま反映する）。どちらの端に1番席が来るかは `seatNumbering` で決まる。湾曲では `seatPitch` は座席メッシュ用の補助値。
  - **`origin` は湾曲ブロックでは `y`（座面高の基準）のみ有効**。x/z は `curve` から算出されるため無視される（直線ブロックの origin=1番席とは扱いが異なる）。
  - `arcStartDeg → arcEndDeg` は **+方向(CCW)のスイープ**として解釈する。0°(360°) を跨ぐ短い弧（例 `arcStartDeg:350, arcEndDeg:10` = 20°）も自然に扱える。席の並び向き（どちら端が1番か）は `seatNumbering` が担うので、**弧は常に +方向(CCW)昇順で書く**。
    - 逆順（例 `120→60`）にする必要はない。逆順は補角の長い弧（`300°`）と解釈され検証で拒否される。意図した 60°弧は `60→120` と書き、席の向きは `seatNumbering`（`ltr`/`rtl`）で調整する。
  - **1ブロックのスパンは 0°超〜180°未満**に限る。`0→360`（全周が1角度に潰れる）や `0→270` のような 180°以上／degenerate な弧は **`CurveSchema` の検証でエラー**になる（`npm run validate:data` / ビルドで検出）。大きな湾曲は複数ブロックに分割する。
- `seatNumbering`: `ltr | rtl | center-out`。**日本の会場は中央振り分け（center-out）**を要確認。
- `color`: 俯瞰の色分け（未指定ならエンジンが自動割当）。

### stagePatterns[]（FR-08）
- `type`: `end | end_with_runway | center | back_stage | theater`。
- `stage.origin` はステージ中心（床面基準）。`micCenter` は距離計算のデフォルト基準点。
- `runway.path` は軸並行セグメントの折れ線。`centerStage` で花道先端の島を定義。
- `performerPresets`: センター/上手端/下手端/花道先端 等の演者位置。
- `arenaLayoutId`: 対応する `arenaLayouts` の id。
- `obstructedBlockIds`: 見切れやすいブロック（選択時に⚠警告）。
- **デフォルトパターン**（`defaultStagePatternId`）は「{会場名} ライブ」検索で最頻の構成を採用し、`sources` に根拠を記録。

### arenaLayouts[]（FR-09）
- ステージパターンごとにアリーナのブロックグリッドを定義。
  花道を挟む場合は中央列を分割/除外し、「ブロック分けがパターンで変わる」ことを表現。
- `confidence` は基本 `estimated`。UIに「代表例」バナーが自動表示される。

### dataMeta
- `dimensionSources`（フィールド別の出典・信頼度）、`lastReviewed`、`disclaimer: true`。

---

## 4. 検証

```bash
npm run validate:data
```

このスクリプトは以下を確認します:

- zodスキーマ適合
- `stagePattern.arenaLayoutId` / `defaultStagePatternId` の参照整合
- 全ブロックの座席座標が算出可能（NaNでない）
- スタンド総座席数とキャパの参考比較を出力

さらに `npm run dev` で俯瞰ビューを開き、**FR-13の受け入れ基準**（P3で実施）を意識して確認します:

1. 会場外形が衛星写真と概ね一致するか
2. パラメトリック生成の総座席数が公表キャパの **±10%以内**か
3. 段差・ブロック境界の通路が視覚的に分かるか

---

## 5. confidence の付け方（§4.4）

| 値 | 使う場面 |
|---|---|
| `official` | 公式公表の寸法・キャパ数値 |
| `measured` | 地図・航空写真からの実測推定 |
| `estimated` | 参加者報告等からの推定（アリーナ構成・ステージパターンは基本これ） |

`estimated` を含むデータを使う画面では、UIに注意書き/バナーが自動表示されます。

---

## 6. 屋外・スタジアム型会場（例: 野球場）

- `environment: "outdoor"` にすると照明プリセットが「日中／夕暮れ／夜公演」に切替わり、
  スカイボックスの明るさが連動します（FR-05拡張）。
- `floor.shape: "fan"` でグラウンド形状を近似し、内野・外野スタンドは湾曲ブロックで表現します。
- 1会場が複数構成を持つ場合は、`venue` を構成ごとに分けて別idにしてよい（§4.5）。
