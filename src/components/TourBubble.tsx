import { TOUR_STEPS } from '../content/explain';

interface Props {
  step: number;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
}

/** 핵심 포인트 투어 말풍선 — 단계별 카메라 이동과 함께 뜨는 짧은 해설 */
export function TourBubble({ step, onPrev, onNext, onClose }: Props) {
  const s = TOUR_STEPS[step];
  if (!s) return null;
  const last = step === TOUR_STEPS.length - 1;
  return (
    <div className="tour-bubble" role="dialog" aria-label="핵심 포인트 투어">
      <div className="tour-top">
        <span className="tour-step">
          핵심 포인트 투어 {step + 1} / {TOUR_STEPS.length}
        </span>
        <button className="tour-close" onClick={onClose} aria-label="투어 닫기">
          ✕
        </button>
      </div>
      <b className="tour-title">{s.title}</b>
      <p className="tour-body">{s.body}</p>
      <div className="tour-actions">
        <button className="tour-btn" onClick={onClose}>
          건너뛰기
        </button>
        <span className="tour-dots" aria-hidden>
          {TOUR_STEPS.map((_, i) => (
            <i key={i} className={i === step ? 'on' : ''} />
          ))}
        </span>
        <button className="tour-btn" onClick={onPrev} disabled={step === 0}>
          ◀ 이전
        </button>
        <button className="tour-btn tour-next" onClick={last ? onClose : onNext}>
          {last ? '탐색 시작' : '다음 ▶'}
        </button>
      </div>
    </div>
  );
}
