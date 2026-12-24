import { useEffect, useRef } from 'react';
import { TOUR_STEPS } from '../content/explain';

interface Props {
  step: number;
  /** 현재 월·시각·추정 수치처럼 단계에 따라 달라지는 짧은 맥락 (예: 계절 비교 단계) */
  context?: string;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
}

/** 핵심 포인트 투어 말풍선 — 단계마다 질문 하나 · 볼 곳 하나 · 해볼 조작 하나를 보여 준다 */
export function TourBubble({ step, context, onPrev, onNext, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  // 말풍선 실제 높이를 CSS 변수(--tour-h)로 알려, 모바일에서 지도 조작 버튼이 말풍선 위로 비켜 서게 한다
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const apply = () => document.documentElement.style.setProperty('--tour-h', `${el.offsetHeight}px`);
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => {
      ro.disconnect();
      document.documentElement.style.removeProperty('--tour-h');
    };
  }, [step, context]);
  const s = TOUR_STEPS[step];
  if (!s) return null;
  const last = step === TOUR_STEPS.length - 1;
  return (
    <div className="tour-bubble" ref={ref} role="dialog" aria-label="핵심 포인트 투어">
      <div className="tour-top">
        <span className="tour-step">
          시작 안내 {step + 1} / {TOUR_STEPS.length}
        </span>
        <button className="tour-close" onClick={onClose} aria-label="투어 닫기">
          ✕
        </button>
      </div>
      <b className="tour-title">{s.title}</b>
      <p className="tour-body">
        <span className="tour-k">볼 곳</span>
        {s.look}
      </p>
      <p className="tour-body">
        <span className="tour-k">해보기</span>
        {s.action}
      </p>
      {context && <p className="tour-context">{context}</p>}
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
          {last ? '지도에서 계속 보기' : '다음 ▶'}
        </button>
      </div>
    </div>
  );
}
