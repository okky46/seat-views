import type { Vec3 } from '@/logic/vec';

/** y軸回り回転（ラジアン） */
export function rotY(v: Vec3, rad: number): Vec3 {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
}

export interface OrientedBox {
  center: Vec3;
  size: [number, number, number];
  yawRad: number;
}

/**
 * 点群を yaw で回転した局所フレームで囲む直方体を返す（ブロックのタップ判定用ハル）。
 * 直線ブロックなら密着、湾曲ブロックはやや緩め（許容）。
 */
export function computeOrientedBox(
  points: Vec3[],
  yawRad: number,
  padding: [number, number, number] = [0.4, 0.6, 0.4],
): OrientedBox {
  const n = points.length;
  let cx = 0,
    cy = 0,
    cz = 0;
  for (const p of points) {
    cx += p[0];
    cy += p[1];
    cz += p[2];
  }
  const centroid: Vec3 = [cx / n, cy / n, cz / n];

  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity,
    maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;
  for (const p of points) {
    const local = rotY([p[0] - centroid[0], p[1] - centroid[1], p[2] - centroid[2]], -yawRad);
    minX = Math.min(minX, local[0]);
    maxX = Math.max(maxX, local[0]);
    minY = Math.min(minY, local[1]);
    maxY = Math.max(maxY, local[1]);
    minZ = Math.min(minZ, local[2]);
    maxZ = Math.max(maxZ, local[2]);
  }
  const size: [number, number, number] = [
    maxX - minX + padding[0],
    maxY - minY + padding[1],
    maxZ - minZ + padding[2],
  ];
  const localCenter: Vec3 = [(minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2];
  const worldOffset = rotY(localCenter, yawRad);
  const center: Vec3 = [
    centroid[0] + worldOffset[0],
    centroid[1] + worldOffset[1],
    centroid[2] + worldOffset[2],
  ];
  return { center, size, yawRad };
}
