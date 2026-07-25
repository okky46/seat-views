import { describe, it, expect } from 'vitest';
import {
  seatPhysicalIndex,
  seatRelIndex,
  seatPosition,
  allSeatPositions,
  blockSeatCount,
} from '@/logic/seatCoords';
import type { Block } from '@/data/schema/venue';

function baseBlock(overrides: Partial<Block> = {}): Block {
  return {
    id: 'B',
    origin: [0, 1.2, -30],
    facing: 0,
    rows: 10,
    seatsPerRow: 20,
    rowPitch: 0.85,
    seatPitch: 0.5,
    riserPerRow: 0.35,
    rowLabels: 'numeric',
    seatNumbering: 'ltr',
    curve: null,
    aisleWidth: 0.8,
    ...overrides,
  };
}

describe('seatPhysicalIndex / seatRelIndex（origin=1番席・§4.3）', () => {
  it('ltr: 1番=物理0(origin側)、昇順', () => {
    expect(seatPhysicalIndex(1, 5, 'ltr')).toBe(0);
    expect(seatPhysicalIndex(5, 5, 'ltr')).toBe(4);
    expect(seatRelIndex(1, 5, 'ltr')).toBe(0); // 1番=origin
    expect(seatRelIndex(5, 5, 'ltr')).toBe(4);
  });

  it('rtl: 1番=反対端、番号増でorigin側へ', () => {
    expect(seatPhysicalIndex(1, 5, 'rtl')).toBe(4);
    expect(seatPhysicalIndex(5, 5, 'rtl')).toBe(0);
    expect(seatRelIndex(1, 5, 'rtl')).toBe(0); // 1番=origin
    expect(seatRelIndex(5, 5, 'rtl')).toBe(-4);
  });

  it('center-out: 1番=中央、奇数/偶数で両翼へ', () => {
    // N=10, 中央スロット=5
    expect(seatPhysicalIndex(1, 10, 'center-out')).toBe(5);
    expect(seatPhysicalIndex(2, 10, 'center-out')).toBe(4);
    expect(seatPhysicalIndex(3, 10, 'center-out')).toBe(6);
    expect(seatPhysicalIndex(4, 10, 'center-out')).toBe(3);
    // origin基準の相対
    expect(seatRelIndex(1, 10, 'center-out')).toBe(0);
    expect(seatRelIndex(2, 10, 'center-out')).toBe(-1);
    expect(seatRelIndex(3, 10, 'center-out')).toBe(1);
  });

  it('物理スロットは 0..N-1 を過不足なく覆う（全付番方式）', () => {
    for (const numbering of ['ltr', 'rtl', 'center-out'] as const) {
      for (const N of [1, 2, 7, 8]) {
        const slots = Array.from({ length: N }, (_, i) => seatPhysicalIndex(i + 1, N, numbering));
        expect([...slots].sort((a, b) => a - b)).toEqual(
          Array.from({ length: N }, (_, i) => i),
        );
      }
    }
  });
});

