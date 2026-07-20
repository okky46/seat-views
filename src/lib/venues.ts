import { parseVenue, type Venue } from '@/data/schema/venue';
import { parseBinoculars, type BinocularsData } from '@/data/schema/binoculars';

/**
 * ビルド時に静的JSONを読み込む（要件 FR-01: ランタイムDB不要）。
 * import.meta.glob で data/venues/*.json をすべて取り込む。
 */
const venueModules = import.meta.glob('../../data/venues/*.json', { eager: true }) as Record<
  string,
  { default: unknown }
>;

let cachedVenues: Venue[] | null = null;

/** 開発用サンプル会場（実在しない）。トップ一覧では実在会場より下に表示する（P3 B-3）。 */
const isSampleVenue = (v: Venue) => v.id.startsWith('sample');

export function getAllVenues(): Venue[] {
  if (cachedVenues) return cachedVenues;
  cachedVenues = Object.values(venueModules)
    .map((m) => parseVenue(m.default))
    // 実在会場を上、サンプル会場を下に。各グループ内は会場名の五十音順。
    .sort((a, b) => {
      const sa = isSampleVenue(a) ? 1 : 0;
      const sb = isSampleVenue(b) ? 1 : 0;
      if (sa !== sb) return sa - sb;
      return a.name.localeCompare(b.name, 'ja');
    });
  return cachedVenues;
}

export function getVenueById(id: string): Venue | undefined {
  return getAllVenues().find((v) => v.id === id);
}

import binocularsRaw from '../../data/binoculars.json';

let cachedBinoculars: BinocularsData | null = null;
export function getBinoculars(): BinocularsData {
  if (!cachedBinoculars) cachedBinoculars = parseBinoculars(binocularsRaw);
  return cachedBinoculars;
}
