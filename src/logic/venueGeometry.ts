/**
 * 会場データの幾何干渉検証（要件定義書 v2.0 §4.7 / FR-13 受け入れ基準2）。
 *
 * 純粋関数。venue（+設定）を入力に、以下の4種の違反を座標付きで列挙する：
 *  1. seat-structure : 座席フットプリント × ステージ/花道/センターステージ/landmark の XZ干渉
 *  2. containment    : 座席フットプリントがフロア／建物外形の内側にあること
 *  3. block-overlap  : ブロック同士の XZ重なり（同一tier垂直帯のみ）
 *  4. clearance      : 座席とステージ構造物の間に最低クリアランス
 *
 * scripts/validate-data.ts から呼ぶ。three 非依存。
 */
import type { Block, Venue, StagePattern } from '@/data/schema/venue';
import { allSeatPositions, seatFrame } from './seatCoords';
import type { Vec3 } from './vec';
import {
  axisRect,
  orientedRect,
  overlapDepth,
  convexHull,
  bbox,
  aabbOverlap,
  pointInFloor,
  type P2,
  type Poly2,
  type FloorShape,
} from './geometry2d';
import { geometryConfig, type GeometryConfig } from '@/config/geometry';

export type ViolationKind = 'seat-structure' | 'containment' | 'block-overlap' | 'clearance';
export type Severity = 'error' | 'info';

export interface Violation {
  kind: ViolationKind;
  severity: Severity;
  patternId?: string;
  blockId: string;
  /** 相手（構造物id / 相手ブロックid / フロア外形名） */
  otherId?: string;
  seat?: { row: number; seat: number };
  /** 代表座標（座席位置など） */
  at?: Vec3;
  /** 貫入深さ or はみ出し量(m) */
  amount?: number;
  message: string;
}

/** y方向レンジ [min,max] が重なるか（tol 以上重なる場合 true） */
function yOverlap(aMin: number, aMax: number, bMin: number, bMax: number, tol = 0): boolean {
  return Math.min(aMax, bMax) - Math.max(aMin, bMin) > tol;
}

interface Obstacle {
  id: string;
  poly: Poly2;
  bb: [number, number, number, number];
  yMin: number;
  yMax: number;
  /** クリアランス検査対象か（ステージ構造物=true / landmark=false） */
  clearance: boolean;
  /**
   * 干渉の重大度。
   * 'surface' = 演者が乗るステージ面（ステージ/花道/センターステージ）→ 座席めり込みは致命 error。
   * 'landmark'= 概略配置の構造物マーカー（ビジョン/PA卓/照明タワー/柱）→ 近接は info。
   */
  severity: Severity;
}

/** ステージパターン + landmarks から障害物リストを作る */
function buildObstacles(venue: Venue, pattern: StagePattern): Obstacle[] {
  const obs: Obstacle[] = [];
  const s = pattern.stage;
  {
    const poly = axisRect(s.origin[0], s.origin[2], s.width, s.depth);
    obs.push({
      id: `stage:${pattern.id}`,
      poly,
      bb: bbox(poly),
      yMin: 0,
      yMax: s.height,
      clearance: true,
      severity: 'error',
    });
  }
  if (pattern.runway) {
    const { path, width, height } = pattern.runway;
    for (let i = 0; i < path.length - 1; i++) {
      const [x1, z1] = path[i];
      const [x2, z2] = path[i + 1];
      const cx = (x1 + x2) / 2;
      const cz = (z1 + z2) / 2;
      const len = Math.hypot(x2 - x1, z2 - z1);
      const isZ = Math.abs(z2 - z1) >= Math.abs(x2 - x1);
      const poly = isZ ? axisRect(cx, cz, width, len) : axisRect(cx, cz, len, width);
      obs.push({
        id: `runway#${i}`,
        poly,
        bb: bbox(poly),
        yMin: 0,
        yMax: height,
        clearance: true,
        severity: 'error',
      });
    }
    if (pattern.runway.centerStage) {
      const cs = pattern.runway.centerStage;
      const poly = axisRect(cs.at[0], cs.at[1], cs.width, cs.depth);
      obs.push({
        id: 'centerStage',
        poly,
        bb: bbox(poly),
        yMin: 0,
        yMax: pattern.runway.height,
        clearance: true,
        severity: 'error',
      });
    }
  }
  for (const lm of venue.landmarks) {
    const poly = axisRect(lm.pos[0], lm.pos[2], lm.size[0], lm.size[2]);
    obs.push({
      id: `landmark:${lm.id}`,
      poly,
      bb: bbox(poly),
      yMin: lm.pos[1] - lm.size[1] / 2,
      yMax: lm.pos[1] + lm.size[1] / 2,
      clearance: false,
      severity: 'info',
    });
  }
  return obs;
}

