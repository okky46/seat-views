import { describe, it, expect } from 'vitest';
import { parseBinoculars, isAllowedAffiliateUrl } from '@/data/schema/binoculars';

const base = {
  affiliate: { amazonTag: '', rakutenScid: '' },
  entries: [{ type: 'product', magnificationRange: [8, 10], productName: 'X' }],
};

describe('isAllowedAffiliateUrl（Codex #D: 許可ホスト/認証情報/スキーム）', () => {
  it('空文字と許可ホスト(Amazon/楽天, サブドメイン含む)のhttpsは許可', () => {
    expect(isAllowedAffiliateUrl('')).toBe(true);
    expect(isAllowedAffiliateUrl('https://www.amazon.co.jp/dp/ABC')).toBe(true);
    expect(isAllowedAffiliateUrl('https://amzn.to/xyz')).toBe(true);
    expect(isAllowedAffiliateUrl('https://hb.afl.rakuten.co.jp/hgc/xxx')).toBe(true);
    expect(isAllowedAffiliateUrl('https://a.r10.to/abc')).toBe(true);
  });

  it('非HTTPS・javascript:・認証情報付き・想定外ホスト・不正URLは拒否', () => {
    expect(isAllowedAffiliateUrl('http://www.amazon.co.jp/')).toBe(false); // 非HTTPS
    expect(isAllowedAffiliateUrl('javascript:alert(1)')).toBe(false);
    expect(isAllowedAffiliateUrl('https://user:pass@www.amazon.co.jp/')).toBe(false); // 認証情報
    expect(isAllowedAffiliateUrl('https://evil.example/')).toBe(false); // 想定外ホスト
    expect(isAllowedAffiliateUrl('https://amazon.co.jp.evil.com/')).toBe(false); // サフィックス偽装
    expect(isAllowedAffiliateUrl('not a url')).toBe(false);
  });
});

describe('binoculars schema でのURL検証', () => {
  it('許可URL/空文字を含むデータはパスできる', () => {
    const data = parseBinoculars({
      ...base,
      entries: [
        {
          ...base.entries[0],
          affiliateUrlAmazon: 'https://www.amazon.co.jp/dp/ABC',
          affiliateUrlRakuten: '',
        },
      ],
    });
    expect(data.entries).toHaveLength(1);
  });

  it('想定外ホストのURLはスキーマ検証で拒否', () => {
    expect(() =>
      parseBinoculars({
        ...base,
        entries: [{ ...base.entries[0], affiliateUrlAmazon: 'https://evil.example/x' }],
      }),
    ).toThrow();
  });
});
