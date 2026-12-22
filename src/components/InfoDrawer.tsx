import { useEffect } from 'react';
import { BADGE_LABEL, type InfoCardData } from '../content/explain';

interface Props {
  info: InfoCardData | null;
  onClose: () => void;
  onAction?: (action: { kind: 'focusOreum' | 'view'; target: string }) => void;
}

/**
 * 2단계 — 맥락형 해설 상세 카드(드로어).
 * 오름·서식지·공항·침수 구역·차트 막대·시나리오 어디서 열어도 같은 구조로 보여준다:
 * 한 줄 요약 → 현재 시나리오에서의 영향 수치 → 근거·데이터 성격 배지.
 */
export function InfoDrawer({ info, onClose, onAction }: Props) {
  useEffect(() => {
    if (!info) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [info, onClose]);

  if (!info) return null;
  return (
    <>
      <div className="info-scrim" onClick={onClose} />
      <aside className="info-drawer" role="dialog" aria-label={`${info.title} 상세 설명`}>
        <div className="info-head">
          <span className="info-cat">{info.category}</span>
          <button className="sheet-close" onClick={onClose} aria-label="상세 카드 닫기">
            ✕ 닫기
          </button>
        </div>
        <h3 className="info-title">{info.title}</h3>
        {info.subtitle && <p className="info-sub">{info.subtitle}</p>}

        <div className="info-summary">
          <span className="info-label">한 줄 요약 · 왜 중요한가</span>
          <p>{info.summary}</p>
        </div>

        {info.metrics.length > 0 && (
          <div className="info-metrics">
            <span className="info-label">현재 시나리오에서의 영향</span>
            <div className="info-metric-grid">
              {info.metrics.map((m) => (
                <div key={m.label} className="info-metric">
                  <span>{m.label}</span>
                  <b className={m.tone ?? ''}>{m.value}</b>
                  {m.note && <small>{m.note}</small>}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="info-badges">
          <span className="info-label">근거 · 데이터 성격</span>
          <ul>
            {info.badges.map((b) => (
              <li key={b.note}>
                <span className={`tag tag-${b.kind}`}>{BADGE_LABEL[b.kind]}</span>
                <span>{b.note}</span>
              </li>
            ))}
          </ul>
        </div>

        {info.extra && info.extra.length > 0 && (
          <div className="info-extra">
            {info.extra.map((t, i) => (
              <p key={i}>{t}</p>
            ))}
          </div>
        )}

        {info.action && onAction && (
          <div className="info-actions">
            <button
              className="btn btn-sm btn-block"
              onClick={() => {
                onAction(info.action!);
                onClose();
              }}
            >
              {info.action.label}
            </button>
          </div>
        )}
      </aside>
    </>
  );
}
