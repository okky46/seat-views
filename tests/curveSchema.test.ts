import { describe, it, expect } from 'vitest';
import { CurveSchema } from '@/data/schema/venue';
import { arcSweepDeg, isValidCurveSpan } from '@/logic/vec';

const curve = (arcStartDeg: number, arcEndDeg: number) => ({
  centerX: 0,
  centerZ: 0,
  radius: 40,
  arcStartDeg,
  arcEndDeg,
});

describe('arcSweepDeg（+方向スイープ, [0,360)）', () => {
  it('0°跨ぎ・通常・境界', () => {
    expect(arcSweepDeg(350, 10)).toBe(20); // 0°跨ぎの短い弧
    expect(arcSweepDeg(60, 120)).toBe(60);
    expect(arcSweepDeg(0, 270)).toBe(270);
    expect(arcSweepDeg(0, 360)).toBe(0); // degenerate
  });
});

describe('CurveSchema: 長すぎる/degenerate な弧を検証で拒否（Codex X）', () => {
  it('0<sweep<180 は許可', () => {
    expect(() => CurveSchema.parse(curve(60, 120))).not.toThrow(); // 60°
    expect(() => CurveSchema.parse(curve(350, 10))).not.toThrow(); // 20°(0°跨ぎ)
    expect(() => CurveSchema.parse(curve(240, 300))).not.toThrow(); // 60°
  });

  it('sweep>=180 と degenerate(0/360) は拒否', () => {
    expect(() => CurveSchema.parse(curve(0, 360))).toThrow(); // 0°(全周潰れ)
    expect(() => CurveSchema.parse(curve(0, 270))).toThrow(); // 270°
    expect(() => CurveSchema.parse(curve(0, 180))).toThrow(); // 180°(境界・両義)
    expect(() => CurveSchema.parse(curve(45, 45))).toThrow(); // 0°
  });

  it('isValidCurveSpan が一致', () => {
    expect(isValidCurveSpan(60, 120)).toBe(true);
    expect(isValidCurveSpan(0, 270)).toBe(false);
    expect(isValidCurveSpan(0, 360)).toBe(false);
  });

  it('逆順の端点は「補角の長い弧」として拒否される（仕様・CCW昇順で書く）', () => {
    // 120→60 は補角300°、10→350 は補角340° と解釈され拒否。
    // 意図した短い弧は 60→120 / 350→10 と +方向昇順で書き、席の向きは seatNumbering で表す。
    expect(isValidCurveSpan(120, 60)).toBe(false);
    expect(isValidCurveSpan(10, 350)).toBe(false);
    expect(() => CurveSchema.parse(curve(120, 60))).toThrow();
    // 正しい書き方（昇順）は許可される
    expect(() => CurveSchema.parse(curve(60, 120))).not.toThrow();
    expect(() => CurveSchema.parse(curve(350, 10))).not.toThrow();
  });
});
