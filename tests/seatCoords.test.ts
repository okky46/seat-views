import { describe, it, expect } from 'vitest';
import {
  seatLateralSlot,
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
    ...overrides,
  };
}

describe('seatLateralSlot', () => {
  it('ltr: 1番が最左、中心対称', () => {
    // seatsPerRow=5, center=2 → slots: -2,-1,0,1,2
    expect(seatLateralSlot(1, 5, 'ltr')).toBe(-2);
    expect(seatLateralSlot(3, 5, 'ltr')).toBe(0);
    expect(seatLateralSlot(5, 5, 'ltr')).toBe(2);
  });

  it('rtl: ltr の左右反転', () => {
    expect(seatLateralSlot(1, 5, 'rtl')).toBe(2);
    expect(seatLateralSlot(5, 5, 'rtl')).toBe(-2);
  });

  it('center-out: 奇数=右(+)、偶数=左(-)、中央振り分け', () => {
    // 1→+0.5, 2→-0.5, 3→+1.5, 4→-1.5
    expect(seatLateralSlot(1, 10, 'center-out')).toBe(0.5);
    expect(seatLateralSlot(2, 10, 'center-out')).toBe(-0.5);
    expect(seatLateralSlot(3, 10, 'center-out')).toBe(1.5);
    expect(seatLateralSlot(4, 10, 'center-out')).toBe(-1.5);
  });

  it('center-out は中心対称で重複しない', () => {
    const n = 8;
    const slots = Array.from({ length: n }, (_, i) => seatLateralSlot(i + 1, n, 'center-out'));
    const unique = new Set(slots);
    expect(unique.size).toBe(n);
    // 合計はゼロ（左右対称）
    const sum = slots.reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(0, 6);
  });
});

describe('seatPosition (直線)', () => {
  it('facing=0: 行は -z 方向へ、段差で y 上昇', () => {
    const b = baseBlock({ facing: 0, seatNumbering: 'ltr' });
    const row1seat = Math.ceil(b.seatsPerRow / 2); // 中央付近
    const p1 = seatPosition(b, { row: 1, seat: row1seat });
    const p2 = seatPosition(b, { row: 2, seat: row1seat });
    // rowDir = -forward = (0,0,-1) → z が減る
    expect(p2[2]).toBeLessThan(p1[2]);
    expect(p2[2] - p1[2]).toBeCloseTo(-0.85, 6);
    // 段差
    expect(p2[1] - p1[1]).toBeCloseTo(0.35, 6);
  });

  it('facing=0: 席は +x 方向（右）へ', () => {
    const b = baseBlock({ facing: 0, seatsPerRow: 5, seatNumbering: 'ltr' });
    const s1 = seatPosition(b, { row: 1, seat: 1 });
    const s5 = seatPosition(b, { row: 1, seat: 5 });
    expect(s5[0]).toBeGreaterThan(s1[0]);
    // 5席・ピッチ0.5 → 端から端まで 2.0m
    expect(s5[0] - s1[0]).toBeCloseTo(2.0, 6);
  });

  it('facing=180: rightDir が -x（客席から舞台を見て左が -x）', () => {
    const b = baseBlock({ facing: 180, seatsPerRow: 5, seatNumbering: 'ltr' });
    const s1 = seatPosition(b, { row: 1, seat: 1 });
    const s5 = seatPosition(b, { row: 1, seat: 5 });
    // rightDir=(-1,0,0) なので seat 増加で x 減少
    expect(s5[0]).toBeLessThan(s1[0]);
  });

  it('origin は 1列目1番席（ただし付番規則で横位置は決まる）', () => {
    const b = baseBlock({ facing: 0, seatsPerRow: 5, seatNumbering: 'ltr', riserPerRow: 0 });
    // 中央席(seat=3, slot=0) が origin と同じ XZ
    const mid = seatPosition(b, { row: 1, seat: 3 });
    expect(mid[0]).toBeCloseTo(b.origin[0], 6);
    expect(mid[2]).toBeCloseTo(b.origin[2], 6);
  });
});

describe('seatPosition (湾曲)', () => {
  it('後方の列ほど中心から遠い', () => {
    const b = baseBlock({
      facing: 0,
      curve: { centerX: 0, centerZ: 0, radius: 30, arcStartDeg: -20, arcEndDeg: 20 },
      rows: 5,
      seatsPerRow: 10,
    });
    const near = seatPosition(b, { row: 1, seat: 5 });
    const far = seatPosition(b, { row: 5, seat: 5 });
    const rNear = Math.hypot(near[0], near[2]);
    const rFar = Math.hypot(far[0], far[2]);
    expect(rFar).toBeGreaterThan(rNear);
  });
});

describe('allSeatPositions / blockSeatCount', () => {
  it('総座席数が rows*seatsPerRow に一致', () => {
    const b = baseBlock({ rows: 7, seatsPerRow: 13 });
    expect(blockSeatCount(b)).toBe(91);
    expect(allSeatPositions(b)).toHaveLength(91);
  });
});
