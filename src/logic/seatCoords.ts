import type { Block } from '@/data/schema/venue';
import { add, degToRad, type Vec3 } from './vec';

/**
 * 座席座標のパラメトリック算出（要件定義書 §4.3）。
 * 本プロダクトの中核価値。造形より座標の正確さを常に優先する。
 *
 * ── 座標系と方位の規約（コード内で明文化）────────────────────────────
 * ・原点はアリーナフロア中心、床面 y=0、単位はメートル。
 * ・facing は「座席が向く方向」を +z 軸基準の度数で表す。
 *     facing=0   → +z を向く   forward=(0,0,1)
 *     facing=180 → -z を向く   forward=(0,0,-1)
 *   forward = (sin(facing), 0, cos(facing))
 * ・行(row)は舞台と逆方向（forward の反対、= 後方）へ伸び、段差で上がる。
 *     rowDir = -forward
 * ・席(seat)は forward を上から見て「右回り90度」= 右方向へ伸びる。
 *     rightDir = (cos(facing), 0, -sin(facing))
 *   ※ facing=180 のとき rightDir=(-1,0,0)。「客席から舞台を見て左が -x」になる。
 * ・origin は 1列目・1番席の座席座標。
 * ────────────────────────────────────────────────────────────────
 */

export interface SeatRef {
  row: number; // 1-based
  seat: number; // 1-based
}

/** 1-based の seat 番号 → 中心を 0 とした横方向スロット位置(席ピッチ単位) を返す。 */
export function seatLateralSlot(
  seat: number,
  seatsPerRow: number,
  numbering: Block['seatNumbering'],
): number {
  const i = seat - 1; // 0-based
  const center = (seatsPerRow - 1) / 2;
  switch (numbering) {
    case 'ltr':
      // 1番が最も左(スロット 0) → 右へ増える。中心を 0 に平行移動。
      return i - center;
    case 'rtl':
      // 1番が最も右 → 左へ増える。
      return center - i;
    case 'center-out': {
      // 日本の会場に多い「中央振り分け」。
      // 中央から外側へ、奇数を右翼・偶数を左翼に割り当てる。
      // 奇数 1,3,5... → 右へ +0.5, +1.5, +2.5 ...（席は中心線の両脇に並ぶ）
      // 偶数 2,4,6... → 左へ -0.5, -1.5, -2.5 ...
      const step = Math.floor(i / 2); // 0,0,1,1,2,2,...
      const isRight = seat % 2 === 1; // 奇数=右
      const magnitude = step + 0.5;
      return isRight ? magnitude : -magnitude;
    }
  }
}

/** 直線ブロックの座席座標 */
function straightSeatPosition(block: Block, ref: SeatRef): Vec3 {
  const facingRad = degToRad(block.facing);
  const forward: Vec3 = [Math.sin(facingRad), 0, Math.cos(facingRad)];
  const rowDir: Vec3 = [-forward[0], 0, -forward[2]];
  const rightDir: Vec3 = [Math.cos(facingRad), 0, -Math.sin(facingRad)];

  const r = ref.row - 1;
  const lateral = seatLateralSlot(ref.seat, block.seatsPerRow, block.seatNumbering);

  const rowOffset: Vec3 = [
    rowDir[0] * r * block.rowPitch,
    r * block.riserPerRow,
    rowDir[2] * r * block.rowPitch,
  ];
  const seatOffset: Vec3 = [
    rightDir[0] * lateral * block.seatPitch,
    0,
    rightDir[2] * lateral * block.seatPitch,
  ];
  return add(add(block.origin, rowOffset), seatOffset);
}

/**
 * 湾曲ブロックの座席座標。
 * curve.radius を1列目(row=1)の半径とし、後方の列ほど半径が増える(外側)。
 * 席は arcStartDeg→arcEndDeg を等分し、角度(+z基準)で円周上に配置する。
 * y は origin.y + 段差。
 */
function curvedSeatPosition(block: Block, ref: SeatRef): Vec3 {
  const c = block.curve!;
  const r = ref.row - 1;
  const radius = c.radius + r * block.rowPitch;

  const lateralSlot = seatLateralSlot(ref.seat, block.seatsPerRow, block.seatNumbering);
  // スロットを角度に変換：席ピッチ(m) を1列目半径での弧長とみなし角度換算。
  const anglePerSeatDeg = ((block.seatPitch / c.radius) * 180) / Math.PI;
  const midDeg = (c.arcStartDeg + c.arcEndDeg) / 2;
  const angleDeg = midDeg + lateralSlot * anglePerSeatDeg;
  const angleRad = degToRad(angleDeg);

  const x = c.centerX + radius * Math.sin(angleRad);
  const z = c.centerZ + radius * Math.cos(angleRad);
  const y = block.origin[1] + r * block.riserPerRow;
  return [x, y, z];
}

/** ブロック + (列,席) → 座席座標(床面基準, y=座面高相当の origin.y からの積み上げ) */
export function seatPosition(block: Block, ref: SeatRef): Vec3 {
  return block.curve ? curvedSeatPosition(block, ref) : straightSeatPosition(block, ref);
}

/** ブロックの全座席座標を列挙（インスタンシング描画・レイキャスト用） */
export function allSeatPositions(block: Block): { ref: SeatRef; pos: Vec3 }[] {
  const out: { ref: SeatRef; pos: Vec3 }[] = [];
  for (let row = 1; row <= block.rows; row++) {
    for (let seat = 1; seat <= block.seatsPerRow; seat++) {
      out.push({ ref: { row, seat }, pos: seatPosition(block, { row, seat }) });
    }
  }
  return out;
}

/** ブロック中央（フォールバック視点用）の座席座標 */
export function blockCenterPosition(block: Block): Vec3 {
  const midRow = Math.ceil(block.rows / 2);
  const midSeat = Math.ceil(block.seatsPerRow / 2);
  return seatPosition(block, { row: midRow, seat: midSeat });
}

/** ブロックの総座席数 */
export function blockSeatCount(block: Block): number {
  return block.rows * block.seatsPerRow;
}
