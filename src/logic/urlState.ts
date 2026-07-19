/**
 * 共有URL・状態の永続化（要件定義書 FR-10）。
 * 例: /venue/yokohama-arena/?stage=end_with_runway&area=arena&block=C3&row=5&seat=12&light=show&perf=center
 * localStorage 以外のブラウザ保存は使わず、URL を状態共有の主手段とする。
 */

export type LightingPreset =
  | 'full'
  | 'before'
  | 'show'
  | 'penlight'
  | 'daytime'
  | 'dusk'
  | 'night';

export interface ViewState {
  stage?: string; // stage pattern id
  area?: 'stand' | 'arena';
  block?: string;
  row?: number;
  seat?: number;
  light?: LightingPreset;
  /** 演者位置プリセット id、または明示座標 */
  perf?: string;
  /** 演者身長(cm) */
  ph?: number;
  /** 立ち見想定 */
  standing?: boolean;
  /** 前方観客表示 */
  crowd?: boolean;
}

const LIGHTS: LightingPreset[] = ['full', 'before', 'show', 'penlight', 'daytime', 'dusk', 'night'];

export function encodeState(state: ViewState): URLSearchParams {
  const p = new URLSearchParams();
  if (state.stage) p.set('stage', state.stage);
  if (state.area) p.set('area', state.area);
  if (state.block) p.set('block', state.block);
  if (state.row != null) p.set('row', String(state.row));
  if (state.seat != null) p.set('seat', String(state.seat));
  if (state.light) p.set('light', state.light);
  if (state.perf) p.set('perf', state.perf);
  if (state.ph != null) p.set('ph', String(state.ph));
  if (state.standing != null) p.set('standing', state.standing ? '1' : '0');
  if (state.crowd != null) p.set('crowd', state.crowd ? '1' : '0');
  return p;
}

function intOrUndef(v: string | null): number | undefined {
  if (v == null) return undefined;
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : undefined;
}

export function decodeState(params: URLSearchParams): ViewState {
  const state: ViewState = {};
  const stage = params.get('stage');
  if (stage) state.stage = stage;

  const area = params.get('area');
  if (area === 'stand' || area === 'arena') state.area = area;

  const block = params.get('block');
  if (block) state.block = block;

  const row = intOrUndef(params.get('row'));
  if (row != null) state.row = row;

  const seat = intOrUndef(params.get('seat'));
  if (seat != null) state.seat = seat;

  const light = params.get('light');
  if (light && (LIGHTS as string[]).includes(light)) state.light = light as LightingPreset;

  const perf = params.get('perf');
  if (perf) state.perf = perf;

  const ph = intOrUndef(params.get('ph'));
  if (ph != null) state.ph = ph;

  const standing = params.get('standing');
  if (standing != null) state.standing = standing === '1';

  const crowd = params.get('crowd');
  if (crowd != null) state.crowd = crowd === '1';

  return state;
}

export function stateToQueryString(state: ViewState): string {
  const p = encodeState(state);
  const s = p.toString();
  return s ? `?${s}` : '';
}
