/** 依存フリーの最小ベクトル演算（logic は three に依存しない純粋関数群） */
export type Vec3 = readonly [number, number, number];

export const degToRad = (d: number): number => (d * Math.PI) / 180;
export const radToDeg = (r: number): number => (r * 180) / Math.PI;

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];

export const length = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);

/** 水平面(XZ)上の距離 */
export const horizontalLength = (a: Vec3): number => Math.hypot(a[0], a[2]);

export const distance = (a: Vec3, b: Vec3): number => length(sub(a, b));
