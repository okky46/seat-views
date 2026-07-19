import { useState } from 'react';
import { copy } from '@/config/copy';
import type { BinocularsData, BinocularEntry } from '@/data/schema/binoculars';
import { buildSearchUrl, pickEntriesForRange } from '@/logic/affiliate';
import type { BinocularRecommendation } from '@/logic/binoculars';

/**
 * 双眼鏡レコメンドパネル（FR-07）。
 * ・初期画面/HUDには商品を並べず、「双眼鏡を探す」で開く（表示タイミング仕様）。
 * ・推奨レンジの商品を最上部、他レンジは折りたたみ。
 * ・PR/広告ラベル必須（ステマ規制）。rel="sponsored noopener"。
 */
export function BinocularsPanel({
  data,
  rec,
  onClose,
}: {
  data: BinocularsData;
  rec: BinocularRecommendation;
  onClose: () => void;
}) {
  const [showOthers, setShowOthers] = useState(false);

  const recommended = pickEntriesForRange(data, rec.displayLower, rec.displayUpper);
  const recommendedIds = new Set(recommended.map((e) => JSON.stringify(e.magnificationRange) + e.type));
  const others = data.entries
    .filter((e) => !recommendedIds.has(JSON.stringify(e.magnificationRange) + e.type))
    .sort((a, b) => a.priority - b.priority);

  return (
    <div className="sheet-overlay" role="dialog" aria-modal="true" aria-label="双眼鏡を探す">
      <div className="binoc">
        <div className="binoc__head">
          <div>
            <div className="binoc__title">{copy.binocular.findButton}</div>
            <div className="binoc__rec">
              この席の推奨: <b>{rec.nakedEyeOk ? copy.binocular.nakedEyeOk : `${rec.displayLower}〜${rec.displayUpper}倍`}</b>
              {rec.needsStabilized ? `（${copy.binocular.stabilizedRecommended}）` : ''}
            </div>
          </div>
          <button className="btn" onClick={onClose} aria-label="閉じる">
            ✕
          </button>
        </div>

        <div className="binoc__section-title">おすすめレンジ</div>
        <ul className="binoc__list">
          {recommended.length === 0 && <li className="binoc__empty">該当レンジの掲載がありません（下の検索をご利用ください）</li>}
          {recommended.map((e, i) => (
            <EntryRow key={`r-${i}`} entry={e} data={data} />
          ))}
        </ul>

        <button className="btn binoc__toggle" onClick={() => setShowOthers((v) => !v)}>
          {showOthers ? '他の倍率を隠す' : '他の倍率も見る'}
        </button>
        {showOthers && (
          <ul className="binoc__list">
            {others.map((e, i) => (
              <EntryRow key={`o-${i}`} entry={e} data={data} />
            ))}
          </ul>
        )}

        <div className="binoc__report">
          <a href="mailto:?subject=双眼鏡リンク不備の報告&body=不備のあった商品名を記載してください">
            {copy.binocular.reportBroken}
          </a>
        </div>
      </div>
    </div>
  );
}

function EntryRow({ entry, data }: { entry: BinocularEntry; data: BinocularsData }) {
  const range = `${entry.magnificationRange[0]}〜${entry.magnificationRange[1]}倍`;
  if (entry.type === 'product') {
    return (
      <li className="binoc__item">
        <div className="binoc__item-main">
          <span className="pr-badge">{copy.binocular.prLabel}</span>
          <span className="binoc__name">{entry.productName}</span>
        </div>
        <div className="binoc__meta">
          {range}
          {entry.isImageStabilized ? '・防振' : ''} {entry.priceBand ? `・${entry.priceBand}` : ''}
        </div>
        {entry.comment && <div className="binoc__comment">{entry.comment}</div>}
        <div className="binoc__links">
          <a
            className="btn btn--mall"
            href={entry.affiliateUrlAmazon || '#'}
            rel="sponsored noopener"
            target="_blank"
            aria-disabled={!entry.affiliateUrlAmazon}
          >
            Amazon
          </a>
          <a
            className="btn btn--mall"
            href={entry.affiliateUrlRakuten || '#'}
            rel="sponsored noopener"
            target="_blank"
            aria-disabled={!entry.affiliateUrlRakuten}
          >
            楽天
          </a>
        </div>
      </li>
    );
  }
  // search 型（もっと探す）
  return (
    <li className="binoc__item binoc__item--search">
      <div className="binoc__item-main">
        <span className="pr-badge">{copy.binocular.prLabel}</span>
        <span className="binoc__name">
          {copy.binocular.moreSearch}: 「{entry.searchQuery}」
        </span>
      </div>
      <div className="binoc__links">
        {entry.malls.includes('amazon') && (
          <a className="btn btn--mall" href={buildSearchUrl(entry, 'amazon', data.affiliate)} rel="sponsored noopener" target="_blank">
            Amazonで検索
          </a>
        )}
        {entry.malls.includes('rakuten') && (
          <a className="btn btn--mall" href={buildSearchUrl(entry, 'rakuten', data.affiliate)} rel="sponsored noopener" target="_blank">
            楽天で検索
          </a>
        )}
      </div>
    </li>
  );
}
