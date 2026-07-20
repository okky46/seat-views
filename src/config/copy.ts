/**
 * UI文言・換算文言（要件定義書 §5.1, NFR-05）。
 * 将来のi18nに備え、すべての表示文字列をここに集約する。
 * 免責・注意書きは正確さ優先、マイクロコピーは堅くしすぎない（§6.3）。
 */

export const copy = {
  siteName: 'SeatView（仮）',
  tagline: '座席番号だけで「その席からの見え方」を数秒で',

  disclaimerShort: '本サービスは各会場・興行主とは無関係の非公式サービスです。',
  disclaimerLong:
    '表示はすべて公開情報に基づく近似・推定であり、実際の座席位置・ステージ構成・見え方とは異なる場合があります。チケット購入等の判断は自己責任で行ってください。',

  arenaNotice: 'アリーナ構成は公演ごとに異なります。表示は代表的な例です。',
  estimatedNotice: 'このデータには推定値が含まれます（信頼度: 推定）。',
  arenaApproxFallback: 'このパターンではアリーナ座席指定は概算です（ブロック中央視点）。',

  // 見かけサイズ換算文（距離帯ごと。thresholds.apparentSizeBands の phraseKey と対応）
  apparentSizePhrases: {
    band_0_15: '表情までしっかり見える距離',
    band_15_40: '顔の判別はできるが表情は厳しい',
    band_40_80: '腕を伸ばした親指の爪くらいのサイズ',
    band_80_150: '小指の爪くらい。肉眼では誰か判別困難',
    band_150_up: '豆粒サイズ。双眼鏡必須！',
  } as Record<string, string>,

  // 双眼鏡レコメンド文
  binocular: {
    nakedEyeOk: '肉眼でも十分／オペラグラス程度でOK',
    stabilizedRecommended: '10倍超は防振モデル推奨',
    prLabel: 'PR',
    adLabel: '広告',
    findButton: '双眼鏡を探す',
    moreSearch: 'もっと探す',
    reportBroken: 'リンク切れを報告',
  },

  // 操作ヒント
  hints: {
    tapBlock: 'カラフルなブロックをタップして座席をえらぶ',
    firstVisit:
      'ブロックをタップ → 列・席番号を入れると、その席からの見え方に切り替わります。指1本で回転、2本指でズーム。',
  },

  ui: {
    chooseSeat: '座席をえらぶ',
    orbitMode: '俯瞰',
    seatMode: '座席視点',
    standing: '立ち見想定',
    crowd: '前の観客',
    stagePattern: 'ステージ配置',
    lighting: '照明',
    performer: '演者',
    performerHeight: '演者の身長',
    measurement: '計測',
    distance: '距離',
    apparentSize: '見かけの大きさ',
    visualAngle: '視角',
    recommend: '双眼鏡',
    share: 'この席を共有',
    copied: 'URLをコピーしました',
    resetView: '俯瞰に戻る',
  },

  lightingPresets: {
    full: 'フルライト',
    before: '開演前',
    show: '公演中',
    penlight: '暗転＋ペンライト',
    daytime: '日中',
    dusk: '夕暮れ',
    night: '夜公演',
  } as Record<string, string>,
} as const;

export type Copy = typeof copy;
