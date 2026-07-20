import { z } from 'zod';
import { arcSweepDeg, MAX_CURVE_SPAN_DEG } from '@/logic/vec';

/**
 * 会場データスキーマ（要件定義書 §4.2）。
 *
 * 座標系は「アリーナフロア中心を原点、床面を y=0、単位はメートル」。
 * 方位角(facing / arcStartDeg 等)はすべて度数で、+z 軸を 0 度とする。
 *
 * このスキーマは実装の起点である。フィールドの「意図」を変えないこと。
 */

const Vec3 = z.tuple([z.number(), z.number(), z.number()]);
const Vec2 = z.tuple([z.number(), z.number()]);

export const Confidence = z.enum(['official', 'measured', 'estimated']);
export type Confidence = z.infer<typeof Confidence>;

/**
 * 湾曲スタンドの円弧定義。
 * arcStart→arcEnd は +方向(CCW)のスイープとして解釈する。
 * 1ブロックのスパンは 0°超〜180°未満に限る（degenerate な 0/360 や長すぎる弧は分割する）。
 */
export const CurveSchema = z
  .object({
    centerX: z.number(),
    centerZ: z.number(),
    radius: z.number().positive(),
    arcStartDeg: z.number(),
    arcEndDeg: z.number(),
  })
  .refine((c) => {
    const sweep = arcSweepDeg(c.arcStartDeg, c.arcEndDeg);
    return sweep > 0 && sweep < MAX_CURVE_SPAN_DEG;
  }, {
    message:
      `湾曲ブロックは arcStart→arcEnd を +方向(CCW)昇順で、スパン 0°超〜${MAX_CURVE_SPAN_DEG}°未満で書いてください。` +
      `席の並び向き（どちら端が1番か）は seatNumbering で表すため、端点を逆順(例 120→60)にする必要はありません` +
      `（逆順は補角の長い弧と解釈され拒否されます）。0/360°や180°以上の弧は複数ブロックに分割してください`,
  });
export type Curve = z.infer<typeof CurveSchema>;

/** 座席ブロック（直線 or 湾曲） */
export const BlockSchema = z.object({
  id: z.string(),
  /**
   * 直線ブロック: 1列目1番席の座席座標 [x,y,z]（§4.3）。
   * 湾曲ブロック: x/z は curve から決まるため使用されず、origin[1]（y）= 座面高の基準のみ有効。
   */
  origin: Vec3,
  /** ブロック正面方向(度, +z基準)。座席が向く方向 */
  facing: z.number(),
  rows: z.number().int().positive(),
  seatsPerRow: z.number().int().positive(),
  /** 列間隔(m) */
  rowPitch: z.number().positive(),
  /** 席間隔(m) */
  seatPitch: z.number().positive(),
  /** 1列ごとの段差(m)。フラットなら 0 */
  riserPerRow: z.number().default(0),
  /** 列ラベルの付け方 */
  rowLabels: z.enum(['numeric', 'alpha', 'custom']).default('numeric'),
  /** 席番号の付番規則。日本の会場は center-out(中央振り分け) を要サポート */
  seatNumbering: z.enum(['ltr', 'rtl', 'center-out']).default('ltr'),
  /** 湾曲ブロックのみ。null で直線ブロック */
  curve: CurveSchema.nullable().default(null),
  /** 表示用の色（俯瞰ビューのブロック色分け。未指定ならエンジンが自動割当） */
  color: z.string().optional(),
});
export type Block = z.infer<typeof BlockSchema>;

/** スタンド（常設 or 可動の座席群） */
export const StandSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(['fixed', 'retractable']).default('fixed'),
  blocks: z.array(BlockSchema).min(1),
});
export type Stand = z.infer<typeof StandSchema>;

/** 演者位置プリセット */
export const PerformerPresetSchema = z.object({
  id: z.string(),
  label: z.string(),
  pos: Vec3,
});
export type PerformerPreset = z.infer<typeof PerformerPresetSchema>;

