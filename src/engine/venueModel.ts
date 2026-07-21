import type { Venue, Block, StagePattern } from '@/data/schema/venue';
import {
  allSeatPositions,
  seatPosition,
  blockCenterPosition,
  seatsInRow,
  seatFrame,
} from '@/logic/seatCoords';
import { degToRad, type Vec3 } from '@/logic/vec';
import { computeOrientedBox, type OrientedBox } from './orientedBox';

/**
 * venue JSON → 描画用モデル（要件 §4.1 パラメトリック方式）。
 * ここに会場固有の値をハードコードしない。すべて Venue から導出する。
 */

export type AreaKind = 'stand' | 'arena';

export interface BlockModel {
  id: string;
  /** UI表示名（スタンドは "スタンド名 / ブロックid"、アリーナは "アリーナ id"） */
  displayName: string;
  area: AreaKind;
  standId?: string;
  /** 俯瞰ブロック選択モード用の鮮やかな色 */
  color: string;
  /** 座席の実色（リアル表示用。FR-13）。未指定ならエンジンが color にフォールバック */
  sectionColor: string;
  rows: number;
  /** UI上限目安（台形は最大列の席数） */
  seatsPerRow: number;
  seatNumbering: Block['seatNumbering'];
  /** 座席中心座標（インスタンシング描画用） */
  seats: Vec3[];
  /** 各座席の向き（yawラジアン, +z基準）。座席メッシュ(背もたれ)の向き付け用 */
  seatYaws: number[];
  seatCount: number;
  /** タップ判定・ハイライト用の直方体 */
  box: OrientedBox;
  /** フローティングラベル位置（箱の上） */
  labelPos: Vec3;
  /** ブロック中央の座席目線（フォールバック視点） */
  centerSeat: Vec3;
  raw: Block;
}

export interface StageModel {
  center: Vec3;
  size: [number, number, number];
  runwaySegments: { center: Vec3; size: [number, number, number] }[];
  centerStage?: { center: Vec3; size: [number, number, number] };
  micCenter: Vec3;
  stageFrontCenter: Vec3;
}

export interface VenueModel {
  venue: Venue;
  pattern: StagePattern;
  standBlocks: BlockModel[];
  arenaBlocks: BlockModel[];
  stage: StageModel;
  /** 主要距離基準点（FR-06） */
  referencePoints: Record<string, Vec3>;
  generatedSeatCount: number;
}

const FALLBACK_COLORS = [
  '#ff4d8d', '#22d3ee', '#a3e635', '#facc15', '#c084fc',
  '#38bdf8', '#fb7185', '#34d399', '#f59e0b', '#818cf8',
];

function blockYaw(block: Block): number {
  if (block.curve) {
    const mid = (block.curve.arcStartDeg + block.curve.arcEndDeg) / 2;
    return degToRad(mid);
  }
  return degToRad(block.facing);
}

function buildBlockModel(
  block: Block,
  area: AreaKind,
  displayName: string,
  colorIndex: number,
  standId?: string,
): BlockModel {
  const seatData = allSeatPositions(block);
  const seats = seatData.map((s) => s.pos);
  const seatYaws = seatData.map((s) => {
    const f = seatFrame(block, s.ref);
    return Math.atan2(f.forwardXZ[0], f.forwardXZ[1]); // +z基準のyaw
  });
  const yaw = blockYaw(block);
  const box = computeOrientedBox(seats, yaw);
  const color = block.color ?? FALLBACK_COLORS[colorIndex % FALLBACK_COLORS.length];
  const sectionColor = block.sectionColor ?? color;
  const labelPos: Vec3 = [box.center[0], box.center[1] + box.size[1] / 2 + 2.5, box.center[2]];
  const maxSeats = block.seatsPerRowByRow
    ? Math.max(...block.seatsPerRowByRow)
    : block.seatsPerRow;
  return {
    id: block.id,
    displayName,
    area,
    standId,
    color,
    sectionColor,
    rows: block.rows,
    seatsPerRow: maxSeats,
    seatNumbering: block.seatNumbering,
    seats,
    seatYaws,
    seatCount: seats.length,
    box,
    labelPos,
    centerSeat: blockCenterPosition(block),
    raw: block,
  };
}

