import { distanceBreakdown, eyePosition, type DistanceBreakdown } from '@/logic/distance';
import { apparentSize, type ApparentSize } from '@/logic/apparentSize';
import { recommendBinocular, type BinocularRecommendation } from '@/logic/binoculars';
import type { Vec3 } from '@/logic/vec';

/**
 * 座席視点の計測サマリ（FR-04/06/07）。tested な logic 関数を合成するだけ。
 */
export interface MeasurementSummary {
  eye: Vec3;
  toPerformer: DistanceBreakdown;
  toReferences: Record<string, DistanceBreakdown>;
  apparent: ApparentSize;
  binocular: BinocularRecommendation;
}

export function computeMeasurement(
  seatPos: Vec3,
  standing: boolean,
  performerPos: Vec3,
  performerHeightCm: number,
  referencePoints: Record<string, Vec3>,
): MeasurementSummary {
  const eye = eyePosition(seatPos, standing);
  const toPerformer = distanceBreakdown(eye, performerPos);
  const toReferences: Record<string, DistanceBreakdown> = {};
  for (const [k, p] of Object.entries(referencePoints)) {
    toReferences[k] = distanceBreakdown(eye, p);
  }
  const apparent = apparentSize(performerHeightCm / 100, toPerformer.straight);
  const binocular = recommendBinocular(toPerformer.straight);
  return { eye, toPerformer, toReferences, apparent, binocular };
}
