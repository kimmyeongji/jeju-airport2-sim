import type { AppMode, Topic } from './TopBar';

interface Props {
  mode: AppMode;
  topic: Topic;
  topics: Topic[];
  leftOpen: boolean;
  rightOpen: boolean;
  viewsOpen: boolean;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onToggleViews: () => void;
  onEnterDetail: () => void;
}

/**
 * 모바일 전용 하단 액션 바 — 상단 바·가로 스크롤 칩을 없애고, 큰 버튼 2~3개로 조작을 단순화했다.
 * 각 버튼은 아래에서 올라오는 바텀 시트를 연다(같은 버튼을 다시 누르면 닫힘).
 */
export function MobileBar({ mode, topic, topics, leftOpen, rightOpen, viewsOpen, onToggleLeft, onToggleRight, onToggleViews, onEnterDetail }: Props) {
  return (
    <nav className="mobile-bar" aria-label="모바일 조작">
      {mode === 'island' ? (
        <>
          <button className={`mbar-btn ${leftOpen ? 'active' : ''}`} onClick={onToggleLeft}>
            <span className="mbar-ico" aria-hidden>
              ☰
            </span>
            장소 안내
          </button>
          <button className="mbar-btn mbar-primary" onClick={onEnterDetail}>
            제2공항 상세 시뮬레이션 →
          </button>
        </>
      ) : (
        <>
          <button className={`mbar-btn ${viewsOpen ? 'active' : ''}`} onClick={onToggleViews}>
            <span className="mbar-ico" aria-hidden>
              ◉
            </span>
            시점
          </button>
          <button className={`mbar-btn ${leftOpen ? 'active' : ''}`} onClick={onToggleLeft}>
            <span className="mbar-ico" aria-hidden>
              ⚙
            </span>
            설정
          </button>
          <button className={`mbar-btn ${rightOpen ? 'active' : ''}`} onClick={onToggleRight}>
            <span className="mbar-ico" aria-hidden>
              ◫
            </span>
            {topics.length > 1 ? '복합 분석' : topic === 'birds' ? '위험 분석' : topic === 'oreum' ? '오름 분석' : '침수 분석'}
          </button>
        </>
      )}
    </nav>
  );
}
