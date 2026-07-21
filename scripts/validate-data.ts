/**
 * data/ 以下の静的JSONを検証する（要件 §8: CIで検証）。
 * 実行: npm run validate:data
 *
 * 検証内容：
 *  A. zodスキーマ（型・参照整合）
 *  B. 座席座標の健全性（NaNが出ない）
 *  C. 幾何干渉（要件 v2.0 §4.7 / FR-13 受け入れ基準2）：
 *     1 座席×ステージ/花道/センターステージ/構造物 干渉
 *     2 座席がフロア／建物外形の内側
 *     3 ブロック同士の重なり
 *     4 座席とステージ構造物の最低クリアランス
 *  D. 双眼鏡データ
 *
 * 幾何干渉(error)が1件でもあれば非ゼロ終了する。
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseVenue } from '../src/data/schema/venue';
import { parseBinoculars } from '../src/data/schema/binoculars';
import { seatPosition, blockSeatCount } from '../src/logic/seatCoords';
import { checkVenueGeometry, type Violation } from '../src/logic/venueGeometry';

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

function printViolations(venueId: string, vios: Violation[]): number {
  const errs = vios.filter((v) => v.severity === 'error');
  const infos = vios.filter((v) => v.severity === 'info');

  const byKind = (list: Violation[]) => {
    const m = new Map<string, Violation[]>();
    for (const v of list) {
      const k = v.kind;
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(v);
    }
    return m;
  };

  if (errs.length > 0) {
    console.error(`  ✗ 幾何干渉 error: ${errs.length}件`);
    for (const [kind, list] of byKind(errs)) {
      console.error(`    [${kind}] ${list.length}件`);
      // ブロック単位に集約して代表を出す（座席単位で数百件出るのを防ぐ）
      const seen = new Set<string>();
      for (const v of list) {
        const key = `${v.patternId ?? '-'}/${v.blockId}/${v.otherId ?? '-'}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const cnt = list.filter(
          (x) => `${x.patternId ?? '-'}/${x.blockId}/${x.otherId ?? '-'}` === key,
        ).length;
        console.error(
          `      - [pattern:${v.patternId ?? '共通'}] ${v.message}${cnt > 1 ? ` ほか計${cnt}席` : ''}`,
        );
      }
    }
  }
  if (infos.length > 0) {
    console.log(`  ⓘ 参考(info): ${infos.length}件`);
    const seen = new Set<string>();
    for (const v of infos) {
      const key = `${v.kind}/${v.patternId ?? '-'}/${v.blockId}/${v.otherId ?? '-'}`;
      if (seen.has(key)) continue;
      seen.add(key);
      console.log(`      - [${v.kind}] ${v.message}`);
    }
  }
  if (errs.length === 0 && infos.length === 0) {
    console.log('  ✓ 幾何干渉なし');
  }
  return errs.length;
}

// 会場データ
const venueDir = join(root, 'data', 'venues');
for (const file of readdirSync(venueDir).filter((f) => f.endsWith('.json'))) {
  let geomErrors = 0;
  check(`venue: ${file}`, () => {
    const raw = JSON.parse(readFileSync(join(venueDir, file), 'utf8'));
    const venue = parseVenue(raw);

    // A. 参照整合
    for (const p of venue.stagePatterns) {
      if (p.arenaLayoutId && !venue.arenaLayouts.some((a) => a.id === p.arenaLayoutId)) {
        throw new Error(`stagePattern ${p.id} が未定義の arenaLayoutId=${p.arenaLayoutId} を参照`);
      }
    }
    if (
      venue.defaultStagePatternId &&
      !venue.stagePatterns.some((p) => p.id === venue.defaultStagePatternId)
    ) {
      throw new Error(`defaultStagePatternId=${venue.defaultStagePatternId} が存在しない`);
    }

    // B. 座席座標の健全性
    const allBlocks = [
      ...venue.stands.flatMap((s) => s.blocks),
      ...venue.arenaLayouts.flatMap((a) => a.blocks),
    ];
    for (const b of allBlocks) {
      for (const row of [1, b.rows]) {
        for (const seat of [1, b.seatsPerRow]) {
          const p = seatPosition(b, { row, seat });
          if (p.some((n) => !Number.isFinite(n))) {
            throw new Error(`block ${b.id} の座席(${row},${seat})座標がNaN`);
          }
        }
      }
    }
    const standSeats = venue.stands
      .flatMap((s) => s.blocks)
      .reduce((a, b) => a + blockSeatCount(b), 0);
    console.log(`  → スタンド座席数=${standSeats}, capacity=${venue.capacity}`);

    // C. 幾何干渉
    const vios = checkVenueGeometry(venue);
    geomErrors = printViolations(venue.id, vios);
  });
  if (geomErrors > 0) errors++;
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
