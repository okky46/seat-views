/**
 * 広告スロット抽象化（要件 FR-11）。
 * ・審査前はプレースホルダ表示、承認後は環境変数でタグを差し込むだけで有効化。
 * ・枠サイズを事前確保しCLSを起こさない。3Dキャンバス上へのオーバーレイは禁止（外側専用）。
 */
export interface AdSlotProps {
  slot: 'infeed' | 'display';
  /** 予約する高さ(px)。CLS防止のため常に確保する */
  minHeight?: number;
  label?: string;
}

const ADS_ENABLED = import.meta.env.PUBLIC_ADS_ENABLED === 'true';

export function AdSlot({ slot, minHeight = 100, label = '広告' }: AdSlotProps) {
  return (
    <div
      className="ad-slot"
      data-slot={slot}
      style={{ minHeight, height: minHeight }}
      aria-label="広告枠"
    >
      {ADS_ENABLED ? (
        // 承認後：ここに AdSense の <ins class="adsbygoogle"> を差し込む（運用時に実装）
        <div className="ad-slot__live" />
      ) : (
        <div className="ad-slot__placeholder">
          <span className="ad-slot__tag">{label}</span>
          <span className="ad-slot__note">広告枠（審査承認後に表示されます）</span>
        </div>
      )}
    </div>
  );
}
