interface Props {
  onStartTour: () => void;
  onDismiss: () => void;
}

/**
 * 첫 방문 시작 안내 카드 (v0.15).
 * 첫 화면에서 무엇을 볼 수 있는지 질문 한 줄로 알려 주고, 버튼 한 번으로 4단계 투어를 시작하거나
 * 같은 지도에서 자유 탐색을 시작할 수 있게 한다. 기본 시나리오 수치는 넣지 않는다.
 */
export function WelcomeCard({ onStartTour, onDismiss }: Props) {
  return (
    <section className="welcome-card" role="dialog" aria-label="시작 안내">
      <div className="welcome-card-body">
        <span className="welcome-kicker">제주 제2공항 시뮬레이션</span>
        <h2 className="welcome-title">제2공항 활주로는 철새도래지와 얼마나 가까울까요?</h2>
        <p className="welcome-desc">활주로 예정지와 철새도래지를 3D 지도에서 함께 살펴보세요.</p>
      </div>
      <div className="welcome-actions">
        <button type="button" className="welcome-btn welcome-primary" onClick={onStartTour}>
          지도에서 둘러보기
        </button>
        <button type="button" className="welcome-btn welcome-secondary" onClick={onDismiss}>
          바로 지도 보기
        </button>
      </div>
    </section>
  );
}
