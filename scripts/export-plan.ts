/**
 * 俯瞰QAツール（要件 v2.0 §4.7 手順4 / §8.1）。
 *
 *   npm run export:plan -- <venueId> [patternId]
 *
 * 生成レイアウト（全座席点・ブロック輪郭・ステージ/花道/センターステージ・フロア外形）を
 * 真上からの正射影SVGに出力する。背景は透過。参照座席図と人が重ね合わせて形状を比較するためのもの。
 * 出力先: exports/{venueId}__{patternId}.svg
 *
 * 依存フリー（three非使用）。座標系: x=右, z=下（-z=ステージ側を上に描画）。
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseVenue } from '../src/data/schema/venue';
import { buildVenueModel } from '../src/engine/venueModel';
import { convexHull, type P2 } from '../src/logic/geometry2d';

const CANVAS = 1000; // 最大辺のpx
const PAD = 48;
const SEAT_R_M = 0.16; // 座席ドット半径(m)

function floorOutline(shape: string, w: number, d: number): P2[] {
  const hw = w / 2;
  const hd = d / 2;
  const k = Math.SQRT2 - 1;
  switch (shape) {
    case 'rect':
    case 'fan':
      return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
    case 'octagon':
      return [
        [hw, -hd * k], [hw * k, -hd], [-hw * k, -hd], [-hw, -hd * k],
        [-hw, hd * k], [-hw * k, hd], [hw * k, hd], [hw, hd * k],
      ];
    case 'oval': {
      const pts: P2[] = [];
      for (let i = 0; i < 64; i++) {
        const t = (i / 64) * Math.PI * 2;
        pts.push([hw * Math.cos(t), hd * Math.sin(t)]);
      }
      return pts;
    }
    default:
      return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
  }
}

function rectCorners(cx: number, cz: number, w: number, d: number): P2[] {
  return [[cx - w / 2, cz - d / 2], [cx + w / 2, cz - d / 2], [cx + w / 2, cz + d / 2], [cx - w / 2, cz + d / 2]];
}

function main() {
  const [venueId, patternArg] = process.argv.slice(2);
  if (!venueId) {
    console.error('使い方: npm run export:plan -- <venueId> [patternId]');
    console.error('  例: npm run export:plan -- nippon-budokan north_end_runway');
    const dir = join(process.cwd(), 'data', 'venues');
    console.error('  会場: ' + readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.replace('.json', '')).join(', '));
    process.exit(1);
  }

  const raw = JSON.parse(readFileSync(join(process.cwd(), 'data', 'venues', `${venueId}.json`), 'utf8'));
  const venue = parseVenue(raw);
  const model = buildVenueModel(venue, patternArg);
  const patternId = model.pattern.id;

  // ── 収集 ──
  const floor = floorOutline(venue.floor.shape, venue.floor.width, venue.floor.depth);
  const blocks = [...model.standBlocks, ...model.arenaBlocks].map((b) => ({
    id: b.id,
    area: b.area,
    color: b.color,
    sectionColor: b.sectionColor,
    seats: b.seats.map((p): P2 => [p[0], p[2]]),
    hull: convexHull(b.seats.map((p): P2 => [p[0], p[2]])),
  }));
  const stage = rectCorners(model.stage.center[0], model.stage.center[2], model.stage.size[0], model.stage.size[2]);
  const runways = model.stage.runwaySegments.map((s) => rectCorners(s.center[0], s.center[2], s.size[0], s.size[2]));
  const centerStage = model.stage.centerStage
    ? rectCorners(model.stage.centerStage.center[0], model.stage.centerStage.center[2], model.stage.centerStage.size[0], model.stage.centerStage.size[2])
    : null;

  // ── 範囲・スケール ──
  const all: P2[] = [...floor, ...stage, ...blocks.flatMap((b) => b.hull)];
  for (const r of runways) all.push(...r);
  if (centerStage) all.push(...centerStage);
  const minX = Math.min(...all.map((p) => p[0]));
  const maxX = Math.max(...all.map((p) => p[0]));
  const minZ = Math.min(...all.map((p) => p[1]));
  const maxZ = Math.max(...all.map((p) => p[1]));
  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;
  const scale = (CANVAS - 2 * PAD) / Math.max(spanX, spanZ);
  const W = spanX * scale + 2 * PAD;
  const H = spanZ * scale + 2 * PAD;
  const sx = (x: number) => (x - minX) * scale + PAD;
  const sy = (z: number) => (z - minZ) * scale + PAD;
  const poly = (pts: P2[]) => pts.map((p) => `${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join(' ');

  // ── SVG ──
  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W.toFixed(0)}" height="${H.toFixed(0)}" viewBox="0 0 ${W.toFixed(1)} ${H.toFixed(1)}" font-family="sans-serif">`);
  out.push(`<title>${venue.name} / ${model.pattern.label}（俯瞰QA・透過）</title>`);

  // グリッド（10m）
  out.push('<g stroke="#9ca3af" stroke-width="0.5" opacity="0.35">');
  const g0x = Math.ceil(minX / 10) * 10;
  for (let x = g0x; x <= maxX; x += 10) out.push(`<line x1="${sx(x).toFixed(1)}" y1="${PAD}" x2="${sx(x).toFixed(1)}" y2="${(H - PAD).toFixed(1)}"/>`);
  const g0z = Math.ceil(minZ / 10) * 10;
  for (let z = g0z; z <= maxZ; z += 10) out.push(`<line x1="${PAD}" y1="${sy(z).toFixed(1)}" x2="${(W - PAD).toFixed(1)}" y2="${sy(z).toFixed(1)}"/>`);
  out.push('</g>');
  // 原点軸
  out.push(`<g stroke="#6b7280" stroke-width="1" opacity="0.6"><line x1="${sx(0).toFixed(1)}" y1="${PAD}" x2="${sx(0).toFixed(1)}" y2="${(H - PAD).toFixed(1)}"/><line x1="${PAD}" y1="${sy(0).toFixed(1)}" x2="${(W - PAD).toFixed(1)}" y2="${sy(0).toFixed(1)}"/></g>`);

  // フロア外形
  out.push(`<polygon points="${poly(floor)}" fill="none" stroke="#374151" stroke-width="2" stroke-dasharray="6 4"/>`);

  // ブロック（実色ドット＋鮮やか輪郭）
  const seatR = Math.max(0.7, SEAT_R_M * scale);
  for (const b of blocks) {
    out.push(`<g>`);
    out.push(`<polygon points="${poly(b.hull)}" fill="${b.color}" fill-opacity="0.10" stroke="${b.color}" stroke-width="1.2"/>`);
    out.push(`<g fill="${b.sectionColor}" fill-opacity="0.85">`);
    for (const s of b.seats) out.push(`<circle cx="${sx(s[0]).toFixed(1)}" cy="${sy(s[1]).toFixed(1)}" r="${seatR.toFixed(2)}"/>`);
    out.push(`</g>`);
    // ラベル（ハル重心）
    const cx = b.hull.reduce((a, p) => a + p[0], 0) / b.hull.length;
    const cz = b.hull.reduce((a, p) => a + p[1], 0) / b.hull.length;
    out.push(`<text x="${sx(cx).toFixed(1)}" y="${sy(cz).toFixed(1)}" font-size="11" fill="#111827" text-anchor="middle" dominant-baseline="middle" paint-order="stroke" stroke="#ffffff" stroke-width="2">${b.id}</text>`);
    out.push(`</g>`);
  }

  // ステージ・花道・センターステージ
  const stageStyle = 'fill="#fbbf24" fill-opacity="0.55" stroke="#b45309" stroke-width="1.5"';
  for (const r of runways) out.push(`<polygon points="${poly(r)}" ${stageStyle}/>`);
  out.push(`<polygon points="${poly(stage)}" ${stageStyle}/>`);
  if (centerStage) out.push(`<polygon points="${poly(centerStage)}" fill="#f59e0b" fill-opacity="0.7" stroke="#b45309" stroke-width="1.5"/>`);
  {
    const scx = sx(model.stage.center[0]);
    const scy = sy(model.stage.center[2]);
    out.push(`<text x="${scx.toFixed(1)}" y="${scy.toFixed(1)}" font-size="13" font-weight="bold" fill="#7c2d12" text-anchor="middle" dominant-baseline="middle">STAGE</text>`);
  }

  // 凡例・スケール
  const seatCount = model.generatedSeatCount;
  out.push(`<g font-size="12" fill="#111827">`);
  out.push(`<text x="${PAD}" y="20" font-weight="bold">${venue.name}｜${model.pattern.label}（${patternId}）</text>`);
  out.push(`<text x="${PAD}" y="${(H - 14).toFixed(1)}" fill="#374151">生成座席数=${seatCount} / グリッド10m / 上=-z(ステージ側) / 破線=フロア外形(${venue.floor.shape} ${venue.floor.width}×${venue.floor.depth}m)</text>`);
  // 10mスケールバー
  const barX = W - PAD - 10 * scale;
  const barY = H - 30;
  out.push(`<line x1="${barX.toFixed(1)}" y1="${barY.toFixed(1)}" x2="${(W - PAD).toFixed(1)}" y2="${barY.toFixed(1)}" stroke="#111827" stroke-width="2"/>`);
  out.push(`<text x="${(barX + 5 * scale).toFixed(1)}" y="${(barY - 4).toFixed(1)}" font-size="11" fill="#111827" text-anchor="middle">10m</text>`);
  out.push(`</g>`);

  out.push('</svg>');

  const outDir = join(process.cwd(), 'exports');
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, `${venueId}__${patternId}.svg`);
  writeFileSync(outPath, out.join('\n'), 'utf8');
  console.log(`✓ 俯瞰QA図を出力: exports/${venueId}__${patternId}.svg`);
  console.log(`  会場=${venue.name} / パターン=${model.pattern.label} / 生成座席数=${seatCount} / 尺度=${scale.toFixed(2)}px/m`);
}

main();