interface BlockFootprints {
  blockId: string;
  /** 各座席のフットプリント矩形 */
  seats: { ref: { row: number; seat: number }; pos: Vec3; poly: Poly2 }[];
  /** ブロック輪郭（全フットプリント角の凸包） */
  hull: Poly2;
  hullBB: [number, number, number, number];
  yMin: number;
  yMax: number;
}

function buildBlockFootprints(block: Block, cfg: GeometryConfig): BlockFootprints {
  const halfW = (cfg.seatFootprint.width ?? block.seatPitch) / 2;
  const halfD = cfg.seatFootprint.depth / 2;
  const seats: BlockFootprints['seats'] = [];
  const corners: P2[] = [];
  let yMin = Infinity;
  let yMax = -Infinity;
  for (const { row, seat } of allSeatPositions(block).map((s) => s.ref)) {
    const fr = seatFrame(block, { row, seat });
    const poly = orientedRect(fr.pos[0], fr.pos[2], fr.rightXZ, fr.forwardXZ, halfW, halfD);
    seats.push({ ref: { row, seat }, pos: fr.pos, poly });
    for (const c of poly) corners.push(c);
    if (fr.pos[1] < yMin) yMin = fr.pos[1];
    if (fr.pos[1] > yMax) yMax = fr.pos[1];
  }
  const hull = convexHull(corners);
  return { blockId: block.id, seats, hull, hullBB: bbox(hull), yMin, yMax };
}

interface CheckedBlock {
  block: Block;
  area: 'stand' | 'arena';
  fp: BlockFootprints;
}

/**
 * 1会場の全パターンについて幾何検証を実行し、違反を列挙する。
 * スタンド由来の検査（内包・スタンド間重なり）はパターン非依存なので一度だけ行う。
 */
export function checkVenueGeometry(
  venue: Venue,
  cfg: GeometryConfig = geometryConfig,
): Violation[] {
  const violations: Violation[] = [];
  const clearance = cfg.seatClearance;
  const bodyH = cfg.seatBodyHeight;

  // スタンドのフットプリント（パターン非依存）
  const standBlocks: CheckedBlock[] = venue.stands.flatMap((stand) =>
    stand.blocks.map((block) => ({ block, area: 'stand' as const, fp: buildBlockFootprints(block, cfg) })),
  );

  const floor = venue.floor;
  const floorShape = floor.shape as FloorShape;

  // ── 2. 内包チェック（スタンド：既定 info。アリーナ：後段でパターンごとに error）──
  for (const cb of standBlocks) {
    checkContainment(cb, floorShape, floor.width, floor.depth, cfg, undefined, violations, !cfg.containment.enforceStands);
  }

  // ── 3. スタンド同士の重なり（パターン非依存。一度だけ）──
  checkBlockOverlaps(standBlocks, cfg, undefined, violations);

  // パターンごと
  for (const pattern of venue.stagePatterns) {
    const obstacles = buildObstacles(venue, pattern);

    // このパターンのアリーナブロック
    const arenaBlocks: CheckedBlock[] = [];
    if (pattern.arenaLayoutId) {
      const layout = venue.arenaLayouts.find((a) => a.id === pattern.arenaLayoutId);
      if (layout) {
        for (const block of layout.blocks) {
          arenaBlocks.push({ block, area: 'arena', fp: buildBlockFootprints(block, cfg) });
        }
      }
    }

    // 1 & 4. 座席×構造物 干渉／クリアランス（全ブロック＝スタンド+アリーナ）
    for (const cb of [...standBlocks, ...arenaBlocks]) {
      checkSeatStructure(cb, obstacles, clearance, bodyH, pattern.id, violations);
    }

    // 2. アリーナブロックの内包（error）
    for (const cb of arenaBlocks) {
      checkContainment(cb, floorShape, floor.width, floor.depth, cfg, pattern.id, violations, false);
    }

    // 3. アリーナ内・アリーナ×スタンドの重なり
    checkBlockOverlaps(arenaBlocks, cfg, pattern.id, violations);
    checkArenaVsStandOverlaps(arenaBlocks, standBlocks, cfg, pattern.id, violations);
  }

  return violations;
}

