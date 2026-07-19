import type { BinocularsData, SearchEntry } from '@/data/schema/binoculars';

/**
 * 検索クエリ型リンクのURL組み立て（要件定義書 §4.6）。
 * アフィリエイトタグの付与は共通関数で行い、実タグはデータ側プレースホルダ。
 */
export function buildSearchUrl(
  entry: SearchEntry,
  mall: 'amazon' | 'rakuten',
  affiliate: BinocularsData['affiliate'],
): string {
  const q = encodeURIComponent(entry.searchQuery);
  if (mall === 'amazon') {
    const base = affiliate.amazonSearchBase || 'https://www.amazon.co.jp/s';
    const tag = affiliate.amazonTag ? `&tag=${encodeURIComponent(affiliate.amazonTag)}` : '';
    return `${base}?k=${q}${tag}`;
  }
  const base = affiliate.rakutenSearchBase || 'https://search.rakuten.co.jp/search/mall/';
  const scid = affiliate.rakutenScid ? `?scid=${encodeURIComponent(affiliate.rakutenScid)}` : '';
  return `${base}${q}/${scid}`;
}

/** 距離帯の推奨倍率レンジと重なるエントリを優先度順に並べる */
export function pickEntriesForRange(
  data: BinocularsData,
  lower: number,
  upper: number,
): BinocularsData['entries'] {
  const overlaps = (a: [number, number], b: [number, number]) =>
    a[0] <= b[1] && b[0] <= a[1];
  return [...data.entries]
    .filter((e) => overlaps(e.magnificationRange, [lower, upper]))
    .sort((a, b) => a.priority - b.priority);
}
