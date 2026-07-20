import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import type { BlockModel } from '@/engine/venueModel';
import type { Vec3 } from '@/logic/vec';

/** ブロックの座席をインスタンシング描画（NFR-01） */
function InstancedSeats({ seats, color }: { seats: Vec3[]; color: string }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    seats.forEach((p, i) => {
      dummy.position.set(p[0], p[1] + 0.22, p[2]);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [seats]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, seats.length]} frustumCulled={false}>
      <boxGeometry args={[0.42, 0.4, 0.42]} />
      <meshStandardMaterial color={color} roughness={0.8} />
    </instancedMesh>
  );
}

interface BlocksProps {
  blocks: BlockModel[];
  selectedBlockId?: string;
  hoveredBlockId?: string;
  obstructedIds: string[];
  showLabels: boolean;
  onHover: (id: string | undefined) => void;
  onSelect: (block: BlockModel) => void;
}

/**
 * 座席ブロックを個別メッシュとして生成し、レイキャストで直接タップ選択（FR-02）。
 * 各ブロック = タップ用ハル(半透明箱) + 座席インスタンス + フローティングラベル。
 */
export function Blocks({
  blocks,
  selectedBlockId,
  hoveredBlockId,
  obstructedIds,
  showLabels,
  onHover,
  onSelect,
}: BlocksProps) {
  return (
    <group>
      {blocks.map((b) => {
        const isSelected = b.id === selectedBlockId;
        const isHovered = b.id === hoveredBlockId;
        const isObstructed = obstructedIds.includes(b.id);
        return (
          <group key={`${b.area}-${b.id}`}>
            <InstancedSeats seats={b.seats} color={b.color} />
            {/* タップ判定ハル */}
            <mesh
              position={b.box.center}
              rotation={[0, b.box.yawRad, 0]}
              onPointerOver={(e) => {
                e.stopPropagation();
                onHover(b.id);
                document.body.style.cursor = 'pointer';
              }}
              onPointerOut={(e) => {
                e.stopPropagation();
                onHover(undefined);
                document.body.style.cursor = 'auto';
              }}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(b);
              }}
            >
              <boxGeometry args={b.box.size} />
              <meshStandardMaterial
                color={b.color}
                transparent
                opacity={isSelected ? 0.55 : isHovered ? 0.4 : 0.16}
                emissive={b.color}
                emissiveIntensity={isSelected ? 0.6 : isHovered ? 0.35 : 0.05}
                depthWrite={false}
              />
            </mesh>
            {showLabels && (
              <Html position={b.labelPos} center distanceFactor={60} pointerEvents="none" zIndexRange={[10, 0]}>
                <div
                  style={{
                    padding: '2px 8px',
                    borderRadius: 8,
                    fontSize: 12,
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                    color: '#0b0f1a',
                    background: b.color,
                    opacity: isSelected || isHovered ? 1 : 0.85,
                    border: isSelected ? '2px solid #fff' : 'none',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.4)',
                  }}
                >
                  {b.id}
                  {isObstructed ? ' ⚠' : ''}
                </div>
              </Html>
            )}
          </group>
        );
      })}
    </group>
  );
}

/** 選択中の座席マーカー（俯瞰でも位置を維持。FR-03） */
export function SeatMarker({ pos }: { pos: Vec3 }) {
  const beam = useMemo(() => new THREE.Vector3(pos[0], pos[1], pos[2]), [pos]);
  return (
    <group position={[beam.x, beam.y, beam.z]}>
      <mesh position={[0, 2.2, 0]}>
        <coneGeometry args={[0.5, 1.2, 12]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      <mesh position={[0, 1.2, 0]}>
        <cylinderGeometry args={[0.08, 0.08, 2, 8]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.9} />
      </mesh>
    </group>
  );
}
