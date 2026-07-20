import { eyeHeights } from '@/config/thresholds';
import { horizontalLength, length, sub, type Vec3 } from './vec';

/** 目線位置：座席座標に姿勢別の目線高を加える（§4.3） */
export function eyePosition(seatPos: Vec3, standing: boolean): Vec3 {
  const add = standing ? eyeHeights.standing : eyeHeights.seated;
  return [seatPos[0], seatPos[1] + add, seatPos[2]];
}

export interface DistanceBreakdown {
  /** 3D直線距離(m) */
  straight: number;
  /** 水平距離(m) */
  horizontal: number;
  /** 高低差(m, 対象が目線より上なら正) */
  vertical: number;
}

/** 目線位置 → 対象点 の距離内訳（FR-06） */
export function distanceBreakdown(eye: Vec3, target: Vec3): DistanceBreakdown {
  const d = sub(target, eye);
  return {
    straight: length(d),
    horizontal: horizontalLength(d),
    vertical: d[1],
  };
}

/** 主要点までの距離をまとめて算出 */
export function distancesToPoints(
  eye: Vec3,
  points: Record<string, Vec3>,
): Record<string, DistanceBreakdown> {
  const out: Record<string, DistanceBreakdown> = {};
  for (const [k, p] of Object.entries(points)) {
    out[k] = distanceBreakdown(eye, p);
  }
  return out;
}
