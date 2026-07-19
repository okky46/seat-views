import { binocularConfig } from '@/config/thresholds';

/**
 * 双眼鏡の推奨倍率（要件定義書 §5.2）。
 * 原理: 倍率 M の双眼鏡で距離 d の対象を見ると、見かけ距離は d / M。
 */

export interface BinocularRecommendation {
  distanceM: number;
  /** 推奨倍率レンジ */
  lower: number;
  upper: number;
  /** 防振双眼鏡推奨か（手持ち上限超過） */
  needsStabilized: boolean;
  /** 肉眼でも十分か */
  nakedEyeOk: boolean;
  /** 提示用の倍率レンジ（防振時は防振レンジに差し替え） */
  displayLower: number;
  displayUpper: number;
  /** 代表倍率（レンジ上限 or 防振下限）で覗いたときの見かけ距離(m) */
  sampleMagnification: number;
  apparentDistanceAtSampleM: number;
}

/** 倍率 M で距離 d を見たときの見かけ距離 */
export function apparentDistance(distanceM: number, magnification: number): number {
  return distanceM / magnification;
}

export function recommendBinocular(distanceM: number): BinocularRecommendation {
  const cfg = binocularConfig;
  const lower = Math.ceil(distanceM / cfg.targetApparentFarM);
  const upper = Math.ceil(distanceM / cfg.targetApparentNearM);

  const needsStabilized = upper > cfg.handheldMaxMagnification;
  const nakedEyeOk = lower < cfg.nakedEyeBelow;

  let displayLower = lower;
  let displayUpper = upper;
  if (needsStabilized) {
    // 手持ち上限を超える倍率が必要 → 防振レンジを提示
    displayLower = Math.max(cfg.handheldMaxMagnification, cfg.stabilizedRange[0]);
    displayUpper = cfg.stabilizedRange[1];
  }

  const sampleMagnification = needsStabilized ? cfg.stabilizedRange[0] : Math.max(displayUpper, 1);

  return {
    distanceM,
    lower,
    upper,
    needsStabilized,
    nakedEyeOk,
    displayLower,
    displayUpper,
    sampleMagnification,
    apparentDistanceAtSampleM: apparentDistance(distanceM, sampleMagnification),
  };
}
