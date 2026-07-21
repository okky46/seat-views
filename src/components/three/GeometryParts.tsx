import { useMemo } from 'react';
import * as THREE from 'three';
import type { Venue } from '@/data/schema/venue';
import type { StageModel } from '@/engine/venueModel';

/** フロア形状（shape を反映。FR-13）。楕円/多角形はスケールで表現 */
export function FloorGroup({ venue }: { venue: Venue }) {
  const { shape, width, depth } = venue.floor;
  if (shape === 'rect') {
    return (
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[width, depth]} />
        <meshStandardMaterial color="#14161f" />
      </mesh>
    );
  }
  return (
    <group scale={[width / 2, 1, depth / 2]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry
          args={[1, shape === 'octagon' ? 8 : 64, shape === 'octagon' ? Math.PI / 8 : 0]}
        />
        <meshStandardMaterial color="#14161f" />
      </mesh>
    </group>
  );
}

export function StageMesh({ stage, stageSpot }: { stage: StageModel; stageSpot: number }) {
  const mat = (
    <meshStandardMaterial
      color="#2a2f45"
      emissive="#3a4570"
      emissiveIntensity={0.15 + stageSpot * 0.15}
    />
  );
  return (
    <group>
      {/* ステージ本体 */}
      <mesh position={stage.center} castShadow>
        <boxGeometry args={stage.size} />
        {mat}
      </mesh>
      {/* 花道 */}
      {stage.runwaySegments.map((seg, i) => (
        <mesh key={`rw-${i}`} position={seg.center}>
          <boxGeometry args={seg.size} />
          <meshStandardMaterial color="#2a2f45" emissive="#3a4570" emissiveIntensity={0.2} />
        </mesh>
      ))}
      {/* センターステージ */}
      {stage.centerStage && (
        <mesh position={stage.centerStage.center}>
          <cylinderGeometry
            args={[stage.centerStage.size[0] / 2, stage.centerStage.size[0] / 2, stage.centerStage.size[1], 24]}
          />
          <meshStandardMaterial color="#2a2f45" emissive="#3a4570" emissiveIntensity={0.2} />
        </mesh>
      )}
    </group>
  );
}

/** 主要構造物（遮蔽・目印。FR-13 / §5.3） */
export function Landmarks({ venue }: { venue: Venue }) {
  const colorFor = (kind: string) => {
    switch (kind) {
      case 'screen':
        return '#0b0f1a';
      case 'pa':
        return '#3a3f52';
      case 'light_tower':
        return '#23262f';
      default:
        return '#2a2e3a';
    }
  };
  return (
    <group>
      {venue.landmarks.map((lm) => (
        <group key={lm.id}>
          <mesh position={lm.pos}>
            <boxGeometry args={lm.size} />
            <meshStandardMaterial
              color={colorFor(lm.kind)}
              emissive={lm.kind === 'screen' ? '#1b3a6b' : '#000000'}
              emissiveIntensity={lm.kind === 'screen' ? 0.6 : 0}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * ステージ照明の演出的表現（FR-13）。
 * スポットのコーン（可視の光筋）＋ステージ縁のライト列。トーンマッピング非適用で発光を保つ。
 */
export function StageFx({ stage, stageSpot }: { stage: StageModel; stageSpot: number }) {
  const [sx, , sz] = stage.center;
  const [sw, sh, sd] = stage.size;
  const coneColors = ['#ff5ba0', '#38d0ff', '#b6ff5b', '#ffd24a'];
  const truss = Math.max(14, sh + 12);

  // ステージ前縁のライト列（1 InstancedMesh にまとめる）
  const edgeLights = useMemo(() => {
    const frontZ = sz + (sz < 0 ? sd / 2 : -sd / 2);
    const out: THREE.Vector3Tuple[] = [];
    const n = Math.max(6, Math.round(sw / 2));
    for (let i = 0; i < n; i++) {
      const x = sx - sw / 2 + (sw * (i + 0.5)) / n;
      out.push([x, sh + 0.05, frontZ]);
    }
    return out;
  }, [sx, sz, sw, sh, sd]);

  const edgeRef = (mesh: THREE.InstancedMesh | null) => {
    if (!mesh) return;
    const d = new THREE.Object3D();
    edgeLights.forEach((p, i) => {
      d.position.set(p[0], p[1], p[2]);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };

  const intensity = 0.18 + stageSpot * 0.22;

  return (
    <group>
      {/* スポットのコーン（可視光筋） */}
      {coneColors.map((c, i) => {
        const off = (i - (coneColors.length - 1) / 2) * (sw / coneColors.length);
        return (
          <mesh key={`cone-${i}`} position={[sx + off, truss / 2 + sh, sz]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[3.2, truss, 20, 1, true]} />
            <meshBasicMaterial
              color={c}
              transparent
              opacity={intensity}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        );
      })}
      {/* ステージ縁のライト（インスタンシング） */}
      <instancedMesh ref={edgeRef} args={[undefined, undefined, edgeLights.length]} frustumCulled={false}>
        <sphereGeometry args={[0.14, 8, 8]} />
        <meshBasicMaterial color="#fff2c2" toneMapped={false} />
      </instancedMesh>
      {/* 照明トラス（横棒） */}
      <mesh position={[sx, truss + sh, sz]}>
        <boxGeometry args={[sw + 4, 0.5, 1]} />
        <meshStandardMaterial color="#0c0d12" metalness={0.6} roughness={0.4} />
      </mesh>
    </group>
  );
}

/** 距離基準点の小マーカー（座席視点でステージ位置を把握しやすく） */
export function ReferenceMarkers({ points }: { points: Record<string, THREE.Vector3Tuple> }) {
  return (
    <group>
      {Object.entries(points).map(([key, p]) => (
        <mesh key={key} position={p}>
          <sphereGeometry args={[0.3, 8, 8]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.25} />
        </mesh>
      ))}
    </group>
  );
}
