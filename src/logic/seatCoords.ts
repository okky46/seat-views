import type { Block } from '@/data/schema/venue';
import { add, arcSweepDeg, degToRad, type Vec3 } from './vec';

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
 * ・origin は §4.3 の式のとおり「1列目・1番席」の座席座標。
 *     直線: 座席位置 = origin + rowDir×(row-1)×rowPitch + rightDir×rel(seat)×seatPitch
 *            （rel(1)=0 なので seat=1 は origin に一致）
 *   付番規則 seatNumbering は「1番席から見た相対位置」を吸収する（下記 seatRelIndex）。
 * ────────────────────────────────────────────────────────────────
 */

export interface SeatRef {
  row: number; // 1-based
  seat: number; // 1-based
}

/**
 * その列の席数。台形ブロック（seatsPerRowByRow）なら列ごとの値、なければ一定の seatsPerRow。
 * 座席座標・付番・列挙・席数の単一の情報源。
 */
export function seatsInRow(block: Block, row: number): number {
  const byRow = block.seatsPerRowByRow;
  if (byRow && row >= 1 && row <= byRow.length) return byRow[row - 1];
  return block.seatsPerRow;
}

/**
 * ブロック内通路（aisle）による横方向の追加オフセット(m)。
 * 物理スロット physIndex までに通過する通路本数 × aisleWidth。直線ブロックのみ。
 */
function aisleShiftAt(block: Block, physIndex: number): number {
  const aisles = block.aisles;
  if (!aisles || aisles.length === 0) return 0;
  let count = 0;
  for (const a of aisles) if (physIndex >= a) count++;
  return count * block.aisleWidth;
}

/**
 * 物理スロット index（0..N-1）を返す。origin から rightDir 方向に並ぶ物理的な席位置。
 * 付番規則ごとに「席番号 → 物理スロット」を対応づける。
 * ・ltr        : 1番=物理0（origin側の端）→ 昇順に右へ
 * ・rtl        : 1番=物理N-1（反対端）→ 番号が増えると origin 側へ
 * ・center-out : 中央振り分け。奇数を中心の片翼、偶数をもう片翼に、中央から外側へ
 */
export function seatPhysicalIndex(
  seat: number,
  seatsPerRow: number,
  numbering: Block['seatNumbering'],
): number {
  const N = seatsPerRow;
  switch (numbering) {
    case 'ltr':
      return seat - 1;
    case 'rtl':
      return N - seat;
    case 'center-out': {
      // 奇数 1,3,5.. は +(seat-1)/2、偶数 2,4,6.. は -(seat/2) を中央スロットに加える
      const rel = seat % 2 === 1 ? (seat - 1) / 2 : -(seat / 2);
      return Math.floor(N / 2) + rel;
    }
  }
}

/**
 * 直線ブロック用：1番席(origin)を基準にした横方向の相対 index（席ピッチ単位）。
 * rel(seat) = physicalIndex(seat) - physicalIndex(1)。rel(1)=0。
 */
export function seatRelIndex(
  seat: number,
  seatsPerRow: number,
  numbering: Block['seatNumbering'],
): number {
  return (
    seatPhysicalIndex(seat, seatsPerRow, numbering) -
    seatPhysicalIndex(1, seatsPerRow, numbering)
  );
}

/** 直線ブロックの座席座標。origin=1番席（§4.3）。台形(列可変)・通路(aisle)対応。 */
function straightSeatPosition(block: Block, ref: SeatRef): Vec3 {
  const facingRad = degToRad(block.facing);
  const forward: Vec3 = [Math.sin(facingRad), 0, Math.cos(facingRad)];
  const rowDir: Vec3 = [-forward[0], 0, -forward[2]];
  const rightDir: Vec3 = [Math.cos(facingRad), 0, -Math.sin(facingRad)];

  const r = ref.row - 1;
  const N = seatsInRow(block, ref.row);
  const physSelf = seatPhysicalIndex(ref.seat, N, block.seatNumbering);
  const phys1 = seatPhysicalIndex(1, N, block.seatNumbering);
  // 1番席(origin)基準の横方向位置。通路は物理スロット順の隙間として加算（席番号は連続）
  const lateral =
    (physSelf - phys1) * block.seatPitch + (aisleShiftAt(block, physSelf) - aisleShiftAt(block, phys1));

  const rowOffset: Vec3 = [
    rowDir[0] * r * block.rowPitch,
    r * block.riserPerRow,
    rowDir[2] * r * block.rowPitch,
  ];
  const seatOffset: Vec3 = [rightDir[0] * lateral, 0, rightDir[2] * lateral];
  return add(add(block.origin, rowOffset), seatOffset);
}

