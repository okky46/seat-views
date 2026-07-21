import { describe, it, expect } from 'vitest';
import { BlockSchema, parseVenue } from '@/data/schema/venue';
import {
  allSeatPositions,
  blockSeatCount,
  seatPosition,
  seatsInRow,
} from '@/logic/seatCoords';
import { computeOrientedBox } from '@/engine/orientedBox';
import { buildVenueModel, findSeat } from '@/engine/venueModel';

const block = (over: Record<string, unknown>) =>
  BlockSchema.parse({
    id: 'B',
    origin: [0, 0, -20],
    facing: 180,
    rows: 2,
    seatsPerRow: 10,
    rowPitch: 0.85,
    seatPitch: 0.5,
    seatNumbering: 'ltr',
    ...over,
  });

const dist = (a: readonly number[], b: readonly number[]) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('台形ブロック（seatsPerRowByRow）', () => {
  it('列ごとの席数・総席数が配列に従う', () => {
    const b = block({ rows: 3, seatsPerRowByRow: [4, 6, 8] });
    expect(seatsInRow(b, 1)).toBe(4);
    expect(seatsInRow(b, 2)).toBe(6);
    expect(seatsInRow(b, 3)).toBe(8);
    expect(blockSeatCount(b)).toBe(18);
    expect(allSeatPositions(b).length).toBe(18);
  });

  it('後列ほど幅広（台形）: center-out で列幅が席数に追従', () => {
    const b = block({ rows: 3, seatsPerRowByRow: [4, 6, 8], seatNumbering: 'center-out' });
    const rowWidth = (row: number) => {
      const xs = Array.from({ length: seatsInRow(b, row) }, (_, i) =>
        seatPosition(b, { row, seat: i + 1 })[0],
      );
      return Math.max(...xs) - Math.min(...xs);
    };
    expect(rowWidth(1)).toBeCloseTo(3 * 0.5, 6); // 4席 → 幅1.5
    expect(rowWidth(3)).toBeCloseTo(7 * 0.5, 6); // 8席 → 幅3.5
    expect(rowWidth(3)).toBeGreaterThan(rowWidth(1));
  });

  it('タップ判定ハル（OrientedBox）が最大列の幅に追従する', () => {
    const uniform = block({ rows: 3, seatsPerRow: 8 });
    const trap = block({ rows: 3, seatsPerRow: 8, seatsPerRowByRow: [4, 6, 8] });
    const wU = computeOrientedBox(allSeatPositions(uniform).map((s) => s.pos), Math.PI).size[0];
    const wT = computeOrientedBox(allSeatPositions(trap).map((s) => s.pos), Math.PI).size[0];
    // 台形は最大列(8席)で最大幅が決まるため、一様8席と同じ最大幅
    expect(wT).toBeCloseTo(wU, 6);
  });

  it('findSeat は列ごとの席数で範囲外を弾く', () => {
    const venue = parseVenue({
      id: 'v', name: 'v', location: 'x', capacity: 100,
      floor: { shape: 'rect', width: 100, depth: 100 }, roofHeight: 10,
      stagePatterns: [{
        id: 'p', type: 'end', label: 'p',
        stage: { origin: [0, 0, -40], width: 10, depth: 5, height: 1.5 },
        micCenter: [0, 1.5, -38], performerPresets: [{ id: 'c', label: 'C', pos: [0, 1.5, -38] }],
        arenaLayoutId: 'a',
      }],
      arenaLayouts: [{ id: 'a', blocks: [
        { id: 'T', origin: [0, 0, -20], facing: 180, rows: 3, seatsPerRow: 8,
          seatsPerRowByRow: [4, 6, 8], seatPitch: 0.5, rowPitch: 0.8, seatNumbering: 'ltr' },
      ] }],
      dataMeta: { lastReviewed: '2026-07-21' },
    });
    const model = buildVenueModel(venue, 'p');
    expect(findSeat(model, 'arena', 'T', 1, 4)).not.toBeNull(); // 1列目は4席
    expect(findSeat(model, 'arena', 'T', 1, 5)).toBeNull(); // 1列目に5番はない
    expect(findSeat(model, 'arena', 'T', 3, 8)).not.toBeNull(); // 3列目は8席
  });
});

describe('ブロック内通路（aisle）', () => {
  it('指定物理スロットに隙間を空け、席番号は連続のまま', () => {
    const b = block({ rows: 1, seatsPerRow: 10, aisles: [5], aisleWidth: 1.0, seatNumbering: 'ltr' });
    expect(allSeatPositions(b).length).toBe(10); // 席数・番号は不変
    const p = (seat: number) => seatPosition(b, { row: 1, seat });
    // 通路をまたがない箇所は seatPitch(0.5)
    expect(dist(p(4), p(5))).toBeCloseTo(0.5, 6);
    // 物理スロット5の手前=席5と席6の間に aisleWidth(1.0) が加わる → 1.5
    expect(dist(p(5), p(6))).toBeCloseTo(1.5, 6);
    expect(dist(p(6), p(7))).toBeCloseTo(0.5, 6);
  });

  it('通路なしと比べ全幅が aisle 本数×幅ぶん広がる', () => {
    const base = block({ rows: 1, seatsPerRow: 10 });
    const withAisle = block({ rows: 1, seatsPerRow: 10, aisles: [4, 8], aisleWidth: 0.8 });
    const width = (bl: typeof base) => {
      const xs = allSeatPositions(bl).map((s) => s.pos[0]);
      return Math.max(...xs) - Math.min(...xs);
    };
    expect(width(withAisle) - width(base)).toBeCloseTo(2 * 0.8, 6);
  });
});