function buildStageModel(pattern: StagePattern): StageModel {
  const s = pattern.stage;
  const center: Vec3 = [s.origin[0], s.height / 2, s.origin[2]];
  const size: [number, number, number] = [s.width, s.height, s.depth];

  const runwaySegments: StageModel['runwaySegments'] = [];
  if (pattern.runway) {
    const { path, width, height } = pattern.runway;
    for (let i = 0; i < path.length - 1; i++) {
      const [x1, z1] = path[i];
      const [x2, z2] = path[i + 1];
      const cx = (x1 + x2) / 2;
      const cz = (z1 + z2) / 2;
      const len = Math.hypot(x2 - x1, z2 - z1);
      // 直線セグメント（軸並行を前提。斜め花道は将来対応）
      const isZ = Math.abs(z2 - z1) >= Math.abs(x2 - x1);
      runwaySegments.push({
        center: [cx, height / 2, cz],
        size: isZ ? [width, height, len] : [len, height, width],
      });
    }
  }

  let centerStage: StageModel['centerStage'];
  if (pattern.runway?.centerStage) {
    const cs = pattern.runway.centerStage;
    centerStage = {
      center: [cs.at[0], pattern.runway.height / 2, cs.at[1]],
      size: [cs.width, pattern.runway.height, cs.depth],
    };
  }

  // ステージ最前端（センター）: stage の +z 側 or -z 側のうち原点(客席)に近い方を採用。
  // 一般に客席は原点側に広がるため、原点に近い辺を前端とする。
  const frontZ = s.origin[2] + (s.origin[2] < 0 ? s.depth / 2 : -s.depth / 2);
  const stageFrontCenter: Vec3 = [s.origin[0], s.height, frontZ];

  return {
    center,
    size,
    runwaySegments,
    centerStage,
    micCenter: pattern.micCenter,
    stageFrontCenter,
  };
}

export function resolvePattern(venue: Venue, patternId?: string): StagePattern {
  if (patternId) {
    const found = venue.stagePatterns.find((p) => p.id === patternId);
    if (found) return found;
  }
  if (venue.defaultStagePatternId) {
    const def = venue.stagePatterns.find((p) => p.id === venue.defaultStagePatternId);
    if (def) return def;
  }
  return venue.stagePatterns[0];
}

/** 会場 + 選択パターン → 描画モデル */
export function buildVenueModel(venue: Venue, patternId?: string): VenueModel {
  const pattern = resolvePattern(venue, patternId);

  let colorIndex = 0;
  const standBlocks: BlockModel[] = [];
  for (const stand of venue.stands) {
    for (const block of stand.blocks) {
      standBlocks.push(
        buildBlockModel(block, 'stand', `${stand.name} ${block.id}`, colorIndex++, stand.id),
      );
    }
  }

  const arenaBlocks: BlockModel[] = [];
  if (pattern.arenaLayoutId) {
    const layout = venue.arenaLayouts.find((a) => a.id === pattern.arenaLayoutId);
    if (layout) {
      for (const block of layout.blocks) {
        arenaBlocks.push(
          buildBlockModel(block, 'arena', `アリーナ ${block.id}`, colorIndex++),
        );
      }
    }
  }

  const stage = buildStageModel(pattern);

  const referencePoints: Record<string, Vec3> = {
    micCenter: stage.micCenter,
    stageFront: stage.stageFrontCenter,
  };
  if (stage.centerStage) referencePoints.centerStage = stage.centerStage.center;
  if (pattern.runway) {
    const tip = pattern.runway.path[pattern.runway.path.length - 1];
    referencePoints.runwayTip = [tip[0], pattern.runway.height, tip[1]];
  }

  const generatedSeatCount =
    standBlocks.reduce((a, b) => a + b.seatCount, 0) +
    arenaBlocks.reduce((a, b) => a + b.seatCount, 0);

  return {
    venue,
    pattern,
    standBlocks,
    arenaBlocks,
    stage,
    referencePoints,
    generatedSeatCount,
  };
}

/** area/block/row/seat から座席の目線位置（存在しなければ null） */
export function findSeat(
  model: VenueModel,
  area: AreaKind,
  blockId: string,
  row: number,
  seat: number,
): { pos: Vec3; block: BlockModel } | null {
  const blocks = area === 'arena' ? model.arenaBlocks : model.standBlocks;
  const block = blocks.find((b) => b.id === blockId);
  if (!block) return null;
  if (row < 1 || row > block.rows || seat < 1 || seat > seatsInRow(block.raw, row)) return null;
  return { pos: seatPosition(block.raw, { row, seat }), block };
}

export { seatPosition };
