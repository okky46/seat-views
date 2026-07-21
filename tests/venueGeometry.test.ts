import { describe, it, expect } from 'vitest';
import { parseVenue } from '@/data/schema/venue';
import { checkVenueGeometry, type Violation } from '@/logic/venueGeometry';

/**
 * 幾何検証の中核テスト（要件 v2.0 §4.7）。
 * 「意図的に干渉させたフィクスチャで検出できること」を検証する。
 */

/** 最小の会場を作るヘルパー。arenaBlocks / centerStage を差し替えて干渉を作る */
function makeVenue(opts: {
  arenaBlocks: unknown[];
  centerStageAt?: [number, number];
  stageOrigin?: [number, number, number];
  floor?: { shape: string; width: number; depth: number };
  landmarks?: unknown[];
}): ReturnType<typeof parseVenue> {
  return parseVenue({
    id: 'fixture',
    name: 'フィクスチャ',
    location: 'テスト',
    capacity: 1000,
    floor: opts.floor ?? { shape: 'rect', width: 200, depth: 200 },
    roofHeight: 20,
    landmarks: opts.landmarks ?? [],
    stands: [],
    stagePatterns: [
      {
        id: 'p1',
        type: 'end_with_runway',
        label: 'テスト',
        stage: { origin: opts.stageOrigin ?? [0, 0, -40], width: 20, depth: 10, height: 1.6 },
        // runway/centerStage は centerStageAt 指定時のみ付与（無関係な干渉を避ける）
        ...(opts.centerStageAt
          ? {
              runway: {
                path: [[0, -35], [0, -6]],
                width: 4,
                height: 1.6,
                centerStage: { at: opts.centerStageAt, width: 8, depth: 8 },
              },
            }
          : {}),
        micCenter: [0, 1.6, -38],
        performerPresets: [{ id: 'c', label: 'C', pos: [0, 1.6, -38] }],
        arenaLayoutId: 'a1',
      },
    ],
    arenaLayouts: [{ id: 'a1', blocks: opts.arenaBlocks }],
    dataMeta: { lastReviewed: '2026-07-21' },
  });
}

const arenaBlock = (over: Record<string, unknown>) => ({
  id: 'BLK',
  origin: [0, 0, -20],
  facing: 180,
  rows: 4,
  seatsPerRow: 10,
  rowPitch: 0.85,
  seatPitch: 0.5,
  riserPerRow: 0,
  seatNumbering: 'ltr',
  ...over,
});

const errors = (v: Violation[]) => v.filter((x) => x.severity === 'error');
const ofKind = (v: Violation[], k: Violation['kind']) => v.filter((x) => x.kind === k);

describe('checkVenueGeometry: 座席×センターステージ干渉', () => {
  it('センターステージに重なる座席を error で検出する', () => {
    // centerStage at (0,-6) 8×8 → x[-4,4], z[-10,-2]
    // ブロックを中央に置き、席がセンターステージ内に来るようにする
    const venue = makeVenue({
      centerStageAt: [0, -6],
      arenaBlocks: [
        arenaBlock({ id: 'C-L', origin: [-2, 0, -8], seatsPerRow: 6, rows: 4, seatNumbering: 'rtl' }),
      ],
    });
    const v = checkVenueGeometry(venue);
    const errs = errors(v);
    const ss = ofKind(errs, 'seat-structure').filter((x) => x.otherId === 'centerStage');
    expect(ss.length).toBeGreaterThan(0);
    expect(ss[0].blockId).toBe('C-L');
    expect(ss[0].at).toBeDefined();
  });

  it('十分な間隔を空ければ干渉もクリアランス違反も出ない', () => {
    // centerStage x[-4,4], z[-10,-2]。ブロックを x/z 両方で十分離す
    const venue = makeVenue({
      centerStageAt: [0, -6],
      arenaBlocks: [
        arenaBlock({ id: 'C-R', origin: [8, 0, -20], seatsPerRow: 6, rows: 4, seatNumbering: 'ltr' }),
      ],
    });
    const v = checkVenueGeometry(venue);
    expect(errors(v).length).toBe(0);
  });

  it('クリアランス不足（干渉はしないが近すぎる）を error で検出する', () => {
    // centerStage x[-4,4]。席をちょうど x=4.3 付近に置く（footprint幅0.25 → 縁4.05、隙間0.05<0.5）
    const venue = makeVenue({
      centerStageAt: [0, -6],
      arenaBlocks: [
        arenaBlock({ id: 'C-R', origin: [4.3, 0, -6], seatsPerRow: 1, rows: 1, seatNumbering: 'ltr' }),
      ],
    });
    const v = checkVenueGeometry(venue);
    const clr = ofKind(errors(v), 'clearance');
    expect(clr.length).toBeGreaterThan(0);
  });
});

describe('checkVenueGeometry: 外形内包', () => {
  it('フロア外形からはみ出すアリーナ座席を error で検出する', () => {
    // 小さな楕円フロアの外にブロックを置く
    const venue = makeVenue({
      floor: { shape: 'oval', width: 20, depth: 20 }, // 半径10
      arenaBlocks: [
        arenaBlock({ id: 'OUT', origin: [30, 0, 0], seatsPerRow: 4, rows: 2 }),
      ],
    });
    const v = checkVenueGeometry(venue);
    const cont = ofKind(errors(v), 'containment');
    expect(cont.length).toBeGreaterThan(0);
    expect(cont[0].blockId).toBe('OUT');
  });
});

describe('checkVenueGeometry: ブロック同士の重なり', () => {
  it('重なる2アリーナブロックを error で検出する', () => {
    const venue = makeVenue({
      arenaBlocks: [
        arenaBlock({ id: 'X', origin: [0, 0, -20], seatsPerRow: 10, rows: 6 }),
        arenaBlock({ id: 'Y', origin: [0, 0, -19], seatsPerRow: 10, rows: 6 }), // ほぼ同位置
      ],
    });
    const v = checkVenueGeometry(venue);
    const ov = ofKind(errors(v), 'block-overlap');
    expect(ov.length).toBeGreaterThan(0);
  });

  it('隣接する（重ならない）ブロックは error にならない', () => {
    const venue = makeVenue({
      arenaBlocks: [
        arenaBlock({ id: 'X', origin: [0, 0, -20], seatsPerRow: 10, rows: 4 }),
        // X は z[-20,-17.45]。Y を z=-14 から並べれば重ならない
        arenaBlock({ id: 'Y', origin: [0, 0, -14], seatsPerRow: 10, rows: 4 }),
      ],
    });
    const v = checkVenueGeometry(venue);
    expect(ofKind(errors(v), 'block-overlap').length).toBe(0);
  });
});

describe('checkVenueGeometry: landmark は info（CIを止めない）', () => {
  it('landmark と干渉しても error にはならず info で報告される', () => {
    const venue = makeVenue({
      arenaBlocks: [arenaBlock({ id: 'BLK', origin: [12, 0, -20], rows: 2, seatsPerRow: 4 })],
      landmarks: [
        { id: 'pa', kind: 'pa', pos: [11, 0.5, -20], size: [6, 2, 3] }, // 座席と重なる位置
      ],
    });
    const v = checkVenueGeometry(venue);
    expect(ofKind(errors(v), 'seat-structure').length).toBe(0);
    const info = v.filter((x) => x.severity === 'info' && x.otherId === 'landmark:pa');
    expect(info.length).toBeGreaterThan(0);
  });
});
