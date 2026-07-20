import { z } from 'zod';

/**
 * 双眼鏡データスキーマ（要件定義書 §4.6）。
 * 実在製品名・アフィリエイトタグはハードコードせず、
 * data/binoculars.json にプレースホルダとして持たせ、運用者が差し替える。
 */

const MagRange = z.tuple([z.number().positive(), z.number().positive()]);

/**
 * アフィリエイト/検索URLの許可ホスト（Amazon / 楽天の登録可能ドメイン）。
 * サブドメイン（www., hb.afl.rakuten.co.jp 等）も許可する。運用で他モールを使う場合はここに追加。
 */
export const AFFILIATE_HOST_ALLOWLIST = [
  'amazon.co.jp',
  'amazon.com',
  'amzn.to',
  'amzn.asia',
  'rakuten.co.jp',
  'r10.to',
] as const;

/**
 * アフィリエイト/検索URLを厳格に検証する（Codex #D）。
 * 空文字 or「https:・認証情報なし・許可ホスト」のみ通す。
 * 運用者が javascript:・http:・`https://user:pass@…`・想定外ホストを投入しても
 * ビルド時(validate:data / getBinoculars)で弾き、href に流入させない。
 */
export function isAllowedAffiliateUrl(v: string): boolean {
  if (v === '') return true;
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:') return false;
  if (u.username !== '' || u.password !== '') return false; // 認証情報付きは拒否
  const host = u.hostname.toLowerCase();
  return AFFILIATE_HOST_ALLOWLIST.some((h) => host === h || host.endsWith('.' + h));
}

const httpsOrEmpty = z.string().refine(isAllowedAffiliateUrl, {
  message:
    'URLは空文字、または https:・認証情報なし・許可ホスト(Amazon/楽天)のみ許可されます',
});

const BaseFields = {
  magnificationRange: MagRange,
  isImageStabilized: z.boolean().default(false),
  comment: z.string().default(''),
  /** 表示順（小さいほど上） */
  priority: z.number().default(100),
};

export const ProductEntrySchema = z.object({
  type: z.literal('product'),
  ...BaseFields,
  productName: z.string(),
  /** プレースホルダ可（運用者が差し替え）。空 or https:// のみ */
  affiliateUrlAmazon: httpsOrEmpty.default(''),
  affiliateUrlRakuten: httpsOrEmpty.default(''),
  priceBand: z.string().default(''),
});
export type ProductEntry = z.infer<typeof ProductEntrySchema>;

export const SearchEntrySchema = z.object({
  type: z.literal('search'),
  ...BaseFields,
  searchQuery: z.string(),
  /** 遷移先モール */
  malls: z.array(z.enum(['amazon', 'rakuten'])).default(['amazon', 'rakuten']),
});
export type SearchEntry = z.infer<typeof SearchEntrySchema>;

export const BinocularEntrySchema = z.discriminatedUnion('type', [
  ProductEntrySchema,
  SearchEntrySchema,
]);
export type BinocularEntry = z.infer<typeof BinocularEntrySchema>;

export const BinocularsDataSchema = z.object({
  /** アフィリエイトタグ（プレースホルダ。運用者が差し替え） */
  affiliate: z.object({
    amazonTag: z.string().default(''),
    rakutenScid: z.string().default(''),
    amazonSearchBase: httpsOrEmpty.default('https://www.amazon.co.jp/s'),
    rakutenSearchBase: httpsOrEmpty.default('https://search.rakuten.co.jp/search/mall/'),
  }),
  entries: z.array(BinocularEntrySchema),
});
export type BinocularsData = z.infer<typeof BinocularsDataSchema>;

export function parseBinoculars(data: unknown): BinocularsData {
  return BinocularsDataSchema.parse(data);
}
