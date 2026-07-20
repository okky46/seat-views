import { copy } from '@/config/copy';
import type { VenueModel, BlockModel, AreaKind } from '@/engine/venueModel';
import { availablePresets } from '@/engine/lighting';
import type { LightingPreset } from '@/logic/urlState';
import { performerConfig } from '@/config/thresholds';

/** 段階選択の座席セレクタ（FR-03 補助動線）。選択肢を実在範囲に限定 */
export function SeatSelector({
  model,
  area,
  blockId,
  row,
  seat,
  onChange,
}: {
  model: VenueModel;
  area: AreaKind;
  blockId?: string;
  row?: number;
  seat?: number;
  onChange: (sel: { area: AreaKind; blockId?: string; row?: number; seat?: number }) => void;
}) {
  const blocks: BlockModel[] = area === 'arena' ? model.arenaBlocks : model.standBlocks;
  const block = blocks.find((b) => b.id === blockId);

  return (
    <div className="ctl">
      <div className="ctl__row">
        <label className="ctl__label">エリア</label>
        <div className="seg">
          <button
            className={`seg__btn ${area === 'stand' ? 'is-on' : ''}`}
            onClick={() => onChange({ area: 'stand', blockId: undefined, row: undefined, seat: undefined })}
          >
            スタンド
          </button>
          <button
            className={`seg__btn ${area === 'arena' ? 'is-on' : ''}`}
            onClick={() => onChange({ area: 'arena', blockId: undefined, row: undefined, seat: undefined })}
          >
            アリーナ
          </button>
        </div>
      </div>

      <div className="ctl__row">
        <label className="ctl__label">ブロック</label>
        <select
          className="ctl__select"
          value={blockId ?? ''}
          onChange={(e) => onChange({ area, blockId: e.target.value || undefined, row: undefined, seat: undefined })}
        >
          <option value="">選択</option>
          {blocks.map((b) => (
            <option key={b.id} value={b.id}>
              {b.displayName}
            </option>
          ))}
        </select>
      </div>

      <div className="ctl__row">
        <label className="ctl__label">列</label>
        <select
          className="ctl__select"
          value={row ?? ''}
          disabled={!block}
          onChange={(e) => onChange({ area, blockId, row: Number(e.target.value) || undefined, seat: undefined })}
        >
          <option value="">列</option>
          {block &&
            Array.from({ length: block.rows }, (_, i) => i + 1).map((r) => (
              <option key={r} value={r}>
                {r}列
              </option>
            ))}
        </select>
        <label className="ctl__label">席</label>
        <select
          className="ctl__select"
          value={seat ?? ''}
          disabled={!block || !row}
          onChange={(e) => onChange({ area, blockId, row, seat: Number(e.target.value) || undefined })}
        >
          <option value="">席</option>
          {block &&
            Array.from({ length: block.seatsPerRow }, (_, i) => i + 1).map((s) => (
              <option key={s} value={s}>
                {s}番
              </option>
            ))}
        </select>
      </div>
      {area === 'arena' && <div className="notice notice--warn">{copy.arenaNotice}</div>}
    </div>
  );
}

export function StagePatternPicker({
  model,
  onChange,
}: {
  model: VenueModel;
  onChange: (id: string) => void;
}) {
  const current = model.pattern;
  return (
    <div className="ctl">
      <div className="chips">
        {model.venue.stagePatterns.map((p) => (
          <button
            key={p.id}
            className={`chip ${p.id === current.id ? 'is-on' : ''}`}
            onClick={() => onChange(p.id)}
          >
            {p.label}
          </button>
        ))}
      </div>
      {current.notes && (
        <div className="notice">
          ⓘ {current.notes}
          {current.confidence === 'estimated' ? `（${copy.estimatedNotice}）` : ''}
        </div>
      )}
    </div>
  );
}

export function LightingPicker({
  environment,
  value,
  houseBrightness,
  onChange,
  onBrightness,
}: {
  environment: 'indoor' | 'outdoor';
  value: LightingPreset;
  houseBrightness: number;
  onChange: (p: LightingPreset) => void;
  onBrightness: (v: number) => void;
}) {
  const presets = availablePresets(environment);
  return (
    <div className="ctl">
      <div className="chips">
        {presets.map((p) => (
          <button key={p} className={`chip ${p === value ? 'is-on' : ''}`} onClick={() => onChange(p)}>
            {copy.lightingPresets[p]}
          </button>
        ))}
      </div>
      <div className="ctl__row">
        <label className="ctl__label">客席の明るさ</label>
        <input
          type="range"
          min={0}
          max={2}
          step={0.05}
          value={houseBrightness}
          onChange={(e) => onBrightness(Number(e.target.value))}
        />
      </div>
    </div>
  );
}

export function PerformerControls({
  model,
  heightCm,
  presetId,
  onHeight,
  onPreset,
}: {
  model: VenueModel;
  heightCm: number;
  presetId?: string;
  onHeight: (cm: number) => void;
  onPreset: (id: string) => void;
}) {
  return (
    <div className="ctl">
      <div className="ctl__row">
        <label className="ctl__label">
          {copy.ui.performerHeight}: <b>{heightCm}cm</b>
        </label>
        <input
          type="range"
          min={performerConfig.minHeightCm}
          max={performerConfig.maxHeightCm}
          step={1}
          value={heightCm}
          onChange={(e) => onHeight(Number(e.target.value))}
        />
      </div>
      <div className="chips">
        {model.pattern.performerPresets.map((p) => (
          <button key={p.id} className={`chip ${p.id === presetId ? 'is-on' : ''}`} onClick={() => onPreset(p.id)}>
            {p.label}
          </button>
        ))}
      </div>
      <div className="notice">ドラッグでも移動できます（距離・視角がリアルタイム更新）</div>
    </div>
  );
}
