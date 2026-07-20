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

/** 直線ブロックの座席座標。origin=1番席（§4.3）。 */
function straightSeatPosition(block: Block, ref: SeatRef): Vec3 {
  const facingRad = degToRad(block.facing);
  const forward: Vec3 = [Math.sin(facingRad), 0, Math.cos(facingRad)];
  const rowDir: Vec3 = [-forward[0], 0, -forward[2]];
  const rightDir: Vec3 = [Math.cos(facingRad), 0, -Math.sin(facingRad)];

  const r = ref.row - 1;
  const rel = seatRelIndex(ref.seat, block.seatsPerRow, block.seatNumbering);

  const rowOffset: Vec3 = [
    rowDir[0] * r * block.rowPitch,
    r * block.riserPerRow,
    rowDir[2] * r * block.rowPitch,
  ];
  const seatOffset: Vec3 = [
    rightDir[0] * rel * block.seatPitch,
    0,
    rightDir[2] * rel * block.seatPitch,
  ];
  return add(add(block.origin, rowOffset), seatOffset);
}

/**
 * 円弧の実効スパン（度）。0°跨ぎの短い弧を正しく扱うため、arcEnd-arcStart を
 * (-180, 180] に正規化する（意図的な反転弧も 180°未満なら符号として保持）。
 * ※1つの湾曲ブロックは 180°未満のスパンを想定。それ以上は複数ブロックに分割する。
 */
export function normalizedArcSpanDeg(arcStartDeg: number, arcEndDeg: number): number {
  const raw = arcEndDeg - arcStartDeg;
  return ((((raw + 180) % 360) + 360) % 360) - 180;
}

/**
 * 湾曲ブロックの座席座標。
 * 席は宣言された円弧 [arcStartDeg, arcEndDeg] 全体に等分配置する（arc端点を尊重）。
 * 物理スロット index を 0..N-1 とし、fraction = index/(N-1) で arcStart→arcEnd を補間。
 * 端点が 0°(360°) を跨ぐ場合も normalizedArcSpanDeg で短い弧側へ補間する。
 * どの端に1番席が来るかは seatNumbering（physicalIndex）で決まる。
 * radius は curve.radius を1列目とし、後方の列ほど rowPitch ぶん外側へ。
 *
 * ※湾曲ブロックでは x/z は curve(centerX/Z, radius, 弧) から決まり、origin[0]/origin[2] は
 *   使用しない。origin は y（座面高の基準）のみ意味を持つ（スキーマ/venue-authoring 参照）。
 */
function curvedSeatPosition(block: Block, ref: SeatRef): Vec3 {
  const c = block.curve!;
  const r = ref.row - 1;
  const radius = c.radius + r * block.rowPitch;

  const N = block.seatsPerRow;
  const idx = seatPhysicalIndex(ref.seat, N, block.seatNumbering);
  const fraction = N > 1 ? idx / (N - 1) : 0.5;
  const angleDeg = c.arcStartDeg + fraction * normalizedArcSpanDeg(c.arcStartDeg, c.arcEndDeg);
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
