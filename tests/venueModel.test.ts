import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseVenue } from '@/data/schema/venue';
import { buildVenueModel, findSeat } from '@/engine/venueModel';

const venue = parseVenue(
  JSON.parse(readFileSync(join(process.cwd(), 'data/venues/sample-arena.json'), 'utf8')),
);

describe('buildVenueModel', () => {
  it('デフォルトパターンで常設スタンド+アリーナのブロックを生成', () => {
    const m = buildVenueModel(venue);
    expect(m.pattern.id).toBe('end_with_runway');
    expect(m.standBlocks.length).toBeGreaterThan(0);
    expect(m.arenaBlocks.length).toBeGreaterThan(0);
    expect(m.generatedSeatCount).toBeGreaterThan(1000);
  });

  it('ステージパターン切替でアリーナブロックが再生成される（FR-08）', () => {
    const endRunway = buildVenueModel(venue, 'end_with_runway');
    const center = buildVenueModel(venue, 'center');
    // アリーナのブロックID集合がパターンで変わる
    const idsA = endRunway.arenaBlocks.map((b) => b.id).sort();
    const idsB = center.arenaBlocks.map((b) => b.id).sort();
    expect(idsA).not.toEqual(idsB);
    // 花道ありパターンでは中央列(C)が抜けている
    expect(idsA).not.toContain('C1');
    // 常設スタンドはパターン非依存で不変
    expect(endRunway.standBlocks.map((b) => b.id)).toEqual(
      center.standBlocks.map((b) => b.id),
    );
  });

  it('各ブロックのタップ用ボックスが有限サイズ', () => {
    const m = buildVenueModel(venue);
    for (const b of [...m.standBlocks, ...m.arenaBlocks]) {
      expect(b.box.size.every((s) => Number.isFinite(s) && s > 0)).toBe(true);
    }
  });

  it('findSeat は範囲外を弾く（FR-03 バリデーション）', () => {
    const m = buildVenueModel(venue);
    const block = m.standBlocks[0];
    expect(findSeat(m, 'stand', block.id, 1, 1)).not.toBeNull();
    expect(findSeat(m, 'stand', block.id, block.rows + 1, 1)).toBeNull();
    expect(findSeat(m, 'stand', block.id, 1, block.seatsPerRow + 1)).toBeNull();
    expect(findSeat(m, 'stand', 'NO_SUCH', 1, 1)).toBeNull();
  });
});