function checkSeatStructure(
  cb: CheckedBlock,
  obstacles: Obstacle[],
  clearance: number,
  bodyH: number,
  patternId: string,
  out: Violation[],
): void {
  for (const obs of obstacles) {
    // 垂直ゲート：座席縦占有 [yMin, yMax+bodyH] と障害物 y レンジが重ならなければスキップ
    if (!yOverlap(cb.fp.yMin, cb.fp.yMax + bodyH, obs.yMin, obs.yMax)) continue;
    // ブロードフェーズ：ブロック輪郭と障害物 AABB（クリアランス分拡張）
    if (!aabbOverlap(cb.fp.hullBB, obs.bb, clearance + 0.5)) continue;

    const blockId = cb.block.id;
    for (const s of cb.fp.seats) {
      const raw = overlapDepth(s.poly, obs.poly);
      if (raw > 1e-6) {
        out.push({
          kind: 'seat-structure',
          severity: obs.severity,
          patternId,
          blockId,
          otherId: obs.id,
          seat: s.ref,
          at: s.pos,
          amount: raw,
          message:
            `座席(${blockId} 列${s.ref.row}席${s.ref.seat}, xz=[${s.pos[0].toFixed(2)},${s.pos[2].toFixed(2)}]) が ` +
            `${obs.id} と干渉（貫入${raw.toFixed(2)}m）`,
        });
        continue;
      }
      if (obs.clearance) {
        const inflated = inflatePoly(obs.poly, clearance);
        if (overlapDepth(s.poly, inflated) > 1e-6) {
          out.push({
            kind: 'clearance',
            severity: obs.severity,
            patternId,
            blockId,
            otherId: obs.id,
            seat: s.ref,
            at: s.pos,
            message:
              `座席(${blockId} 列${s.ref.row}席${s.ref.seat}, xz=[${s.pos[0].toFixed(2)},${s.pos[2].toFixed(2)}]) が ` +
              `${obs.id} に近すぎる（クリアランス${clearance}m未満）`,
          });
        }
      }
    }
  }
}

/** 軸並行に近い矩形前提で、各頂点を中心から外側へ膨らませる簡易インフレート */
function inflatePoly(poly: Poly2, amount: number): Poly2 {
  const [minX, minZ, maxX, maxZ] = bbox(poly);
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  return axisRect(cx, cz, maxX - minX + 2 * amount, maxZ - minZ + 2 * amount);
}

