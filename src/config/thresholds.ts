/**
 * 計算ロジックの閾値・換算パラメータ（要件定義書 §5）。
 * すべて設定としてここに集約し、コードにマジックナンバーを埋めない。
 */

export const eyeHeights = {
  /** 座位: 座席座標 y + 1.1m */
  seated: 1.1,
  /** 立位: 座席座標 y + 1.5m（デフォルト） */
  standing: 1.5,
} as const;

export const performerConfig = {
  defaultHeightCm: 160,
  minHeightCm: 140,
  maxHeightCm: 190,
} as const;

/** 見かけpx算出の基準（フルHD=縦1080px、基準の縦画角） */
export const apparentPxConfig = {
  referenceScreenHeightPx: 1080,
  referenceVerticalFovDeg: 45,
} as const;

/** 双眼鏡推奨（§5.2） */
export const binocularConfig = {
  /** 目標見かけ距離レンジ(m)。表情が分かる距離感 */
  targetApparentNearM: 8,
  targetApparentFarM: 15,
  /** 手持ちの実用上限倍率。超えると防振推奨 */
  handheldMaxMagnification: 10,
  /** 防振推奨時に提示する倍率レンジ */
  stabilizedRange: [12, 16] as [number, number],
  /** これ未満なら「肉眼で十分」 */
  nakedEyeBelow: 4,
} as const;

/** 距離帯ごとの見かけサイズ換算（§5.1）。文言は copy 側、閾値のみここ */
export const apparentSizeBands: { maxDistanceM: number; phraseKey: string }[] = [
  { maxDistanceM: 15, phraseKey: 'band_0_15' },
  { maxDistanceM: 40, phraseKey: 'band_15_40' },
  { maxDistanceM: 80, phraseKey: 'band_40_80' },
  { maxDistanceM: 150, phraseKey: 'band_80_150' },
  { maxDistanceM: Infinity, phraseKey: 'band_150_up' },
];
