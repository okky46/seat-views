import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import type { Vec3 } from '@/logic/vec';
import type { BlockModel } from '@/engine/venueModel';

/**
 * 演者ダミー（要件 FR-04, §10-5: 無地の人型）。
 * 実寸の人型を置くことでレンダリング上のサイズは自動的に正しくなる（§5.1）。
 * ドラッグでフロア上を移動でき、距離・視角がリアルタイム更新される。
 */
export function Performer({
  pos,
  heightM,
  draggable,
  onMove,
}: {
  pos: Vec3;
  heightM: number;
  draggable: boolean;
  onMove?: (p: Vec3) => void;
}) {
  const { camera, gl } = useThree();
  const dragging = useRef(false);
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), []);
  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const ndc = useMemo(() => new THREE.Vector2(), []);
  const hit = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    if (!draggable) return;
    plane.constant = -pos[1];
    const el = gl.domElement;
    const move = (ev: PointerEvent) => {
      if (!dragging.current || !onMove) return;
      const rect = el.getBoundingClientRect();
      ndc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      if (raycaster.ray.intersectPlane(plane, hit)) {
        onMove([hit.x, pos[1], hit.z]);
      }
    };
    const up = () => {
      dragging.current = false;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, [draggable, onMove, pos, camera, gl, plane, raycaster, ndc, hit]);

  // 人型を「身長1m相当」で作り、heightM でスケール（プロポーション一定）
  const s = heightM;
  return (
    <group position={pos}>
      <group
        scale={[s, s, s]}
        onPointerDown={(e) => {
          if (!draggable) return;
          e.stopPropagation();
          dragging.current = true;
        }}
      >
        {/* 胴 */}
        <mesh position={[0, 0.55, 0]} castShadow>
          <capsuleGeometry args={[0.16, 0.5, 4, 8]} />
          <meshStandardMaterial color="#e6e6ea" emissive="#8a8f9c" emissiveIntensity={0.35} />
        </mesh>
        {/* 頭 */}
        <mesh position={[0, 0.92, 0]}>
          <sphereGeometry args={[0.12, 12, 12]} />
          <meshStandardMaterial color="#e6e6ea" emissive="#8a8f9c" emissiveIntensity={0.35} />
        </mesh>
        {/* 脚 */}
        <mesh position={[0, 0.18, 0]}>
          <cylinderGeometry args={[0.13, 0.1, 0.36, 8]} />
          <meshStandardMaterial color="#c9ccd6" />
        </mesh>
      </group>
    </group>
  );
}

/**
 * 前方観客の簡易シルエット（FR-02, S）。着席/立ちのインスタンシング描画。
 * ステージに近い側の座席を対象に、軽量な人型ボックスを並べる。
 */
export function Crowd({
  blocks,
  standing,
  maxCount = 1400,
}: {
  blocks: BlockModel[];
  standing: boolean;
  maxCount?: number;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const positions = useMemo(() => {
    const all: Vec3[] = [];
    for (const b of blocks) {
      for (const p of b.seats) all.push(p);
    }
    // 間引いて上限内に
    const step = Math.max(1, Math.ceil(all.length / maxCount));
    return all.filter((_, i) => i % step === 0);
  }, [blocks, maxCount]);

  const h = standing ? 1.5 : 1.05;
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    positions.forEach((p, i) => {
      dummy.position.set(p[0], p[1] + h / 2, p[2]);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [positions, h]);

  if (positions.length === 0) return null;
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, positions.length]} frustumCulled={false}>
      <capsuleGeometry args={[0.16, h - 0.32, 3, 6]} />
      <meshStandardMaterial color="#1a1d29" roughness={1} />
    </instancedMesh>
  );
}

const PENLIGHT_COLORS = ['#ff3d8b', '#22d3ee', '#a3e635', '#facc15', '#c084fc', '#fb923c'];

/**
 * ペンライト演出（FR-05）。ポイントライト乱立ではなく発光スプライトのインスタンシングで軽量実装。
 * ゆらゆら揺れは単一 uniform 的な opacity パルスで表現し負荷を抑える（NFR-01）。
 */
export function Penlights({ blocks, count = 700 }: { blocks: BlockModel[]; count?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const matRef = useRef<THREE.MeshBasicMaterial>(null);

  const seats = useMemo(() => {
    const all: Vec3[] = [];
    for (const b of blocks) for (const p of b.seats) all.push(p);
    const step = Math.max(1, Math.ceil(all.length / count));
    return all.filter((_, i) => i % step === 0);
  }, [blocks, count]);

  const phases = useMemo(() => seats.map(() => Math.random() * Math.PI * 2), [seats]);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    seats.forEach((p, i) => {
      dummy.position.set(p[0], p[1] + 1.4, p[2]);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      color.set(PENLIGHT_COLORS[i % PENLIGHT_COLORS.length]);
      mesh.setColorAt(i, color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [seats]);

  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const t = clock.getElapsedTime();
    // 軽量な揺れ：全体を微小に上下＋opacityパルス
    const dummy = new THREE.Object3D();
    for (let i = 0; i < seats.length; i++) {
      const p = seats[i];
      const wob = Math.sin(t * 2 + phases[i]) * 0.12;
      dummy.position.set(p[0] + wob * 0.3, p[1] + 1.4 + wob, p[2]);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (matRef.current) matRef.current.opacity = 0.8 + Math.sin(t * 3) * 0.15;
  });

  if (seats.length === 0) return null;
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, seats.length]} frustumCulled={false}>
      <sphereGeometry args={[0.12, 6, 6]} />
      <meshBasicMaterial ref={matRef} transparent opacity={0.85} toneMapped={false} />
    </instancedMesh>
  );
}
