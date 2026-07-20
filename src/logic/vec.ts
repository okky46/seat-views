/** 依存フリーの最小ベクトル演算（logic は three に依存しない純粋関数群） */
export type Vec3 = readonly [number, number, number];

export const degToRad = (d: number): number => (d * Math.PI) / 180;
export const radToDeg = (r: number): number => (r * 180) / Math.PI;

/**
 * 円弧のスイープ量（度, [0,360)）。arcStart から arcEnd へ +方向(CCW)に回る量。
 * 0°(360°) 跨ぎも自然に扱える（例: 350→10 は 20）。
 *
 * 契約: 弧は常に +方向(CCW)昇順で書く。席の並び向き（どちら端が1番か）は seatNumbering が
 * 担うため、端点を逆順にする必要はない。逆順(例 120→60)は補角の長い弧(300°)と解釈され、
 * isValidCurveSpan/CurveSchema で拒否される（意図した60°弧は 60→120 と書く）。
 */
export const arcSweepDeg = (arcStartDeg: number, arcEndDeg: number): number =>
  (((arcEndDeg - arcStartDeg) % 360) + 360) % 360;

/** サポートする湾曲ブロック1つ分の最大スパン（度）。これ以上は複数ブロックに分割する。 */
export const MAX_CURVE_SPAN_DEG = 180;

/** 湾曲ブロックとして有効なスパンか（0<sweep<180）。degenerate(0/360)や長すぎる弧を弾く。 */
export const isValidCurveSpan = (arcStartDeg: number, arcEndDeg: number): boolean => {
  const s = arcSweepDeg(arcStartDeg, arcEndDeg);
  return s > 0 && s < MAX_CURVE_SPAN_DEG;
};

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];

export const length = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);

/** 水平面(XZ)上の距離 */
export const horizontalLength = (a: Vec3): number => Math.hypot(a[0], a[2]);

export const distance = (a: Vec3, b: Vec3): number => length(sub(a, b));
