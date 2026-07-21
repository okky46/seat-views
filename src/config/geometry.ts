/**
 * 幾何検証の設定値（要件定義書 v2.0 §4.7 / FR-13 受け入れ基準2）。
 *
 * すべて調整可能な設定として外出しする（§8.1「閾値・文言類は設定/データファイルに外出し」）。
 * 座標系はメートル。
 */
export const geometryConfig = {
  /**
   * 座席のフットプリント（座面の占有矩形）。座席中心を基準に、
   * width は席方向（隣席方向）、depth は列方向（前後）のサイズ。
   * width は既定で各ブロックの seatPitch を使う（未指定=null）。depth は固定既定値。
   */
  seatFootprint: {
    /** null なら block.seatPitch を用いる。数値なら固定幅 */
    width: null as number | null,
    /** 座面の前後方向サイズ(m)。着席スペースの近似 */
    depth: 0.5,
  },

  /**
   * 座席とステージ構造物（ステージ・花道・センターステージ）の間に確保する
   * 最低クリアランス(m)。この距離未満に近接していれば clearance 違反。
   */
  seatClearance: 0.5,

  /**
   * 干渉判定の垂直ゲート。座席占有の高さ(m)。座席ベース y から +この値までを
   * 座席の縦方向占有とみなし、障害物の y レンジと重なる場合のみ XZ 干渉を評価する。
   * （高所スタンドの座席が床置きステージと XZ で重なっても、高さが違えば実干渉しない）
   */
  seatBodyHeight: 1.2,

  /**
   * ブロック同士の重なり判定の貫入深さ閾値(m)。
   * これを超える貫入は error（設計上の重なり）。微小（隣接ブロックの端の擦れ）は info。
   */
  blockOverlapErrorDepth: 0.5,
  /** info として報告する最小貫入深さ(m)。これ未満は数値誤差として無視 */
  blockOverlapInfoDepth: 0.05,
  /**
   * 2ブロックが「同じ階層(tier)」とみなす垂直重なりの許容(m)。
   * 座席ベース y レンジの重なりがこの値を超えるときのみブロック重なりを評価する
   * （2階席が1階席の上に張り出す多層スタンドを誤検出しないため）。
   */
  blockTierVerticalTolerance: 0.2,

  /**
   * 外形内包(containment)チェック。
   * floor はアリーナ床の外形。アリーナ配置ブロックはこの内側に収まること（error）。
   * スタンドは建物外周まで張り出すため、floor 外形での内包は既定で強制しない（info のみ）。
   * 建物外周形状を別途定義する将来拡張までのパイロット運用（§4.7）。
   */
  containment: {
    /** アリーナ床外形の許容はみ出し(m)。座席フットプリント角がこの余裕まで許される */
    floorTolerance: 0.3,
    /** スタンドを floor 外形で強制的に内包チェックするか（既定 false=info のみ） */
    enforceStands: false,
  },
} as const;

export type GeometryConfig = typeof geometryConfig;
