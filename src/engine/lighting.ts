import type { LightingPreset } from '@/logic/urlState';

/**
 * 照明プリセット（要件 FR-05）。
 * 「公演中」でも演者・ステージには十分な光量を当て、客席・構造物側だけ落とす。
 * ペンライトはポイントライト乱立ではなく発光スプライトのインスタンシングで表現する。
 */
export interface LightingConfig {
  /** 客席・構造物側の環境光 */
  houseAmbient: number;
  /** 客席側の指向性ライト */
  houseDirectional: number;
  /** ステージ・演者を照らすスポット強度（客席が暗くても演者は明るい） */
  stageSpot: number;
  /** 背景色（HEX） */
  background: string;
  /** 空(スカイボックス)の明るさ 0..1（屋外用） */
  skyLightness: number;
  /** ペンライト演出ON */
  penlights: boolean;
  /** 屋外の空色演出か */
  outdoorSky: boolean;
}

export const LIGHTING_PRESETS: Record<LightingPreset, LightingConfig> = {
  full: {
    houseAmbient: 0.9, houseDirectional: 0.7, stageSpot: 1.0,
    background: '#1b2030', skyLightness: 0.9, penlights: false, outdoorSky: false,
  },
  before: {
    houseAmbient: 0.35, houseDirectional: 0.25, stageSpot: 0.5,
    background: '#0e1220', skyLightness: 0.4, penlights: false, outdoorSky: false,
  },
  show: {
    houseAmbient: 0.12, houseDirectional: 0.08, stageSpot: 1.4,
    background: '#05060d', skyLightness: 0.1, penlights: false, outdoorSky: false,
  },
  penlight: {
    houseAmbient: 0.08, houseDirectional: 0.04, stageSpot: 1.3,
    background: '#04040a', skyLightness: 0.05, penlights: true, outdoorSky: false,
  },
  daytime: {
    houseAmbient: 1.0, houseDirectional: 0.9, stageSpot: 0.9,
    background: '#9ec7ef', skyLightness: 1.0, penlights: false, outdoorSky: true,
  },
  dusk: {
    houseAmbient: 0.45, houseDirectional: 0.4, stageSpot: 1.1,
    background: '#4a3a5a', skyLightness: 0.5, penlights: false, outdoorSky: true,
  },
  night: {
    houseAmbient: 0.12, houseDirectional: 0.1, stageSpot: 1.4,
    background: '#0a0a1a', skyLightness: 0.12, penlights: true, outdoorSky: true,
  },
};

/** 会場の内外に応じて選べるプリセット一覧 */
export function availablePresets(environment: 'indoor' | 'outdoor'): LightingPreset[] {
  return environment === 'outdoor'
    ? ['daytime', 'dusk', 'night', 'full']
    : ['full', 'before', 'show', 'penlight'];
}

export function defaultPreset(environment: 'indoor' | 'outdoor'): LightingPreset {
  return environment === 'outdoor' ? 'night' : 'show';
}
