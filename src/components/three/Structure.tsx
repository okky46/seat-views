import { useMemo } from 'react';
import * as THREE from 'three';
import type { Venue } from '@/data/schema/venue';

/**
 * 会場の外周壁・屋根（FR-13。shape を反映：oval/octagon/rect/fan）。
 * 屋根は外周リング（庇）として描き中央は開けておく（俯瞰で座席が見えるように）。
 * 武道館の八角形など、シルエットで会場が分かることを狙う。
 */

type P2 = [number, number];

function outline(shape: string, w: number, d: number): P2[] {
  const hw = w / 2;
  const hd = d / 2;
  const k = Math.SQRT2 - 1;
  switch (shape) {
    case 'rect':
    case 'fan':
      return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
    case 'octagon':
      return [
        [hw, -hd * k], [hw * k, -hd], [-hw * k, -hd], [-hw, -hd * k],
        [-hw, hd * k], [-hw * k, hd], [hw * k, hd], [hw, hd * k],
      ];
    default: {
      const pts: P2[] = [];
      const n = 48;
      for (let i = 0; i < n; i++) {
        const t = (i / n) * Math.PI * 2;
        pts.push([hw * Math.cos(t), hd * Math.sin(t)]);
      }
      return pts;
    }
  }
}

/** 外周に沿った垂直な壁の BufferGeometry（1ドローコール） */
function wallGeometry(pts: P2[], y0: number, y1: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    // 2三角形（内向き）。DoubleSide で描くので巻き順は不問
    pos.push(a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1]);
    pos.push(a[0], y0, a[1], b[0], y1, b[1], a[0], y1, a[1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** 外周の屋根リング（庇）: 外形を kIn/kOut にスケールした2輪を y で結ぶ */
function roofRingGeometry(pts: P2[], y: number, kIn: number, kOut: number, drop: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const n = pts.length;
  const inP = (p: P2): [number, number, number] => [p[0] * kIn, y - drop, p[1] * kIn];
  const outP = (p: P2): [number, number, number] => [p[0] * kOut, y, p[1] * kOut];
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const ai = inP(a), bi = inP(b), ao = outP(a), bo = outP(b);
    pos.push(...ai, ...bi, ...bo);
    pos.push(...ai, ...bo, ...ao);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * 屋根（庇リング）の描画。
 * 運用者判断により既定OFF（俯瞰・座席視点で客席が隠れて邪魔になるため）。
 * ジオメトリ生成関数は残してあるので、必要になれば `showRoof` を true にするだけで復帰できる。
 */
const SHOW_ROOF = false;

export function VenueStructure({ venue, showRoof = SHOW_ROOF }: { venue: Venue; showRoof?: boolean }) {
  const { shape, width, depth } = venue.floor;
  const roofH = venue.roofHeight;

  const { wallGeo, roofGeo } = useMemo(() => {
    const pts = outline(shape, width, depth);
    return {
      wallGeo: wallGeometry(pts, 0, roofH),
      // 外周(1.06)から内側(0.62)へ張り出す庇。内側をわずかに下げて勾配を付ける
      roofGeo: showRoof ? roofRingGeometry(pts, roofH, 0.62, 1.06, roofH * 0.12) : null,
    };
  }, [shape, width, depth, roofH, showRoof]);

  return (
    <group>
      <mesh geometry={wallGeo}>
        <meshStandardMaterial color="#171922" roughness={1} metalness={0} side={THREE.BackSide} />
      </mesh>
      {roofGeo && (
        <mesh geometry={roofGeo}>
          <meshStandardMaterial color="#0e1017" roughness={1} metalness={0} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
}
