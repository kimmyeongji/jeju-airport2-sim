import type { AppMode, Topic } from './TopBar';

interface Props {
  mode: AppMode;
  topic: Topic;
  topics: Topic[];
  leftOpen: boolean;
  rightOpen: boolean;
  viewsOpen: boolean;
  infoOpen: boolean;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onToggleViews: () => void;
  onToggleInfo: () => void;
  onEnterDetail: () => void;
}

/**
 * 모바일 전용 하단 액션 바 — 상단 바·가로 스크롤 칩을 없애고, 큰 버튼 3~4개로 조작을 단순화했다.
 * 각 버튼은 아래에서 올라오는 바텀 시트를 연다(같은 버튼을 다시 누르면 닫힘).
 * '정보' 버튼은 데스크톱 상단 바에만 있던 앱 소개·해설·근거·지도 읽는 법·조작 안내를 여는 입구다.
 */
export function MobileBar({
  mode,
  topic,
  topics,
  leftOpen,
  rightOpen,
  viewsOpen,
  infoOpen,
  onToggleLeft,
  onToggleRight,
  onToggleViews,
  onToggleInfo,
  onEnterDetail,
}: Props) {
  const analysisLabel = topics.length > 1 ? '복합 분석' : topic === 'birds' ? '위험 분석' : topic === 'oreum' ? '오름 분석' : '침수 분석';
  return (
    <nav className="mobile-bar" aria-label="모바일 조작">
      {mode === 'island' ? (
        <>
          <button className={`mbar-btn ${leftOpen ? 'active' : ''}`} onClick={onToggleLeft} aria-expanded={leftOpen}>
            <span className="mbar-ico" aria-hidden>
              ☰
            </span>
            장소 안내
          </button>
          <button
            className="mbar-btn mbar-primary"
            onClick={onEnterDetail}
            title="제2공항 상세 시뮬레이션으로 이동"
            aria-label="제2공항 상세 시뮬레이션으로 이동"
          >
            상세 시뮬레이션 →
          </button>
          <button className={`mbar-btn ${infoOpen ? 'active' : ''}`} onClick={onToggleInfo} aria-expanded={infoOpen}>
            <span className="mbar-ico" aria-hidden>
              ⓘ
            </span>
            정보
          </button>
        </>
      ) : (
        <>
          <button className={`mbar-btn ${viewsOpen ? 'active' : ''}`} onClick={onToggleViews} aria-expanded={viewsOpen}>
            <span className="mbar-ico" aria-hidden>
              ◉
            </span>
            시점
          </button>
          <button className={`mbar-btn ${leftOpen ? 'active' : ''}`} onClick={onToggleLeft} aria-expanded={leftOpen}>
            <span className="mbar-ico" aria-hidden>
              ⚙
            </span>
            설정
          </button>
          <button className={`mbar-btn ${rightOpen ? 'active' : ''}`} onClick={onToggleRight} aria-expanded={rightOpen}>
            <span className="mbar-ico" aria-hidden>
              ◫
            </span>
            <span className="mbar-label-analyze">{analysisLabel}</span>
          </button>
          <button className={`mbar-btn ${infoOpen ? 'active' : ''}`} onClick={onToggleInfo} aria-expanded={infoOpen}>
            <span className="mbar-ico" aria-hidden>
              ⓘ
            </span>
            정보
          </button>
        </>
      )}
    </nav>
  );
}
