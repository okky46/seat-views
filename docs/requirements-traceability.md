# 要件対応表（P1+P2）

対象は要件定義書 v1.5 の FR-01〜FR-13 のうち P1/P2 スコープ。凡例:
✅=実装 / ◐=簡略実装（理由付き） / ⏭=本スコープ外（P3/P4）。

| ID | 要件 | 状態 | 実装場所 / 備考 |
|---|---|---|---|
| FR-01 | 会場選択（カード一覧・固有URL・静的JSON） | ✅ | `pages/index.astro`, `pages/venue/[id].astro`（`getStaticPaths`）, `lib/venues.ts` |
| FR-02 | 3D自由視点（オービット/座席視点・ブロック直接タップ・ラベル・タッチ操作） | ✅ | `components/three/*`。ブロックは個別メッシュ＋レイキャスト。観客ON/OFFトグルあり（S） |
| FR-03 | 座席番号ジャンプ（直接タップ第一動線＋段階選択・バリデーション・現在席ハイライト） | ✅ | `components/ui/Controls.tsx`, `engine/venueModel.ts#findSeat`。存在しない列/席は選択肢に出さない |
| FR-04 | 演者の見かけサイズ（人型・視角/px・換算文・移動で更新） | ✅ | `logic/apparentSize.ts`, `components/three/DynamicParts.tsx`, `ui/MeasurementHUD.tsx`。複数体配置はC（未実装） |
| FR-05 | 照明プリセット＋スライダー・ペンライト・屋外スカイ連動 | ✅ | `engine/lighting.ts`, `components/three/Scene.tsx`。ペンライトは発光スプライトのインスタンシング |
| FR-06 | 距離測定（各基準点・m小数第1位・水平/高低差内訳） | ✅ | `logic/distance.ts`, `ui/MeasurementHUD.tsx`。任意2点計測はC（未実装） |
| FR-07 | 双眼鏡推奨＋アフィリエイト（レンジ・見かけ距離・防振・パネル・PR表記・検索フォールバック・報告導線） | ✅ | `logic/binoculars.ts`, `logic/affiliate.ts`, `ui/BinocularsPanel.tsx`, `data/binoculars.json`（プレースホルダ）。FOVプレビュー実装（S） |
| FR-08 | ステージパターン切替（形状/アリーナ/距離連動・アリーナメッシュ再生成・出典ⓘ） | ✅ | `engine/venueModel.ts#buildVenueModel`, `ui/Controls.tsx#StagePatternPicker`。テストで再生成を検証 |
| FR-09 | アリーナ席近似（arenaLayout・代表例バナー・confidence/sources・ひな壇オプション） | ✅ | スキーマ `arenaLayouts`, `riserPerRow`。UIに常時バナー |
| FR-10 | 共有URL・状態永続化（クエリ反映・復元・localStorage提案） | ✅ | `logic/urlState.ts`, `ViewerApp.tsx`。復元提案バナー実装（S） |
| FR-11 | 広告枠（一覧インフィード/ビューア外側・キャンバス上オーバーレイ禁止・CLS防止・プレースホルダ抽象化） | ✅ | `components/ui/AdSlot.tsx`, `pages/index.astro`。実タグ投入はP4 |
| FR-12 | 会場ページ静的情報 | ◐ | About/免責/プライバシー等の静的ページは実装。会場ページ内の早見表等の厚みはP3/P4で会場データと共に拡充 |
| FR-13 | 会場造形の再現度（shape/landmarks/段差/構造物） | ◐ | エンジンは `shape`/`landmarks`/段差描画に対応済み。**受け入れ基準の検証は実在会場対象のためP3**（依頼プロンプト明記） |

## 非機能

| ID | 状態 | 備考 |
|---|---|---|
| NFR-01 パフォーマンス | ✅（設計面） | 座席/観客/ペンライトはインスタンシング。3Dコードはコード分割しトップページ非搭載（トップの初期JSは ~1.7kB）。実機30fps測定はP4 |
| NFR-02 対応環境 | ◐ | モバイル縦持ちで動作確認。WebGL非対応時のメッセージはP4で追加 |
| NFR-03 コスト | ✅ | 静的サイト＋静的JSONのみ。解析はCloudflare Web Analytics（トークンで有効化） |
| NFR-04 SEO | ✅ | 会場ごとSSG、title/meta/OGP設定。構造化データはS（未） |
| NFR-05 a11y/i18n | ◐ | 文言は `config/copy.ts` に集約（i18n可能）。パネルは通常のフォーム要素でキーボード操作可 |

---

## 自分で判断した仕様解釈（軽微な実装判断）

1. **座標系の規約の明文化**: `facing` は+z基準で「座席が向く方向」、行は舞台と逆方向へ＋段差、席は右方向。`origin` は §4.3 の式どおり**全付番方式で「1列目1番席」に統一**（`rel(1)=0`）。付番規則は「1番席からの相対位置」を吸収する（Codexレビュー #1 反映）。→ `logic/seatCoords.ts` にコメント＋テストで固定。
2. **付番方式の物理スロット対応**: `ltr`=1番が端→昇順、`rtl`=1番が反対端、`center-out`=1番が中央付近で奇数/偶数を両翼へ。物理スロットが 0..N-1 を過不足なく覆うことをテストで検証。
2b. **湾曲ブロックは arc 端点を尊重**: 席は宣言された `[arcStartDeg, arcEndDeg]` 全体に等分配置（`seatPitch` は湾曲では補助）。座席図の弧をそのまま反映（Codexレビュー #2 反映）。
3. **見かけpxの算出式**: `px = 1080·tan(θ/2)/tan(FOV/2)`（基準FOV=45°、`config/thresholds.ts`）。「フルHD相当で何px」の解釈として採用。
4. **ステージ最前端の決定**: `stage.origin` の原点(客席)に近い辺を前端とみなす（`engine/venueModel.ts`）。
5. **ブロックのタップ判定**: 全座席点を `facing`(湾曲は弧中央角)で回した局所フレームで囲む直方体をハルとして生成（`engine/orientedBox.ts`）。湾曲ブロックはやや緩めだが実用上十分と判断。
6. **座席マーカーは俯瞰のみ表示**: 一人称ではカメラが座席位置にあるためマーカーが視界を覆う。俯瞰時のみ表示する仕様に。
7. **フライスルー/FOV**: 座席確定で1.2秒のイージング移動。座席視点の基準FOVは55°、双眼鏡プレビューは `55/倍率` にFOVを絞る（実視界の狭さ再現は不要=S）。
8. **サンプル会場のキャパ**: 架空値6,500（生成座席数と近似）。FR-13.3の±10%検証は実在会場対象のため本スコープ外。
9. **デスクトップ**: ボトムシートを右サイドパネルに切替（`@media(min-width:900px)`）。座席確定時はデスクトップのみ全展開を維持。
