import { copy } from '@/config/copy';
import type { MeasurementSummary } from '@/lib/measurement';

const REF_LABELS: Record<string, string> = {
  micCenter: 'ステージセンター',
  stageFront: 'ステージ最前端',
  centerStage: 'センターステージ',
  runwayTip: '花道先端',
};

/**
 * 計測HUD（§6.2）。座席視点中に3Dビュー上へ半透明カードで常時表示。
 * 広告と誤認されないデザイン。距離/換算文/推奨倍率を最も目立たせる（§6.3）。
 */
export function MeasurementHUD({
  m,
  onFindBinoculars,
}: {
  m: MeasurementSummary;
  onFindBinoculars: () => void;
}) {
  const b = m.binocular;
  const magText = b.nakedEyeOk
    ? copy.binocular.nakedEyeOk
    : `${b.displayLower}〜${b.displayUpper}倍`;
  return (
    <div className="hud" role="status" aria-live="polite">
      <div className="hud__row">
        <span className="hud__label">{copy.ui.distance}</span>
        <span className="hud__big">{m.toPerformer.straight.toFixed(1)}m</span>
      </div>
      <div className="hud__phrase">{m.apparent.phrase}</div>
      <div className="hud__row">
        <span className="hud__label">{copy.ui.recommend}</span>
        <span className="hud__mag">{magText}</span>
      </div>
      <div className="hud__sub">
        視角 {m.apparent.visualAngleDeg.toFixed(1)}° ／ 画面上 約
        {Math.round(m.apparent.heightPx)}px(FHD相当)
      </div>
      {!b.nakedEyeOk && (
        <div className="hud__sub">
          {b.sampleMagnification}倍で約{b.apparentDistanceAtSampleM.toFixed(1)}m先の距離感
          {b.needsStabilized ? `・${copy.binocular.stabilizedRecommended}` : ''}
        </div>
      )}
      <div className="hud__refs">
        {Object.entries(m.toReferences).map(([k, d]) => (
          <span key={k} className="hud__ref">
            {REF_LABELS[k] ?? k}: {d.straight.toFixed(1)}m
          </span>
        ))}
      </div>
      <button className="btn btn--accent hud__cta" onClick={onFindBinoculars}>
        {copy.binocular.findButton}
      </button>
    </div>
  );
}
