import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import type { VenueModel, BlockModel } from '@/engine/venueModel';
import type { LightingConfig } from '@/engine/lighting';
import type { Vec3 } from '@/logic/vec';
import { FloorGroup, StageMesh, StageFx, Landmarks, ReferenceMarkers } from './GeometryParts';
import { Blocks, SeatMarker } from './Blocks';
import { RealisticSeating } from './Seating';
import { VenueStructure } from './Structure';
import { Performer, Crowd, Penlights } from './DynamicParts';
import { CameraRig } from './CameraRig';

export interface SceneProps {
  model: VenueModel;
  lighting: LightingConfig;
  viewMode: 'orbit' | 'seat';
  seatEye: Vec3 | null;
  currentSeatPos: Vec3 | null;
  lookTarget: Vec3;
  fov: number;
  onFovChange: (fov: number) => void;
  flyKey: number;
  selectedBlockId?: string;
  hoveredBlockId?: string;
  blockSelectMode: boolean;
  onHover: (id: string | undefined) => void;
  onSelect: (block: BlockModel) => void;
  performerPos: Vec3;
  performerHeightM: number;
  performerDraggable: boolean;
  onPerformerMove: (p: Vec3) => void;
  showCrowd: boolean;
  crowdStanding: boolean;
}

/** 描画統計（ドローコール・三角形数）を window に出す軽量プローブ（NFR-01 計測用） */
function PerfProbe() {
  const { gl } = useThree();
  useFrame(() => {
    const info = gl.info.render;
    (window as unknown as { __seatviewPerf?: unknown }).__seatviewPerf = {
      calls: info.calls,
      triangles: info.triangles,
    };
  });
  return null;
}

export function Scene(props: SceneProps) {
  const { model, lighting } = props;
  const refPoints = model.referencePoints as Record<string, THREE.Vector3Tuple>;
  const obstructed = model.pattern.obstructedBlockIds ?? [];
  const allBlocks = [...model.standBlocks, ...model.arenaBlocks];

  const orbitTarget: Vec3 = [0, 4, model.stage.center[2] / 2];

  return (
    <>
      <color attach="background" args={[lighting.background]} />
      <fog attach="fog" args={[lighting.background, 120, 340]} />

      {/* 客席・構造物側の光（プリセットで落ちる） */}
      <ambientLight intensity={lighting.houseAmbient} />
      <directionalLight position={[40, 80, 40]} intensity={lighting.houseDirectional} />
      {/* 反対側からの弱いフィル（座席の立体感を出す。客席の明るさに連動） */}
      <directionalLight position={[-30, 55, -50]} intensity={lighting.houseDirectional * 0.5} color="#cdd6ff" />
      <hemisphereLight
        args={['#8fa0d8', '#12141c', (lighting.outdoorSky ? lighting.skyLightness : 0.1) + lighting.houseAmbient * 0.25]}
      />

      {/* ステージ・演者は常に明るく（公演中でも演者は照らされている） */}
      <spotLight
        position={[model.stage.center[0], 26, model.stage.center[2] + 6]}
        target-position={model.stage.micCenter}
        angle={0.7}
        penumbra={0.6}
        intensity={lighting.stageSpot * 60}
        distance={120}
        color="#fff4e6"
      />
      <pointLight position={props.performerPos} intensity={lighting.stageSpot * 8} distance={30} />

      <FloorGroup venue={model.venue} />
      <VenueStructure venue={model.venue} />
      <StageMesh stage={model.stage} stageSpot={lighting.stageSpot} />
      <StageFx stage={model.stage} stageSpot={lighting.stageSpot} />
      <Landmarks venue={model.venue} />
      <ReferenceMarkers points={refPoints} />

      {/* リアル座席（実色・個別インスタンス。通常表示） */}
      <RealisticSeating blocks={allBlocks} />

      {/* タップ判定ハル＋ブロック選択モードの原色ハイライト */}
      <Blocks
        blocks={allBlocks}
        selectedBlockId={props.selectedBlockId}
        hoveredBlockId={props.hoveredBlockId}
        obstructedIds={obstructed}
        blockSelectMode={props.blockSelectMode && props.viewMode === 'orbit'}
        onHover={props.onHover}
        onSelect={props.onSelect}
      />

      {props.currentSeatPos && props.viewMode === 'orbit' && <SeatMarker pos={props.currentSeatPos} />}

      <Performer
        pos={props.performerPos}
        heightM={props.performerHeightM}
        draggable={props.performerDraggable}
        onMove={props.onPerformerMove}
      />

      {props.showCrowd && <Crowd blocks={model.arenaBlocks} standing={props.crowdStanding} />}
      {lighting.penlights && <Penlights blocks={allBlocks} />}

      <CameraRig
        viewMode={props.viewMode}
        seatEye={props.seatEye}
        lookTarget={props.lookTarget}
        fov={props.fov}
        onFovChange={props.onFovChange}
        flyKey={props.flyKey}
        orbitTarget={orbitTarget}
      />
      <PerfProbe />
    </>
  );
}