describe('tier（階層）の解決', () => {
  const venueWithTiers = () =>
    parseVenue({
      id: 'v', name: 'v', location: 'x', capacity: 100,
      floor: { shape: 'rect', width: 100, depth: 100 }, roofHeight: 20,
      tiers: [
        { id: 't1', label: '1階', baseHeight: 3, riserPerRow: 0.4 },
        { id: 't2', label: '2階', baseHeight: 9, riserPerRow: 0.55 },
      ],
      stands: [
        { id: 's1', name: '1階南', tier: 't1', blocks: [
          { id: 'L1', origin: [0, 0, 10], facing: 0, rows: 2, seatsPerRow: 5, rowPitch: 0.85, seatPitch: 0.5 },
        ] },
        { id: 's2', name: '2階南', blocks: [
          { id: 'L2', origin: [0, 0, 20], facing: 0, rows: 2, seatsPerRow: 5, rowPitch: 0.85, seatPitch: 0.5, tierId: 't2' },
        ] },
      ],
      stagePatterns: [{
        id: 'p', type: 'end', label: 'p',
        stage: { origin: [0, 0, -40], width: 10, depth: 5, height: 1.5 },
        micCenter: [0, 1.5, -38], performerPresets: [{ id: 'c', label: 'C', pos: [0, 1.5, -38] }],
      }],
      dataMeta: { lastReviewed: '2026-07-21' },
    });

  it('tierId/stand.tier で baseHeight と riserPerRow がブロックへ焼き込まれる', () => {
    const v = venueWithTiers();
    const l1 = v.stands[0].blocks[0];
    const l2 = v.stands[1].blocks[0];
    expect(l1.origin[1]).toBe(3); // t1.baseHeight
    expect(l1.riserPerRow).toBe(0.4);
    expect(l2.origin[1]).toBe(9); // t2.baseHeight
    expect(l2.riserPerRow).toBe(0.55);
    // 座席 y = baseHeight + (row-1)*riser
    expect(seatPosition(l2, { row: 2, seat: 1 })[1]).toBeCloseTo(9 + 0.55, 6);
  });

  it('未定義 tierId はエラー', () => {
    expect(() =>
      parseVenue({
        id: 'v', name: 'v', location: 'x', capacity: 100,
        floor: { shape: 'rect', width: 100, depth: 100 }, roofHeight: 20,
        tiers: [{ id: 't1', baseHeight: 3 }],
        stands: [{ id: 's', name: 's', blocks: [
          { id: 'B', origin: [0, 0, 0], facing: 0, rows: 1, seatsPerRow: 3, rowPitch: 0.8, seatPitch: 0.5, tierId: 'nope' },
        ] }],
        stagePatterns: [{
          id: 'p', type: 'end', label: 'p',
          stage: { origin: [0, 0, -40], width: 10, depth: 5, height: 1.5 },
          micCenter: [0, 1.5, -38], performerPresets: [{ id: 'c', label: 'C', pos: [0, 1.5, -38] }],
        }],
        dataMeta: { lastReviewed: '2026-07-21' },
      }),
    ).toThrow(/tierId/);
  });
});

describe('sectionColor の継承', () => {
  it('stand/layout の sectionColor がブロックへ下り、ブロック指定が優先される', () => {
    const v = parseVenue({
      id: 'v', name: 'v', location: 'x', capacity: 100,
      floor: { shape: 'rect', width: 100, depth: 100 }, roofHeight: 20,
      stands: [{ id: 's', name: 's', sectionColor: '#111', blocks: [
        { id: 'A', origin: [0, 0, 10], facing: 0, rows: 1, seatsPerRow: 3, rowPitch: 0.8, seatPitch: 0.5 },
        { id: 'B', origin: [3, 0, 10], facing: 0, rows: 1, seatsPerRow: 3, rowPitch: 0.8, seatPitch: 0.5, sectionColor: '#222' },
      ] }],
      arenaLayouts: [{ id: 'al', sectionColor: '#333', blocks: [
        { id: 'C', origin: [0, 0, -10], facing: 180, rows: 1, seatsPerRow: 3, rowPitch: 0.8, seatPitch: 0.5 },
      ] }],
      stagePatterns: [{
        id: 'p', type: 'end', label: 'p',
        stage: { origin: [0, 0, -40], width: 10, depth: 5, height: 1.5 },
        micCenter: [0, 1.5, -38], performerPresets: [{ id: 'c', label: 'C', pos: [0, 1.5, -38] }],
        arenaLayoutId: 'al',
      }],
      dataMeta: { lastReviewed: '2026-07-21' },
    });
    expect(v.stands[0].blocks[0].sectionColor).toBe('#111'); // 継承
    expect(v.stands[0].blocks[1].sectionColor).toBe('#222'); // 優先
    expect(v.arenaLayouts[0].blocks[0].sectionColor).toBe('#333'); // レイアウト継承
  });
});
