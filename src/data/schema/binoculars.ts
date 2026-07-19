import { z } from 'zod';

/**
 * 双眼鏡データスキーマ（要件定義書 §4.6）。
 * 実在製品名・アフィリエイトタグはハードコードせず、
 * data/binoculars.json にプレースホルダとして持たせ、運用者が差し替える。
 */

const MagRange = z.tuple([z.number().positive(), z.number().positive()]);

/**
 * アフィリエイト/検索URLは https:// で始まるか空文字のみ許可する。
 * 運用者が誤って javascript: や http:（非HTTPS）URLを投入しても、
 * ビルド時(validate:data / getBinoculars)で弾き、href に流入させない。
 */
const httpsOrEmpty = z
  .string()
  .refine((v) => v === '' || /^https:\/\//i.test(v), {
    message: 'URLは https:// で始めるか空文字にしてください（javascript:・非HTTPSは不可）',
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
