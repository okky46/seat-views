import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { Vec3 } from '@/logic/vec';

const FLY_SECONDS = 1.2;
const PITCH_LIMIT = 1.2;
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

interface CameraRigProps {
  viewMode: 'orbit' | 'seat';
  seatEye: Vec3 | null;
  /**
   * 座席視点への遷移直後（フライスルー含む）の既定視線方向（FR-03 v1.6）。
   * メインステージ基準点(micCenter)を渡す。演者位置には追従しない。
   * flyKey が変わったフライ開始時のみ基準クォータニオンに反映され、
   * 以後はユーザーの首振り(yaw/pitch)で自由に見回す。
   */
  lookTarget: Vec3;
  fov: number;
  onFovChange: (fov: number) => void;
  /** 座席確定のたびに増える。同一座席でもフライスルーを再実行するため */
  flyKey: number;
  orbitTarget: Vec3;
}

/**
 * カメラ制御（FR-02）。
 * ・orbit: OrbitControls（回転・ズーム・パン、モバイルのピンチ対応）
 * ・seat : 一人称。ドラッグで首振り、ホイール/ピンチでFOV（ズーム）
 * 座席確定時は俯瞰→座席へのフライスルー演出（§6.3-4）。
 */
export function CameraRig({
  viewMode,
  seatEye,
  lookTarget,
  fov,
  onFovChange,
  flyKey,
  orbitTarget,
}: CameraRigProps) {
  const { camera, gl } = useThree();
  const persp = camera as THREE.PerspectiveCamera;

  const look = useRef({ yaw: 0, pitch: 0 });
  const targetQ = useRef(new THREE.Quaternion());
  const anim = useRef({ active: false, t: 0, fromPos: new THREE.Vector3(), fromQ: new THREE.Quaternion(), fromFov: 50 });
  const tmpObj = useMemo(() => new THREE.Object3D(), []);

  // 座席が変わったら基準クォータニオンを更新し、フライスルーを開始
  useEffect(() => {
    if (viewMode !== 'seat' || !seatEye) return;
    tmpObj.position.set(seatEye[0], seatEye[1], seatEye[2]);
    tmpObj.lookAt(lookTarget[0], lookTarget[1], lookTarget[2]);
    targetQ.current.copy(tmpObj.quaternion);
    look.current = { yaw: 0, pitch: 0 };
    anim.current.active = true;
    anim.current.t = 0;
    anim.current.fromPos.copy(camera.position);
    anim.current.fromQ.copy(camera.quaternion);
    anim.current.fromFov = persp.fov;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flyKey, viewMode]);

  // 一人称の首振り・FOVズーム操作
  useEffect(() => {
    const el = gl.domElement;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let pinchDist = 0;

    const active = () => viewMode === 'seat' && !anim.current.active;

    const onDown = (e: PointerEvent) => {
      if (!active() || e.pointerType === 'touch') return;
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!active() || !dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      look.current.yaw -= dx * 0.005;
      look.current.pitch = THREE.MathUtils.clamp(look.current.pitch - dy * 0.005, -PITCH_LIMIT, PITCH_LIMIT);
    };
    const onUp = () => {
      dragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      if (!active()) return;
      e.preventDefault();
      onFovChange(THREE.MathUtils.clamp(fov + e.deltaY * 0.03, 8, 75));
    };
    // タッチ：1本指=首振り、2本指=ピンチでFOV
    const touchStart = (e: TouchEvent) => {
      if (!active()) return;
      if (e.touches.length === 1) {
        dragging = true;
        lastX = e.touches[0].clientX;
        lastY = e.touches[0].clientY;
      } else if (e.touches.length === 2) {
        dragging = false;
        pinchDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY,
        );
      }
    };
    const touchMove = (e: TouchEvent) => {
      if (!active()) return;
      if (e.touches.length === 1 && dragging) {
        const dx = e.touches[0].clientX - lastX;
        const dy = e.touches[0].clientY - lastY;
        lastX = e.touches[0].clientX;
        lastY = e.touches[0].clientY;
        look.current.yaw -= dx * 0.005;
        look.current.pitch = THREE.MathUtils.clamp(
          look.current.pitch - dy * 0.005,
          -PITCH_LIMIT,
          PITCH_LIMIT,
        );
      } else if (e.touches.length === 2) {
        const d = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY,
        );
        const delta = d - pinchDist;
        pinchDist = d;
        onFovChange(THREE.MathUtils.clamp(fov - delta * 0.15, 8, 75));
        e.preventDefault();
      }
    };
    const touchEnd = () => {
      dragging = false;
    };

    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchstart', touchStart, { passive: false });
    el.addEventListener('touchmove', touchMove, { passive: false });
    el.addEventListener('touchend', touchEnd);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', touchStart);
      el.removeEventListener('touchmove', touchMove);
      el.removeEventListener('touchend', touchEnd);
    };
  }, [viewMode, gl, fov, onFovChange]);

  const offsetQ = useMemo(() => new THREE.Quaternion(), []);
  const offsetEuler = useMemo(() => new THREE.Euler(0, 0, 0, 'YXZ'), []);

  useFrame((_, dt) => {
    if (anim.current.active && seatEye) {
      anim.current.t = Math.min(1, anim.current.t + dt / FLY_SECONDS);
      const e = easeInOut(anim.current.t);
      camera.position.lerpVectors(
        anim.current.fromPos,
        new THREE.Vector3(seatEye[0], seatEye[1], seatEye[2]),
        e,
      );
      camera.quaternion.copy(anim.current.fromQ).slerp(targetQ.current, e);
      persp.fov = THREE.MathUtils.lerp(anim.current.fromFov, fov, e);
      persp.updateProjectionMatrix();
      if (anim.current.t >= 1) anim.current.active = false;
      return;
    }
    if (viewMode === 'seat' && seatEye) {
      camera.position.set(seatEye[0], seatEye[1], seatEye[2]);
      offsetEuler.set(look.current.pitch, look.current.yaw, 0, 'YXZ');
      offsetQ.setFromEuler(offsetEuler);
      camera.quaternion.copy(targetQ.current).multiply(offsetQ);
      if (Math.abs(persp.fov - fov) > 0.01) {
        persp.fov = fov;
        persp.updateProjectionMatrix();
      }
    }
  });

  // orbit モードでのみ OrbitControls をマウント（seat モードと制御が競合しないように）
  if (viewMode === 'orbit') {
    return (
      <OrbitControls
        makeDefault
        target={[orbitTarget[0], orbitTarget[1], orbitTarget[2]]}
        enableDamping
        dampingFactor={0.1}
        minDistance={10}
        maxDistance={260}
        maxPolarAngle={Math.PI / 2.05}
      />
    );
  }
  return null;
}
