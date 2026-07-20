/**
 * data/ 以下の静的JSONを zod スキーマで検証する（要件 §8: CIで検証）。
 * 実行: npm run validate:data
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseVenue } from '../src/data/schema/venue';
import { parseBinoculars } from '../src/data/schema/binoculars';
import {
  seatPosition,
  blockSeatCount,
} from '../src/logic/seatCoords';

const root = process.cwd();
let errors = 0;

function check(label: string, fn: () => void) {
  try {
    fn();
    console.log(`✓ ${label}`);
  } catch (e) {
    errors++;
    console.error(`✗ ${label}`);
    console.error(e instanceof Error ? e.message : e);
  }
}

// 会場データ
const venueDir = join(root, 'data', 'venues');
for (const file of readdirSync(venueDir).filter((f) => f.endsWith('.json'))) {
  check(`venue: ${file}`, () => {
    const raw = JSON.parse(readFileSync(join(venueDir, file), 'utf8'));
    const venue = parseVenue(raw);

    // ステージパターンが参照する arenaLayoutId が存在するか
    for (const p of venue.stagePatterns) {
      if (p.arenaLayoutId && !venue.arenaLayouts.some((a) => a.id === p.arenaLayoutId)) {
        throw new Error(`stagePattern ${p.id} が未定義の arenaLayoutId=${p.arenaLayoutId} を参照`);
      }
    }
    // defaultStagePatternId の存在確認
    if (
      venue.defaultStagePatternId &&
      !venue.stagePatterns.some((p) => p.id === venue.defaultStagePatternId)
    ) {
      throw new Error(`defaultStagePatternId=${venue.defaultStagePatternId} が存在しない`);
    }

    // 全ブロックの座席座標が算出可能か（NaN が出ないこと）
    let total = 0;
    const allBlocks = [
      ...venue.stands.flatMap((s) => s.blocks),
      ...venue.arenaLayouts.flatMap((a) => a.blocks),
    ];
    for (const b of allBlocks) {
      total += blockSeatCount(b);
      for (const row of [1, b.rows]) {
        for (const seat of [1, b.seatsPerRow]) {
          const p = seatPosition(b, { row, seat });
          if (p.some((n) => !Number.isFinite(n))) {
            throw new Error(`block ${b.id} の座席(${row},${seat})座標がNaN`);
          }
        }
      }
    }
    console.log(`  → 常設スタンド総座席数(パターン非依存分): 参考値`);
    const standSeats = venue.stands.flatMap((s) => s.blocks).reduce((a, b) => a + blockSeatCount(b), 0);
    console.log(`  → スタンド座席数=${standSeats}, capacity=${venue.capacity}`);
  });
}

// 双眼鏡データ
check('binoculars.json', () => {
  const raw = JSON.parse(readFileSync(join(root, 'data', 'binoculars.json'), 'utf8'));
  const data = parseBinoculars(raw);
  if (data.entries.length === 0) throw new Error('entries が空');
});

if (errors > 0) {
  console.error(`\n${errors} 件のデータ検証エラー`);
  process.exit(1);
}
console.log('\nすべてのデータ検証を通過');