/**
 * 湾曲ブロックの座席座標。
 * 席は宣言された円弧 [arcStartDeg, arcEndDeg] 全体に等分配置する（arc端点を尊重）。
 * 物理スロット index を 0..N-1 とし、fraction = index/(N-1) で arcStart→(+方向)→arcEnd を補間。
 * スイープは arcSweepDeg（[0,360) の +方向）で解釈し、0°(360°)跨ぎも自然に扱う。
 * どの端に1番席が来るかは seatNumbering（physicalIndex）で決まる。
 * 有効スパン（0<sweep<180）はスキーマ(CurveSchema)で検証済み。
 * radius は curve.radius を1列目とし、後方の列ほど rowPitch ぶん外側へ。
 *
 * ※湾曲ブロックでは x/z は curve(centerX/Z, radius, 弧) から決まり、origin[0]/origin[2] は
 *   使用しない。origin は y（座面高の基準）のみ意味を持つ（スキーマ/venue-authoring 参照）。
 */
function curvedSeatPosition(block: Block, ref: SeatRef): Vec3 {
  const c = block.curve!;
  const r = ref.row - 1;
  const radius = c.radius + r * block.rowPitch;

  const N = seatsInRow(block, ref.row);
  const idx = seatPhysicalIndex(ref.seat, N, block.seatNumbering);
  const fraction = N > 1 ? idx / (N - 1) : 0.5;
  const angleDeg = c.arcStartDeg + fraction * arcSweepDeg(c.arcStartDeg, c.arcEndDeg);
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

/**
 * 座席の向き（XZ平面）。フットプリント矩形の生成に使う（幾何干渉検証用）。
 * rightXZ = 隣席方向、forwardXZ = 座席が向く方向（前方）。いずれも単位ベクトル。
 * 直線ブロックは facing、湾曲ブロックはその席の円弧角から半径方向で決める。
 */
export interface SeatFrameXZ {
  pos: Vec3;
  rightXZ: [number, number];
  forwardXZ: [number, number];
}

export function seatFrame(block: Block, ref: SeatRef): SeatFrameXZ {
  const pos = seatPosition(block, ref);
  if (block.curve) {
    const c = block.curve;
    const N = seatsInRow(block, ref.row);
    const idx = seatPhysicalIndex(ref.seat, N, block.seatNumbering);
    const fraction = N > 1 ? idx / (N - 1) : 0.5;
    const angleRad = degToRad(c.arcStartDeg + fraction * arcSweepDeg(c.arcStartDeg, c.arcEndDeg));
    // 半径方向 outward=(sinθ,cosθ)。座席は内側(中心)を向く→forward=-outward。right=接線方向
    return {
      pos,
      rightXZ: [Math.cos(angleRad), -Math.sin(angleRad)],
      forwardXZ: [-Math.sin(angleRad), -Math.cos(angleRad)],
    };
  }
  const f = degToRad(block.facing);
  return {
    pos,
    rightXZ: [Math.cos(f), -Math.sin(f)],
    forwardXZ: [Math.sin(f), Math.cos(f)],
  };
}

/** ブロックの全座席座標を列挙（インスタンシング描画・レイキャスト用） */
export function allSeatPositions(block: Block): { ref: SeatRef; pos: Vec3 }[] {
  const out: { ref: SeatRef; pos: Vec3 }[] = [];
  for (let row = 1; row <= block.rows; row++) {
    const n = seatsInRow(block, row);
    for (let seat = 1; seat <= n; seat++) {
      out.push({ ref: { row, seat }, pos: seatPosition(block, { row, seat }) });
    }
  }
  return out;
}

/** ブロック中央（フォールバック視点用）の座席座標 */
export function blockCenterPosition(block: Block): Vec3 {
  const midRow = Math.ceil(block.rows / 2);
  const midSeat = Math.ceil(seatsInRow(block, midRow) / 2);
  return seatPosition(block, { row: midRow, seat: midSeat });
}

/** ブロックの総座席数（台形は列ごとの合計） */
export function blockSeatCount(block: Block): number {
  if (block.seatsPerRowByRow) return block.seatsPerRowByRow.reduce((a, b) => a + b, 0);
  return block.rows * block.seatsPerRow;
}
