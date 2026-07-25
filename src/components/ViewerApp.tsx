import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import type { Venue } from '@/data/schema/venue';
import type { BinocularsData } from '@/data/schema/binoculars';
import { buildVenueModel, findSeat, type BlockModel, type AreaKind } from '@/engine/venueModel';
import { LIGHTING_PRESETS, defaultPreset } from '@/engine/lighting';
import { eyePosition } from '@/logic/distance';
import type { Vec3 } from '@/logic/vec';
import {
  decodeState,
  encodeState,
  type LightingPreset,
  type ViewState,
} from '@/logic/urlState';
import { computeMeasurement } from '@/lib/measurement';
import { performerConfig } from '@/config/thresholds';
import { copy } from '@/config/copy';
import { Scene } from './three/Scene';
import { MeasurementHUD } from './ui/MeasurementHUD';
import { BinocularsPanel } from './ui/BinocularsPanel';
import { AdSlot } from './ui/AdSlot';
import {
  SeatSelector,
  StagePatternPicker,
  LightingPicker,
  PerformerControls,
} from './ui/Controls';

const BASE_SEAT_FOV = 55;

type Tab = 'seat' | 'stage' | 'light' | 'performer';
type SheetHeight = 'peek' | 'half' | 'full';

export default function ViewerApp({
  venue,
  binoculars,
}: {
  venue: Venue;
  binoculars: BinocularsData;
}) {
  // ── URL から初期状態 ──
  const initial = useMemo<ViewState>(() => {
    if (typeof window === 'undefined') return {};
    return decodeState(new URLSearchParams(window.location.search));
  }, []);

  // 直近の保存状態はマウント時点で1度だけ取り込む（URL同期の副作用で上書きされる前に確保）
  const [savedSnapshot] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      return localStorage.getItem(`seatview:last:${venue.id}`) || null;
    } catch {
      return null;
    }
  });
  // クエリ無しで開いたときだけ復元を提案（マウント時のsearchで判定）
  const [openedWithoutQuery] = useState<boolean>(
    () => typeof window !== 'undefined' && !window.location.search,
  );

  const [patternId, setPatternId] = useState<string>(
    initial.stage ?? venue.defaultStagePatternId ?? venue.stagePatterns[0].id,
  );
  const model = useMemo(() => buildVenueModel(venue, patternId), [venue, patternId]);

  const [lightPreset, setLightPreset] = useState<LightingPreset>(
    initial.light ?? defaultPreset(venue.environment),
  );
  const [houseBrightness, setHouseBrightness] = useState(1);

  const [area, setArea] = useState<AreaKind>(initial.area ?? 'stand');
  const [blockId, setBlockId] = useState<string | undefined>(initial.block);
  const [row, setRow] = useState<number | undefined>(initial.row);
  const [seat, setSeat] = useState<number | undefined>(initial.seat);

  const [standing, setStanding] = useState<boolean>(initial.standing ?? true);
  const [showCrowd, setShowCrowd] = useState<boolean>(initial.crowd ?? false);

  const [performerPresetId, setPerformerPresetId] = useState<string | undefined>(
    initial.perf ?? model.pattern.performerPresets[0]?.id,
  );
  const [performerCustom, setPerformerCustom] = useState<Vec3 | null>(null);
  const [heightCm, setHeightCm] = useState<number>(initial.ph ?? performerConfig.defaultHeightCm);

  const [viewMode, setViewMode] = useState<'orbit' | 'seat'>('orbit');
  const [fov, setFov] = useState(BASE_SEAT_FOV);
  const [previewMag, setPreviewMag] = useState<number | null>(null);
  const [flyKey, setFlyKey] = useState(0);
  const [hoveredBlockId, setHoveredBlockId] = useState<string | undefined>();
  // ブロック選択モード（俯瞰で原色の色分け＋ラベルを出す）。通常はリアル表示（FR-13）
  const [blockSelectMode, setBlockSelectMode] = useState(
    () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('blockselect') === '1',
  );
  // 初期URLで1度だけ判定（URL同期でクエリが書き換わる前の値を保持）。NFR-01 計測・デバッグ用
  const [debugMode] = useState(
    () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('debugperf'),
  );

  const [binocOpen, setBinocOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('seat');
  const [sheet, setSheet] = useState<SheetHeight>('half');
  const [toast, setToast] = useState<string | null>(null);
  const [onboard, setOnboard] = useState(false);
  const [restoreHidden, setRestoreHidden] = useState(false);

  // 描画統計HUD（?debugperf 指定時のみ。NFR-01 計測用）
  const [perf, setPerf] = useState<{ calls: number; triangles: number } | null>(null);
  useEffect(() => {
    if (!debugMode) return;
    const t = setInterval(() => {
      const p = (window as unknown as { __seatviewPerf?: { calls: number; triangles: number } })
        .__seatviewPerf;
      if (p) setPerf({ ...p });
    }, 400);
    return () => clearInterval(t);
  }, []);

  // 演者位置
  const performerPos: Vec3 = useMemo(() => {
    if (performerCustom) return performerCustom;
    const p = model.pattern.performerPresets.find((x) => x.id === performerPresetId);
    return (p?.pos ?? model.pattern.micCenter) as Vec3;
  }, [performerCustom, performerPresetId, model]);

  // 座席解決
  const seatResolved = useMemo(() => {
    if (!blockId || row == null || seat == null) return null;
    return findSeat(model, area, blockId, row, seat);
  }, [model, area, blockId, row, seat]);

  const currentSeatPos = seatResolved?.pos ?? null;
  const seatEye: Vec3 | null = currentSeatPos ? eyePosition(currentSeatPos, standing) : null;

  const measurement = useMemo(() => {
    if (!currentSeatPos) return null;
    return computeMeasurement(
      currentSeatPos,
      standing,
      performerPos,
      heightCm,
      model.referencePoints,
    );
  }, [currentSeatPos, standing, performerPos, heightCm, model]);

  // パターン変更で選択ブロックが消えた/寸法が変わって範囲外になったら座席選択をクリア
  useEffect(() => {
    const blocks = area === 'arena' ? model.arenaBlocks : model.standBlocks;
    const block = blocks.find((b) => b.id === blockId);
    if (blockId && !block) {
      // ブロック自体が消えた
      setBlockId(undefined);
      setRow(undefined);
      setSeat(undefined);
      if (viewMode === 'seat') setViewMode('orbit');
    } else if (
      block &&
      ((row != null && row > block.rows) || (seat != null && seat > block.seatsPerRow))
    ) {
      // 同名ブロックだが列数/席数が縮み、現在の列・席が範囲外になった
      setRow(undefined);
      setSeat(undefined);
      if (viewMode === 'seat') setViewMode('orbit');
    }
    if (performerPresetId && !model.pattern.performerPresets.some((p) => p.id === performerPresetId)) {
      setPerformerPresetId(model.pattern.performerPresets[0]?.id);
      setPerformerCustom(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model]);

  // 座席が確定したら座席視点へフライスルー
  const prevSeatKey = useRef<string>('');
  useEffect(() => {
    const key = `${area}/${blockId}/${row}/${seat}`;
    if (seatResolved && key !== prevSeatKey.current) {
      prevSeatKey.current = key;
      setViewMode('seat');
      setPreviewMag(null);
      setFov(BASE_SEAT_FOV);
      setFlyKey((k) => k + 1);
      // デスクトップはサイドパネル常時表示のため peek にしない
      const isDesktop =
        typeof window !== 'undefined' && window.matchMedia('(min-width: 900px)').matches;
      setSheet(isDesktop ? 'full' : 'peek');
    }
  }, [seatResolved, area, blockId, row, seat]);

  // 双眼鏡プレビューのON/OFF。FOVもここで確定させ、OFF時に肉眼FOVへ確実に戻す
  const toggleBinocularPreview = useCallback((mag: number) => {
    setPreviewMag((cur) => {
      if (cur) {
        setFov(BASE_SEAT_FOV);
        return null;
      }
      setFov(Math.max(8, BASE_SEAT_FOV / mag));
      return mag;
    });
  }, []);

  // ── URL 同期（FR-10）+ localStorage 保存 ──
  // 初回マウント（クエリ無し＋保存済みあり）では URL書換も localStorage 保存も行わない。
  // replaceState で既定クエリを付けてしまうと、リロード時に openedWithoutQuery でなくなり
  // 保存状態が上書きされるため、ユーザーが操作/復元するまで一切触らない（Codex #C, #Y）。
  const syncedOnce = useRef(false);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!syncedOnce.current) {
      syncedOnce.current = true;
      if (openedWithoutQuery && savedSnapshot) return; // URLも保存もそのまま維持
    }
    const state: ViewState = {
      stage: patternId,
      area,
      block: blockId,
      row,
      seat,
      light: lightPreset,
      perf: performerPresetId,
      ph: heightCm,
      standing,
      crowd: showCrowd,
    };
    const qs = encodeState(state).toString();
    const url = `${window.location.pathname}${qs ? `?${qs}` : ''}`;
    window.history.replaceState(null, '', url);
    try {
      localStorage.setItem(`seatview:last:${venue.id}`, qs);
    } catch {
      /* ignore */
    }
  }, [patternId, area, blockId, row, seat, lightPreset, performerPresetId, heightCm, standing, showCrowd, venue.id, openedWithoutQuery, savedSnapshot]);

  // 初回オンボーディング
  useEffect(() => {
    try {
      if (debugMode) return;
      if (!localStorage.getItem('seatview:onboarded')) setOnboard(true);
    } catch {
      /* ignore */
    }
  }, []);
  const dismissOnboard = () => {
    setOnboard(false);
    try {
      localStorage.setItem('seatview:onboarded', '1');
    } catch {
      /* ignore */
    }
  };

  const lighting = useMemo(() => {
    const base = LIGHTING_PRESETS[lightPreset];
    return {
      ...base,
      houseAmbient: base.houseAmbient * houseBrightness,
      houseDirectional: base.houseDirectional * houseBrightness,
    };
  }, [lightPreset, houseBrightness]);

  const onSelectBlock = useCallback((b: BlockModel) => {
    setArea(b.area);
    setBlockId(b.id);
    setRow(undefined);
    setSeat(undefined);
    setViewMode('orbit');
    setTab('seat');
    setSheet('half');
  }, []);

  const backToOrbit = () => {
    setViewMode('orbit');
    setPreviewMag(null);
    setFov(BASE_SEAT_FOV);
  };

  const share = async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      setToast(copy.ui.copied);
    } catch {
      setToast(url);
    }
    setTimeout(() => setToast(null), 2200);
  };

  const restoreLast = () => {
    try {
      const qs = savedSnapshot;
      if (!qs) return;
      const s = decodeState(new URLSearchParams(qs));
      if (s.stage) setPatternId(s.stage);
      if (s.light) setLightPreset(s.light);
      if (s.area) setArea(s.area);
      setBlockId(s.block);
      setRow(s.row);
      setSeat(s.seat);
      if (s.perf) setPerformerPresetId(s.perf);
      if (s.ph) setHeightCm(s.ph);
      if (s.standing != null) setStanding(s.standing);
      if (s.crowd != null) setShowCrowd(s.crowd);
    } catch {
      /* ignore */
    }
    setRestoreHidden(true);
  };
  const hasNoQuery = openedWithoutQuery;
  const hasSaved = !!savedSnapshot;

  return (
    <div className="viewer">
      <div className="viewer__canvas">
        <Canvas
          camera={{ position: [0, 70, 95], fov: 50, near: 0.1, far: 2000 }}
          dpr={[1, 1.8]}
          gl={{
            antialias: true,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.5,
          }}
        >
          <Scene
            model={model}
            lighting={lighting}
            viewMode={viewMode}
            seatEye={seatEye}
            currentSeatPos={currentSeatPos}
            // 座席視点の既定視線はメインステージ基準点(micCenter)を向く（FR-03 v1.6追記）。
            // 演者ダミーの位置には追従しない（演者を見るのはユーザーの首振り操作）。
            // HUDの距離・視角・双眼鏡推奨は引き続き performerPos 基準（measurement 側）。
            lookTarget={model.stage.micCenter}
            fov={fov}
            onFovChange={(f) => {
              setPreviewMag(null);
              setFov(f);
            }}
            flyKey={flyKey}
            selectedBlockId={blockId}
            hoveredBlockId={hoveredBlockId}
            blockSelectMode={blockSelectMode}
            onHover={setHoveredBlockId}
            onSelect={onSelectBlock}
            performerPos={performerPos}
            performerHeightM={heightCm / 100}
            performerDraggable={viewMode === 'orbit'}
            onPerformerMove={(p) => {
              setPerformerCustom(p);
              setPerformerPresetId(undefined);
            }}
            showCrowd={showCrowd}
            crowdStanding={standing}
          />
        </Canvas>

        {/* トップバー */}
        <div className="topbar">
          <a className="btn btn--ghost" href="/">
            ← 会場一覧
          </a>
          <div className="topbar__title">{venue.name}</div>
          <div className="topbar__actions">
            {viewMode === 'seat' && (
              <button className="btn btn--ghost" onClick={backToOrbit}>
                {copy.ui.resetView}
              </button>
            )}
            <button className="btn btn--ghost" onClick={share}>
              共有
            </button>
          </div>
        </div>

        {/* ブロック選択モードのトグル（俯瞰のみ）。原色の色分け=選択用、通常はリアル表示 */}
        {viewMode === 'orbit' && (
          <div className="blockmode-ctl">
            <button
              className={`chip ${blockSelectMode ? 'is-on' : ''}`}
              onClick={() => setBlockSelectMode((v) => !v)}
              aria-pressed={blockSelectMode}
            >
              {blockSelectMode ? 'リアル表示に戻す' : 'ブロックを選ぶ'}
            </button>
          </div>
        )}

        {/* 見え方HUD（座席視点かつ計測あり） */}
        {viewMode === 'seat' && measurement && (
          <MeasurementHUD m={measurement} onFindBinoculars={() => setBinocOpen(true)} />
        )}

        {/* 双眼鏡プレビュー操作 */}
        {viewMode === 'seat' && measurement && !measurement.binocular.nakedEyeOk && (
          <div className="preview-ctl">
            <button
              className={`chip ${previewMag ? 'is-on' : ''}`}
              onClick={() => toggleBinocularPreview(measurement.binocular.sampleMagnification)}
            >
              {previewMag ? '肉眼に戻す' : `${measurement.binocular.sampleMagnification}倍でプレビュー`}
            </button>
          </div>
        )}

        {hasNoQuery && hasSaved && !restoreHidden && (
          <div className="restore">
            前回の続きから見ますか？
            <div className="restore__actions">
              <button className="btn btn--accent" onClick={restoreLast}>
                復元
              </button>
              <button className="btn btn--ghost" onClick={() => setRestoreHidden(true)} aria-label="閉じる">
                ✕
              </button>
            </div>
          </div>
        )}

        {toast && <div className="toast">{toast}</div>}

        {perf && (
          <div
            id="perfhud"
            style={{
              position: 'absolute', top: 8, right: 8, zIndex: 6,
              background: 'rgba(0,0,0,0.7)', color: '#9be7ff', font: '12px monospace',
              padding: '4px 8px', borderRadius: 6, pointerEvents: 'none',
            }}
          >
            draw calls: {perf.calls} / triangles: {perf.triangles.toLocaleString()}
          </div>
        )}
      </div>

      {/* ボトムシート */}
      <div className={`sheet sheet--${sheet}`}>
        <button
          className="sheet__handle"
          aria-label="パネルの高さを切替"
          onClick={() => setSheet((s) => (s === 'peek' ? 'half' : s === 'half' ? 'full' : 'peek'))}
        />
        {sheet === 'peek' && measurement ? (
          <div className="sheet__peek">
            <span>
              <b>{measurement.toPerformer.straight.toFixed(1)}m</b>／{measurement.apparent.phrase}
            </span>
            <button className="btn btn--accent" onClick={() => setSheet('half')}>
              調整
            </button>
          </div>
        ) : (
          <div className="sheet__body">
            <div className="tabs">
              <button className={`tab ${tab === 'seat' ? 'is-on' : ''}`} onClick={() => setTab('seat')}>
                座席
              </button>
              <button className={`tab ${tab === 'stage' ? 'is-on' : ''}`} onClick={() => setTab('stage')}>
                {copy.ui.stagePattern}
              </button>
              <button className={`tab ${tab === 'light' ? 'is-on' : ''}`} onClick={() => setTab('light')}>
                {copy.ui.lighting}
              </button>
              <button className={`tab ${tab === 'performer' ? 'is-on' : ''}`} onClick={() => setTab('performer')}>
                {copy.ui.performer}
              </button>
            </div>

            <div className="tab-content">
              {tab === 'seat' && (
                <>
                  <div className="hint">{copy.hints.tapBlock}</div>
                  <SeatSelector
                    model={model}
                    area={area}
                    blockId={blockId}
                    row={row}
                    seat={seat}
                    onChange={(sel) => {
                      setArea(sel.area);
                      setBlockId(sel.blockId);
                      setRow(sel.row);
                      setSeat(sel.seat);
                    }}
                  />
                  <div className="toggles">
                    <label className="toggle">
                      <input type="checkbox" checked={standing} onChange={(e) => setStanding(e.target.checked)} />
                      {copy.ui.standing}
                    </label>
                    <label className="toggle">
                      <input type="checkbox" checked={showCrowd} onChange={(e) => setShowCrowd(e.target.checked)} />
                      {copy.ui.crowd}
                    </label>
                  </div>
                </>
              )}
              {tab === 'stage' && <StagePatternPicker model={model} onChange={setPatternId} />}
              {tab === 'light' && (
                <LightingPicker
                  environment={venue.environment}
                  value={lightPreset}
                  houseBrightness={houseBrightness}
                  onChange={setLightPreset}
                  onBrightness={setHouseBrightness}
                />
              )}
              {tab === 'performer' && (
                <PerformerControls
                  model={model}
                  heightCm={heightCm}
                  presetId={performerPresetId}
                  onHeight={setHeightCm}
                  onPreset={(id) => {
                    setPerformerPresetId(id);
                    setPerformerCustom(null);
                  }}
                />
              )}
            </div>

            <AdSlot slot="display" minHeight={90} />
            <div className="sheet__foot">{copy.disclaimerShort}</div>
          </div>
        )}
      </div>

      {binocOpen && measurement && (
        <BinocularsPanel data={binoculars} rec={measurement.binocular} onClose={() => setBinocOpen(false)} />
      )}

      {onboard && !debugMode && (
        <div className="onboard" onClick={dismissOnboard}>
          <div className="onboard__card">
            <div className="onboard__title">{copy.siteName}</div>
            <p>{copy.hints.firstVisit}</p>
            <button className="btn btn--accent">はじめる</button>
            <div className="onboard__note">{copy.disclaimerLong}</div>
          </div>
        </div>
      )}
    </div>
  );
}
