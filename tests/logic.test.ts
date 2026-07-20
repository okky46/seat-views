import { describe, it, expect } from 'vitest';
import { visualAngleDeg, apparentHeightPx, apparentSizePhrase } from '@/logic/apparentSize';
import { recommendBinocular, apparentDistance } from '@/logic/binoculars';
import { distanceBreakdown, eyePosition } from '@/logic/distance';
import { encodeState, decodeState } from '@/logic/urlState';

describe('visualAngleDeg', () => {
  it('θ = 2·atan(h/2d)', () => {
    // h=1.6, d=10 → 2*atan(0.08) ≈ 9.15deg
    expect(visualAngleDeg(1.6, 10)).toBeCloseTo(9.146, 2);
  });
  it('距離が2倍で視角はほぼ半分（小角近似）', () => {
    const a = visualAngleDeg(1.6, 50);
    const b = visualAngleDeg(1.6, 100);
    expect(b / a).toBeGreaterThan(0.49);
    expect(b / a).toBeLessThan(0.51);
  });
});

describe('apparentHeightPx', () => {
  it('近いほどpxが大きい', () => {
    expect(apparentHeightPx(1.6, 10)).toBeGreaterThan(apparentHeightPx(1.6, 100));
  });
});

describe('apparentSizePhrase', () => {
  it('距離帯ごとに文言が変わる', () => {
    expect(apparentSizePhrase(10)).toContain('表情');
    expect(apparentSizePhrase(200)).toContain('豆粒');
  });
});

describe('recommendBinocular (§5.2)', () => {
  it('距離92m → 8〜12倍、防振推奨、10倍相当の見かけ距離', () => {
    const r = recommendBinocular(92);
    // lower=ceil(92/15)=7, upper=ceil(92/8)=12
    expect(r.lower).toBe(7);
    expect(r.upper).toBe(12);
    expect(r.needsStabilized).toBe(true); // 12 > 10
    expect(apparentDistance(92, 10)).toBeCloseTo(9.2, 3);
  });

  it('近距離は肉眼OK', () => {
    const r = recommendBinocular(30);
    // lower=ceil(30/15)=2 (<4) → nakedEyeOk
    expect(r.nakedEyeOk).toBe(true);
  });

  it('中距離は手持ちレンジ', () => {
    const r = recommendBinocular(60);
    // lower=4, upper=ceil(60/8)=8 → 防振不要
    expect(r.needsStabilized).toBe(false);
    expect(r.displayLower).toBe(4);
    expect(r.displayUpper).toBe(8);
  });
});

describe('distanceBreakdown', () => {
  it('水平・垂直・直線が整合', () => {
    const eye = eyePosition([0, 1.2, 0], false); // y=2.3
    const target: [number, number, number] = [3, 5.3, 4]; // 水平5, 垂直3
    const d = distanceBreakdown(eye, target);
    expect(d.horizontal).toBeCloseTo(5, 6);
    expect(d.vertical).toBeCloseTo(3, 6);
    expect(d.straight).toBeCloseTo(Math.hypot(5, 3), 6);
  });
});

describe('urlState round-trip (FR-10)', () => {
  it('encode→decode で状態が保存される', () => {
    const state = {
      stage: 'end_with_runway',
      area: 'arena' as const,
      block: 'C3',
      row: 5,
      seat: 12,
      light: 'show' as const,
      perf: 'center',
      ph: 160,
      standing: true,
      crowd: false,
    };
    const decoded = decodeState(encodeState(state));
    expect(decoded).toEqual(state);
  });

  it('例示URLのクエリを解釈できる', () => {
    const params = new URLSearchParams(
      'stage=end_with_runway&area=arena&block=C3&row=5&seat=12&light=show&perf=center',
    );
    const s = decodeState(params);
    expect(s.block).toBe('C3');
    expect(s.row).toBe(5);
    expect(s.seat).toBe(12);
    expect(s.light).toBe('show');
  });
});
