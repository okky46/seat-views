/**
 * 2次元(XZ平面)の幾何プリミティブ（純粋関数）。three に依存しない。
 * 幾何干渉検証（要件定義書 §4.7 / FR-13）の土台。
 *
 * 凸多角形同士の重なり判定は分離軸定理(SAT)で行う。座席フットプリント（向き付き矩形）、
 * ステージ/花道/構造物（軸並行矩形）、ブロック輪郭（凸包）をすべて凸多角形として扱える。
 */

/** XZ平面の点 [x, z] */
export type P2 = readonly [number, number];
/** 凸多角形（頂点列。CW/CCWいずれでも可） */
export type Poly2 = readonly P2[];

/** 多角形の各辺の外向き法線（正規化）。SATの分離軸候補 */
function edgeNormals(poly: Poly2): P2[] {
  const out: P2[] = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const ex = b[0] - a[0];
    const ez = b[1] - a[1];
    const nx = -ez;
    const nz = ex;
    const len = Math.hypot(nx, nz);
    if (len > 1e-9) out.push([nx / len, nz / len]);
  }
  return out;
}

function project(poly: Poly2, axis: P2): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (const p of poly) {
    const d = p[0] * axis[0] + p[1] * axis[1];
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return [min, max];
}

/**
 * 2つの凸多角形の貫入深さ(m)を返す。分離していれば 0。
 * SATで全分離軸の重なり量の最小値（=最小貫入=MTV深さ）を返す。
 */
export function overlapDepth(a: Poly2, b: Poly2): number {
  let minOverlap = Infinity;
  const axes = [...edgeNormals(a), ...edgeNormals(b)];
  for (const axis of axes) {
    const [amin, amax] = project(a, axis);
    const [bmin, bmax] = project(b, axis);
    const ov = Math.min(amax, bmax) - Math.max(amin, bmin);
    if (ov <= 0) return 0; // 分離軸あり=重ならない
    if (ov < minOverlap) minOverlap = ov;
  }
  return minOverlap === Infinity ? 0 : minOverlap;
}

/** 貫入深さが eps を超えるか（eps=0 なら「少しでも重なれば true」、接触は false） */
export function convexOverlap(a: Poly2, b: Poly2, eps = 0): boolean {
  return overlapDepth(a, b) > eps;
}

/** 軸並行矩形（中心 cx,cz・幅 w・奥行 d、inflate で各辺を外側へ拡張） */
export function axisRect(cx: number, cz: number, w: number, d: number, inflate = 0): Poly2 {
  const hw = w / 2 + inflate;
  const hd = d / 2 + inflate;
  return [
    [cx - hw, cz - hd],
    [cx + hw, cz - hd],
    [cx + hw, cz + hd],
    [cx - hw, cz + hd],
  ];
}

/**
 * 向き付き矩形。中心 (cx,cz)、right/forward は正規化済み方向ベクトル([x,z])、
 * hw/hd はそれぞれの半サイズ。
 */
export function orientedRect(
  cx: number,
  cz: number,
  right: P2,
  forward: P2,
  hw: number,
  hd: number,
): Poly2 {
  return [
    [cx - right[0] * hw - forward[0] * hd, cz - right[1] * hw - forward[1] * hd],
    [cx + right[0] * hw - forward[0] * hd, cz + right[1] * hw - forward[1] * hd],
    [cx + right[0] * hw + forward[0] * hd, cz + right[1] * hw + forward[1] * hd],
    [cx - right[0] * hw + forward[0] * hd, cz - right[1] * hw + forward[1] * hd],
  ];
}

/** 点群の軸並行バウンディングボックス [minX, minZ, maxX, maxZ] */
export function bbox(points: Poly2): [number, number, number, number] {
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (const p of points) {
    if (p[0] < minX) minX = p[0];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] < minZ) minZ = p[1];
    if (p[1] > maxZ) maxZ = p[1];
  }
  return [minX, minZ, maxX, maxZ];
}

/** 2つのAABBが重なるか（inflateA だけ a 側を拡張）。ブロードフェーズ用 */
export function aabbOverlap(
  a: [number, number, number, number],
  b: [number, number, number, number],
  inflate = 0,
): boolean {
  return (
    a[0] - inflate <= b[2] &&
    b[0] <= a[2] + inflate &&
    a[1] - inflate <= b[3] &&
    b[1] <= a[3] + inflate
  );
}

/** 凸包（Andrew's monotone chain）。2点以下はそのまま返す */
export function convexHull(pts: P2[]): P2[] {
  if (pts.length <= 2) return [...pts];
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: P2, a: P2, b: P2) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: P2[] = [];
  for (const pt of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], pt) <= 0)
      lower.pop();
    lower.push(pt);
  }
  const upper: P2[] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const pt = p[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], pt) <= 0)
      upper.pop();
    upper.push(pt);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

export type FloorShape = 'rect' | 'oval' | 'octagon' | 'fan';

/**
 * 点 (x,z) が床外形の内側にあるか。tol で外側に許容を持たせる。
 * ・rect    : |x|<=w/2, |z|<=d/2
 * ・oval    : (x/(w/2))^2 + (z/(d/2))^2 <= 1
 * ・octagon : rect かつ 対角制約 |x/(w/2)| + |z/(d/2)| <= √2（正八角形。w=d で正則）
 * ・fan     : 現状は矩形近似（本MVPの実在会場では未使用。将来対応）
 */
export function pointInFloor(
  x: number,
  z: number,
  shape: FloorShape,
  w: number,
  d: number,
  tol = 0,
): boolean {
  const hw = w / 2 + tol;
  const hd = d / 2 + tol;
  switch (shape) {
    case 'rect':
      return Math.abs(x) <= hw && Math.abs(z) <= hd;
    case 'oval':
      return (x / hw) ** 2 + (z / hd) ** 2 <= 1;
    case 'octagon':
      return (
        Math.abs(x) <= hw &&
        Math.abs(z) <= hd &&
        Math.abs(x) / hw + Math.abs(z) / hd <= Math.SQRT2
      );
    case 'fan':
      return Math.abs(x) <= hw && Math.abs(z) <= hd;
  }
}
