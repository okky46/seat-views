import { describe, it, expect } from 'vitest';
import {
  overlapDepth,
  convexOverlap,
  axisRect,
  orientedRect,
  convexHull,
  pointInFloor,
  bbox,
  aabbOverlap,
} from '@/logic/geometry2d';

describe('axisRect / SAT overlapDepth', () => {
  it('分離した矩形は貫入0', () => {
    const a = axisRect(0, 0, 2, 2);
    const b = axisRect(5, 0, 2, 2);
    expect(overlapDepth(a, b)).toBe(0);
    expect(convexOverlap(a, b)).toBe(false);
  });

  it('重なる矩形は貫入>0（貫入深さを返す）', () => {
    const a = axisRect(0, 0, 2, 2); // x[-1,1]
    const b = axisRect(1.5, 0, 2, 2); // x[0.5,2.5] → 重なり x[0.5,1]=0.5
    expect(overlapDepth(a, b)).toBeCloseTo(0.5, 6);
    expect(convexOverlap(a, b)).toBe(true);
  });

  it('接触（辺が一致）は重なりとみなさない', () => {
    const a = axisRect(0, 0, 2, 2); // x[-1,1]
    const b = axisRect(2, 0, 2, 2); // x[1,3]
    expect(overlapDepth(a, b)).toBe(0);
  });

  it('inflate で膨らませた矩形は近接を検出できる', () => {
    const a = axisRect(0, 0, 2, 2); // x[-1,1]
    const b = axisRect(2, 0, 2, 2); // x[1,3]。素では接触
    // a を 0.5 膨張 → x[-1.5,1.5]、b と 0.5 重なる
    expect(overlapDepth(axisRect(0, 0, 2, 2, 0.5), b)).toBeCloseTo(0.5, 6);
  });
});

describe('orientedRect（向き付き矩形）', () => {
  it('45度回転した矩形と軸並行矩形の重なりをSATで検出', () => {
    // 中心原点、45度回転した 1x1 矩形
    const c = Math.SQRT1_2;
    const rot = orientedRect(0, 0, [c, -c], [c, c], 0.5, 0.5);
    const box = axisRect(0.9, 0, 1, 1); // x[0.4,1.4]
    // 回転矩形の右端頂点は (0.707,0) 付近 → box と重なる
    expect(convexOverlap(rot, box)).toBe(true);
    // 遠方の box は分離
    expect(convexOverlap(rot, axisRect(3, 0, 1, 1))).toBe(false);
  });
});

describe('convexHull', () => {
  it('正方形の内点を含めても外周4点の凸包になる', () => {
    const hull = convexHull([
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 2],
      [1, 1], // 内点
    ]);
    expect(hull.length).toBe(4);
    const [minX, minZ, maxX, maxZ] = bbox(hull);
    expect([minX, minZ, maxX, maxZ]).toEqual([0, 0, 2, 2]);
  });
});

describe('aabbOverlap', () => {
  it('重なるAABB / 分離AABB', () => {
    expect(aabbOverlap([0, 0, 2, 2], [1, 1, 3, 3])).toBe(true);
    expect(aabbOverlap([0, 0, 2, 2], [3, 3, 4, 4])).toBe(false);
    // inflate で近接を許容
    expect(aabbOverlap([0, 0, 2, 2], [3, 0, 4, 2], 1.5)).toBe(true);
  });
});

describe('pointInFloor', () => {
  it('rect', () => {
    expect(pointInFloor(0, 0, 'rect', 10, 20)).toBe(true);
    expect(pointInFloor(5, 10, 'rect', 10, 20)).toBe(true); // 境界
    expect(pointInFloor(5.1, 0, 'rect', 10, 20)).toBe(false);
  });

  it('oval', () => {
    expect(pointInFloor(0, 0, 'oval', 10, 20)).toBe(true);
    expect(pointInFloor(5, 0, 'oval', 10, 20)).toBe(true); // 端
    expect(pointInFloor(5, 10, 'oval', 10, 20)).toBe(false); // 角は外
  });

  it('octagon（正八角形。角が落ちている）', () => {
    // 80×80 正八角形。角 (40,40) は対角制約 |x|/40+|z|/40<=√2 を満たさない
    expect(pointInFloor(40, 40, 'octagon', 80, 80)).toBe(false);
    expect(pointInFloor(0, 0, 'octagon', 80, 80)).toBe(true);
    expect(pointInFloor(39, 0, 'octagon', 80, 80)).toBe(true);
    // 対角の頂点付近 (40, 40*(√2-1)) は内側
    expect(pointInFloor(40, 40 * (Math.SQRT2 - 1) - 0.1, 'octagon', 80, 80)).toBe(true);
  });

  it('tol で外側許容', () => {
    expect(pointInFloor(5.2, 0, 'rect', 10, 20)).toBe(false);
    expect(pointInFloor(5.2, 0, 'rect', 10, 20, 0.3)).toBe(true);
  });
});