/** 花道・センターステージ定義 */
export const RunwaySchema = z.object({
  path: z.array(Vec2).min(2),
  width: z.number().positive(),
  height: z.number(),
  centerStage: z
    .object({ at: Vec2, width: z.number().positive(), depth: z.number().positive() })
    .optional(),
});
export type Runway = z.infer<typeof RunwaySchema>;

export const StagePatternType = z.enum([
  'end',
  'end_with_runway',
  'center',
  'back_stage',
  'theater',
]);
export type StagePatternType = z.infer<typeof StagePatternType>;

/** ステージ配置パターン（FR-08） */
export const StagePatternSchema = z.object({
  id: z.string(),
  type: StagePatternType,
  label: z.string(),
  stage: z.object({
    origin: Vec3,
    width: z.number().positive(),
    depth: z.number().positive(),
    height: z.number(),
  }),
  runway: RunwaySchema.optional(),
  /** 距離計算のデフォルト基準点（センターマイク） */
  micCenter: Vec3,
  performerPresets: z.array(PerformerPresetSchema).min(1),
  /** 対応するアリーナレイアウトの id（arenaLayouts を参照） */
  arenaLayoutId: z.string().optional(),
  confidence: Confidence.default('estimated'),
  notes: z.string().optional(),
  /** 見切れ(視界不良)になりやすい座席帯のメモ（該当ブロック選択時に警告） */
  obstructedBlockIds: z.array(z.string()).optional(),
  sources: z.array(z.string()).default([]),
});
export type StagePattern = z.infer<typeof StagePatternSchema>;

/** アリーナ席レイアウト（ステージパターンごとに切替） */
export const ArenaLayoutSchema = z.object({
  id: z.string(),
  blocks: z.array(BlockSchema).min(1),
  confidence: Confidence.default('estimated'),
  sources: z.array(z.string()).default([]),
});
export type ArenaLayout = z.infer<typeof ArenaLayoutSchema>;

/** 主要構造物（遮蔽・目印。FR-13 / §5.3） */
export const LandmarkSchema = z.object({
  id: z.string(),
  kind: z.enum(['screen', 'pa', 'light_tower', 'pillar', 'roof_edge', 'generic']),
  label: z.string().optional(),
  pos: Vec3,
  size: Vec3,
});
export type Landmark = z.infer<typeof LandmarkSchema>;

export const VenueSchema = z.object({
  id: z.string(),
  name: z.string(),
  nameEn: z.string().optional(),
  location: z.string(),
  capacity: z.number().int().positive(),
  /** 屋内/屋外。屋外は照明プリセットにスカイボックス連動を使う（FR-05拡張） */
  environment: z.enum(['indoor', 'outdoor']).default('indoor'),
  floor: z.object({
    shape: z.enum(['rect', 'oval', 'octagon', 'fan']),
    width: z.number().positive(),
    depth: z.number().positive(),
  }),
  /** 天井高（演出・スケール感） */
  roofHeight: z.number().positive(),
  /** その会場らしさを構成する要素の説明リスト（FR-13） */
  landmarkNotes: z.array(z.string()).default([]),
  /** 描画するランドマークジオメトリ */
  landmarks: z.array(LandmarkSchema).default([]),
  stands: z.array(StandSchema).default([]),
  stagePatterns: z.array(StagePatternSchema).min(1),
  arenaLayouts: z.array(ArenaLayoutSchema).default([]),
  /** デフォルト表示パターン id（未指定なら先頭） */
  defaultStagePatternId: z.string().optional(),
  dataMeta: z.object({
    dimensionSources: z
      .array(
        z.object({
          field: z.string(),
          source: z.string(),
          confidence: Confidence,
        }),
      )
      .default([]),
    lastReviewed: z.string(),
    disclaimer: z.boolean().default(true),
  }),
});
export type Venue = z.infer<typeof VenueSchema>;

export function parseVenue(data: unknown): Venue {
  return VenueSchema.parse(data);
}