describe('seatPosition (直線・origin=1番席)', () => {
  it('1列目1番席は origin に一致（§4.3）', () => {
    for (const numbering of ['ltr', 'rtl', 'center-out'] as const) {
      const b = baseBlock({ facing: 0, seatsPerRow: 40, seatNumbering: numbering, riserPerRow: 0 });
      const p = seatPosition(b, { row: 1, seat: 1 });
      expect(p[0]).toBeCloseTo(b.origin[0], 6);
      expect(p[1]).toBeCloseTo(b.origin[1], 6);
      expect(p[2]).toBeCloseTo(b.origin[2], 6);
    }
  });

  it('ltr facing0: 席は +x 方向、端から端まで (N-1)*pitch', () => {
    const b = baseBlock({ facing: 0, seatsPerRow: 5, seatNumbering: 'ltr' });
    const s1 = seatPosition(b, { row: 1, seat: 1 });
    const s5 = seatPosition(b, { row: 1, seat: 5 });
    expect(s5[0]).toBeGreaterThan(s1[0]);
    expect(s5[0] - s1[0]).toBeCloseTo(2.0, 6);
  });

  it('rtl facing0: 席は -x 方向（ltrの逆）', () => {
    const b = baseBlock({ facing: 0, seatsPerRow: 5, seatNumbering: 'rtl' });
    const s1 = seatPosition(b, { row: 1, seat: 1 });
    const s2 = seatPosition(b, { row: 1, seat: 2 });
    expect(s2[0]).toBeLessThan(s1[0]);
  });

  it('facing0: 行は -z 方向へ、段差で y 上昇', () => {
    const b = baseBlock({ facing: 0, seatNumbering: 'ltr' });
    const p1 = seatPosition(b, { row: 1, seat: 1 });
    const p2 = seatPosition(b, { row: 2, seat: 1 });
    expect(p2[2] - p1[2]).toBeCloseTo(-0.85, 6);
    expect(p2[1] - p1[1]).toBeCloseTo(0.35, 6);
  });

  it('facing180: rightDir が -x', () => {
    const b = baseBlock({ facing: 180, seatsPerRow: 5, seatNumbering: 'ltr' });
    const s1 = seatPosition(b, { row: 1, seat: 1 });
    const s5 = seatPosition(b, { row: 1, seat: 5 });
    expect(s5[0]).toBeLessThan(s1[0]);
  });
});

describe('seatPosition (湾曲・arc端点を尊重)', () => {
  const curved = baseBlock({
    facing: 0,
    curve: { centerX: 0, centerZ: 0, radius: 30, arcStartDeg: 60, arcEndDeg: 120 },
    rows: 5,
    seatsPerRow: 10,
    seatNumbering: 'ltr',
  });

  it('ltr: 1番は arcStart(60°)、最終番は arcEnd(120°)に配置', () => {
    const s1 = seatPosition(curved, { row: 1, seat: 1 });
    const sN = seatPosition(curved, { row: 1, seat: 10 });
    // 60°: x=R sin60(+), z=R cos60(+)。120°: x=R sin120(+), z=R cos120(-)
    const a1 = (Math.atan2(s1[0], s1[2]) * 180) / Math.PI;
    const aN = (Math.atan2(sN[0], sN[2]) * 180) / Math.PI;
    expect(a1).toBeCloseTo(60, 4);
    expect(aN).toBeCloseTo(120, 4);
  });

  it('後方の列ほど中心から遠い', () => {
    const near = seatPosition(curved, { row: 1, seat: 5 });
    const far = seatPosition(curved, { row: 5, seat: 5 });
    expect(Math.hypot(far[0], far[2])).toBeGreaterThan(Math.hypot(near[0], near[2]));
  });

  it('0°を跨ぐ短い弧(350°→10°)は中央席が0°付近に来る（反対側180°に飛ばない）', () => {
    const b = baseBlock({
      facing: 0,
      curve: { centerX: 0, centerZ: 0, radius: 30, arcStartDeg: 350, arcEndDeg: 10 },
      rows: 1,
      seatsPerRow: 3,
      seatNumbering: 'ltr',
    });
    // 物理: seat1→350°, seat2→360°(=0°), seat3→370°(=10°)
    const mid = seatPosition(b, { row: 1, seat: 2 });
    const angle = (Math.atan2(mid[0], mid[2]) * 180) / Math.PI;
    expect(Math.abs(angle)).toBeLessThan(1); // ≈0°
    // 端点も 0°近傍（±10°）に収まる（180°側に飛んでいない）
    const s1 = seatPosition(b, { row: 1, seat: 1 });
    const s3 = seatPosition(b, { row: 1, seat: 3 });
    expect(s1[2]).toBeGreaterThan(0); // z>0 (0°付近)
    expect(s3[2]).toBeGreaterThan(0);
  });
});

describe('allSeatPositions / blockSeatCount', () => {
  it('総座席数が rows*seatsPerRow に一致', () => {
    const b = baseBlock({ rows: 7, seatsPerRow: 13 });
    expect(blockSeatCount(b)).toBe(91);
    expect(allSeatPositions(b)).toHaveLength(91);
  });
});
