import { describe, it, expect } from 'vitest';
import { parseBinoculars } from '@/data/schema/binoculars';

const base = {
  affiliate: { amazonTag: '', rakutenScid: '' },
  entries: [
    {
      type: 'product',
      magnificationRange: [8, 10],
      productName: 'X',
    },
  ],
};

describe('binoculars schema: アフィリエイトURL検証（Codex #6）', () => {
  it('空文字とhttps URLは許可', () => {
    const data = parseBinoculars({
      ...base,
      entries: [
        { ...base.entries[0], affiliateUrlAmazon: '', affiliateUrlRakuten: 'https://example.com/x' },
      ],
    });
    expect(data.entries).toHaveLength(1);
  });

  it('javascript: URL は拒否', () => {
    expect(() =>
      parseBinoculars({
        ...base,
        entries: [{ ...base.entries[0], affiliateUrlAmazon: 'javascript:alert(1)' }],
      }),
    ).toThrow();
  });

  it('非HTTPS(http:) URL は拒否', () => {
    expect(() =>
      parseBinoculars({
        ...base,
        entries: [{ ...base.entries[0], affiliateUrlRakuten: 'http://example.com' }],
      }),
    ).toThrow();
  });
});