function checkContainment(
  cb: CheckedBlock,
  shape: FloorShape,
  w: number,
  d: number,
  cfg: GeometryConfig,
  patternId: string | undefined,
  out: Violation[],
  asInfo: boolean,
): void {
  const blockId = cb.block.id;
  const tol = cfg.containment.floorTolerance;
  let worst = 0;
  let worstSeat: BlockFootprints['seats'][number] | null = null;
  for (const s of cb.fp.seats) {
    for (const c of s.poly) {
      if (!pointInFloor(c[0], c[1], shape, w, d, tol)) {
        // はみ出し量の目安（外形の対角スケールで正規化した距離ではなく、単純な床外距離近似）
        const over = outsideAmount(c[0], c[1], shape, w, d);
        if (over > worst) {
          worst = over;
          worstSeat = s;
        }
      }
    }
  }
  if (worstSeat) {
    out.push({
      kind: 'containment',
      severity: asInfo ? 'info' : 'error',
      patternId,
      blockId,
      otherId: `floor:${shape}`,
      seat: worstSeat.ref,
      at: worstSeat.pos,
      amount: worst,
      message:
        `座席(${blockId} 列${worstSeat.ref.row}席${worstSeat.ref.seat}, xz=[${worstSeat.pos[0].toFixed(2)},${worstSeat.pos[2].toFixed(2)}]) が ` +
        `フロア外形(${shape} ${w}×${d}) からはみ出し（約${worst.toFixed(2)}m）` +
        (asInfo ? ' ※スタンドは建物外周まで張り出すため参考情報' : ''),
    });
  }
}

/** 外形からのはみ出し量の近似(m) */
function outsideAmount(x: number, z: number, shape: FloorShape, w: number, d: number): number {
  const hw = w / 2;
  const hd = d / 2;
  switch (shape) {
    case 'rect':
    case 'fan':
      return Math.max(0, Math.abs(x) - hw, Math.abs(z) - hd);
    case 'oval': {
      const r = Math.hypot(x / hw, z / hd);
      return r <= 1 ? 0 : (r - 1) * Math.min(hw, hd);
    }
    case 'octagon': {
      const a = Math.max(0, Math.abs(x) - hw, Math.abs(z) - hd);
      const diag = (Math.abs(x) / hw + Math.abs(z) / hd - Math.SQRT2) * (Math.min(hw, hd) / Math.SQRT2);
      return Math.max(a, diag > 0 ? diag : 0);
    }
  }
}

function checkBlockOverlaps(
  blocks: CheckedBlock[],
  cfg: GeometryConfig,
  patternId: string | undefined,
  out: Violation[],
): void {
  for (let i = 0; i < blocks.length; i++) {
    for (let j = i + 1; j < blocks.length; j++) {
      reportBlockOverlap(blocks[i], blocks[j], cfg, patternId, out);
    }
  }
}

function checkArenaVsStandOverlaps(
  arena: CheckedBlock[],
  stands: CheckedBlock[],
  cfg: GeometryConfig,
  patternId: string | undefined,
  out: Violation[],
): void {
  for (const a of arena) {
    for (const s of stands) {
      reportBlockOverlap(a, s, cfg, patternId, out);
    }
  }
}

function reportBlockOverlap(
  a: CheckedBlock,
  b: CheckedBlock,
  cfg: GeometryConfig,
  patternId: string | undefined,
  out: Violation[],
): void {
  // 別tier（垂直方向に tol を超えて離れている）ならスキップ。
  // フラットなブロック（yMin==yMax）同士は overlap=0 なので、負の許容 -tol で「同tier」と扱う。
  if (!yOverlap(a.fp.yMin, a.fp.yMax, b.fp.yMin, b.fp.yMax, -cfg.blockTierVerticalTolerance)) return;
  if (!aabbOverlap(a.fp.hullBB, b.fp.hullBB)) return;
  const depth = overlapDepth(a.fp.hull, b.fp.hull);
  if (depth <= cfg.blockOverlapInfoDepth) return;
  // アリーナ同士の重なりのみ error。スタンドが絡む重なりは会場作り直し(R4)で対処する対象として info。
  const bothArena = a.area === 'arena' && b.area === 'arena';
  const severity: Severity =
    bothArena && depth > cfg.blockOverlapErrorDepth ? 'error' : 'info';
  out.push({
    kind: 'block-overlap',
    severity,
    patternId,
    blockId: a.block.id,
    otherId: b.block.id,
    amount: depth,
    message: `ブロック ${a.block.id} と ${b.block.id} が重なる（貫入${depth.toFixed(2)}m）`,
  });
}
