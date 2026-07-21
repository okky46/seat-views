import { useMemo } from 'react';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import type { BlockModel } from '@/engine/venueModel';
import type { Vec3 } from '@/logic/vec';

interface BlocksProps {
  blocks: BlockModel[];
  selectedBlockId?: string;
  hoveredBlockId?: string;
  obstructedIds: string[];
  /** ブロック選択モード（俯瞰）: 原色のブロック塗り分け＋ラベルを表示 */
  blockSelectMode: boolean;
  onHover: (id: string | undefined) => void;
  onSelect: (block: BlockModel) => void;
}

/**
 * 座席ブロックのタップ判定ハル＋（ブロック選択モード時の）原色ハイライト（FR-02 / FR-13）。
 *
 * 通常表示（リアル表示）ではハルは不可視（透明）でレイキャストのみ担う。座席の実色描画は
 * RealisticSeating が行う。原色のカラフルな塗り分けは「ブロック選択モード」またはホバー/選択時
 * にのみ表示する（FR-13: 通常表示はリアル、色分けは選択モードへ分離）。
 */
export function Blocks({
  blocks,
  selectedBlockId,
  hoveredBlockId,
  obstructedIds,
  blockSelectMode,
  onHover,
  onSelect,
}: BlocksProps) {
  return (
    <group>
      {blocks.map((b) => {
        const isSelected = b.id === selectedBlockId;
        const isHovered = b.id === hoveredBlockId;
        const isObstructed = obstructedIds.includes(b.id);
        const active = isSelected || isHovered;
        // 塗りの不透明度: 選択モードでは常時うっすら、選択/ホバーで濃く。通常時は不可視（ホバーのみ反応）
        const opacity = blockSelectMode
          ? isSelected ? 0.55 : isHovered ? 0.45 : 0.18
          : active ? 0.4 : 0.0;
        const showLabel = blockSelectMode || active;
        return (
          <group key={`${b.area}-${b.id}`}>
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
                opacity={opacity}
                emissive={b.color}
                emissiveIntensity={isSelected ? 0.6 : isHovered ? 0.35 : blockSelectMode ? 0.12 : 0}
                depthWrite={false}
              />
            </mesh>
            {showLabel && (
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
                    opacity: active ? 1 : 0.85,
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
