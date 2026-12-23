import { useEffect } from 'react';

interface Props {
  onStartTour: () => void;
  onDismiss: () => void;
}

/**
 * 첫 방문 시작 안내 모달 (v0.17).
 * 첫 화면 중앙에 큰 질문 카드를 띄워 무엇을 볼 수 있는지 먼저 알려 주고,
 * 버튼 한 번으로 4단계 투어를 시작하거나 같은 지도에서 자유 탐색을 시작하게 한다.
 * 기본 시나리오 수치는 넣지 않는다.
 */
export function WelcomeCard({ onStartTour, onDismiss }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onDismiss]);

  return (
    <>
      <div className="welcome-scrim" aria-hidden />
      <section className="welcome-card" role="dialog" aria-modal="true" aria-label="시작 안내">
        <div className="welcome-card-body">
          <span className="welcome-kicker">제주 제2공항 시뮬레이션</span>
          <h2 className="welcome-title">제2공항이 들어서면 제주는 어떻게 바뀔까요?</h2>
          <p className="welcome-desc">조류 충돌, 오름 절취, 숨골과 침수 등 세 가지 문제를 중심으로 제2공항 문제를 살펴봅시다</p>
        </div>
        <div className="welcome-actions">
          <button type="button" className="welcome-btn welcome-primary" onClick={onStartTour} autoFocus>
            지도에서 둘러보기
          </button>
          <button type="button" className="welcome-btn welcome-secondary" onClick={onDismiss}>
            바로 지도 보기
          </button>
        </div>
      </section>
    </>
  );
}
