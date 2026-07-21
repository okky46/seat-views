import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { BlockModel } from '@/engine/venueModel';

/**
 * リアル座席描画（FR-13 v2.0）。
 * 通常表示は「原色のブロック塗り分け」ではなく、座席を sectionColor の実色で個別描画する。
 *
 * NFR-01: ドローコールを抑えるため、全ブロックの座席をまとめて
 *   - 座面(pan)   … 1 InstancedMesh
 *   - 背もたれ(back) … 1 InstancedMesh
 *   - 段床(step)   … 1 InstancedMesh（座席下の階段状スラブ）
 * の計3ドローコールで描く。色は per-instance（座面/背もたれ=sectionColor）。
 */

interface SeatInstance {
  x: number;
  y: number;
  z: number;
  yaw: number;
  color: THREE.Color;
  seatPitch: number;
  rowPitch: number;
}

const STEP_H = 0.4; // 段床の見かけ高さ(m)。隣列の段差と重なり階段状に見える
const STEP_COLOR = new THREE.Color('#3a3d47');

export function RealisticSeating({ blocks }: { blocks: BlockModel[] }) {
  const panRef = useRef<THREE.InstancedMesh>(null);
  const backRef = useRef<THREE.InstancedMesh>(null);
  const stepRef = useRef<THREE.InstancedMesh>(null);

  const instances = useMemo<SeatInstance[]>(() => {
    const out: SeatInstance[] = [];
    for (const b of blocks) {
      const col = new THREE.Color(b.sectionColor);
      for (let i = 0; i < b.seats.length; i++) {
        const p = b.seats[i];
        out.push({
          x: p[0], y: p[1], z: p[2],
          yaw: b.seatYaws[i], color: col,
          seatPitch: b.raw.seatPitch, rowPitch: b.raw.rowPitch,
        });
      }
    }
    return out;
  }, [blocks]);

  // 座面・背もたれのジオメトリ（座席ローカル: 前方=+z）。原点=座席座標(床上)
  const panGeo = useMemo(() => {
    const g = new THREE.BoxGeometry(0.46, 0.07, 0.44);
    g.translate(0, 0.42, 0.02);
    return g;
  }, []);
  const backGeo = useMemo(() => {
    const g = new THREE.BoxGeometry(0.46, 0.42, 0.08);
    g.translate(0, 0.64, -0.19);
    return g;
  }, []);
  const stepGeo = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);

  useLayoutEffect(() => {
    const pan = panRef.current;
    const back = backRef.current;
    const step = stepRef.current;
    if (!pan || !back || !step) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const pos = new THREE.Vector3();
    const one = new THREE.Vector3(1, 1, 1);
    const stepScale = new THREE.Vector3();
    const stepPos = new THREE.Vector3();

    instances.forEach((s, i) => {
      q.setFromAxisAngle(up, s.yaw);
      // 座面・背もたれ（等倍）
      pos.set(s.x, s.y, s.z);
      m.compose(pos, q, one);
      pan.setMatrixAt(i, m);
      back.setMatrixAt(i, m);
      pan.setColorAt(i, s.color);
      back.setColorAt(i, s.color);
      // 段床（座席直下・列ピッチ×席ピッチのスラブ）
      stepScale.set(s.seatPitch * 1.02, STEP_H, s.rowPitch * 1.04);
      stepPos.set(s.x, s.y - STEP_H / 2 + 0.02, s.z);
      m.compose(stepPos, q, stepScale);
      step.setMatrixAt(i, m);
      step.setColorAt(i, STEP_COLOR);
    });
    for (const mesh of [pan, back, step]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [instances]);

  const n = instances.length;
  if (n === 0) return null;
  return (
    <group>
      <instancedMesh ref={stepRef} args={[stepGeo, undefined, n]} frustumCulled={false} receiveShadow>
        <meshStandardMaterial roughness={0.95} metalness={0} />
      </instancedMesh>
      <instancedMesh ref={panRef} args={[panGeo, undefined, n]} frustumCulled={false}>
        <meshStandardMaterial roughness={0.6} metalness={0.05} />
      </instancedMesh>
      <instancedMesh ref={backRef} args={[backGeo, undefined, n]} frustumCulled={false}>
        <meshStandardMaterial roughness={0.6} metalness={0.05} />
      </instancedMesh>
    </group>
  );
}
