import { apparentPxConfig, apparentSizeBands } from '@/config/thresholds';
import { copy } from '@/config/copy';
import { degToRad, radToDeg } from './vec';

/**
 * 演者の見かけサイズ（要件定義書 §5.1）。
 * 視角 θ = 2·atan(h / 2d)。h=身長(m), d=目線位置から演者までの3D距離(m)。
 */
export function visualAngleDeg(heightM: number, distanceM: number): number {
  if (distanceM <= 0) return 180;
  return radToDeg(2 * Math.atan(heightM / (2 * distanceM)));
}

/**
 * フルHD(縦1080px)・基準FOV相当で、演者の身長が画面上で何pxになるか。
 * px = screenH · tan(θ/2) / tan(FOV/2)
 */
export function apparentHeightPx(
  heightM: number,
  distanceM: number,
  screenHeightPx: number = apparentPxConfig.referenceScreenHeightPx,
  fovDeg: number = apparentPxConfig.referenceVerticalFovDeg,
): number {
  const theta = degToRad(visualAngleDeg(heightM, distanceM));
  const fov = degToRad(fovDeg);
  return screenHeightPx * (Math.tan(theta / 2) / Math.tan(fov / 2));
}

/** 距離帯 → 直感換算文（閾値は config、文言は copy） */
export function apparentSizePhrase(distanceM: number): string {
  const band = apparentSizeBands.find((b) => distanceM <= b.maxDistanceM);
  const key = band?.phraseKey ?? 'band_150_up';
  return copy.apparentSizePhrases[key] ?? '';
}

export interface ApparentSize {
  distanceM: number;
  visualAngleDeg: number;
  heightPx: number;
  phrase: string;
  /** 「d m 先に立つ人と同じ大きさ」 */
  comparablePersonDistanceM: number;
}

export function apparentSize(heightM: number, distanceM: number): ApparentSize {
  return {
    distanceM,
    visualAngleDeg: visualAngleDeg(heightM, distanceM),
    heightPx: apparentHeightPx(heightM, distanceM),
    phrase: apparentSizePhrase(distanceM),
    comparablePersonDistanceM: distanceM,
  };
}
