import type { ViewPreset } from '../scene/SimulationScene';

export type AppMode = 'island' | 'detail';
export type Topic = 'oreum' | 'birds' | 'flood';

export const TOPIC_SHORT: Record<Topic, string> = { oreum: '오름 절취', birds: '버드스트라이크', flood: '숨골·침수' };

export const VIEW_BUTTONS_OREUM: ViewButton[] = [
  { id: 'oreums', label: '오름 전경' },
  { id: 'overview', label: '예정지 전체' },
  { id: 'runway', label: '활주로' },
  { id: 'east', label: '동부 해안' },
  { id: 'island', label: '광역 조망' },
  { id: 'top', label: '수직' },
];

export type ViewButton = { id: ViewPreset; label: string };

export const VIEW_BUTTONS_BIRDS: ViewButton[] = [
  { id: 'birds', label: '위험 조망' },
  { id: 'overview', label: '예정지 전체' },
  { id: 'runway', label: '활주로' },
  { id: 'east', label: '동부 해안' },
  { id: 'island', label: '광역 조망' },
  { id: 'top', label: '수직' },
];

export const VIEW_BUTTONS_FLOOD: ViewButton[] = [
  { id: 'flood', label: '숨골·저지대' },
  { id: 'overview', label: '예정지 전체' },
  { id: 'east', label: '동부 해안' },
  { id: 'runway', label: '활주로' },
  { id: 'island', label: '광역 조망' },
  { id: 'top', label: '수직' },
];

/** 상세 모드에서 현재 주제의 시점 프리셋 목록 (TopBar 칩과 모바일 '시점' 시트가 함께 사용) */
export function detailViewsFor(topic: Topic): ViewButton[] {
  return topic === 'birds' ? VIEW_BUTTONS_BIRDS : topic === 'oreum' ? VIEW_BUTTONS_OREUM : VIEW_BUTTONS_FLOOD;
}

const ISLAND_BUTTONS: { id: string; label: string }[] = [
  { id: 'overview', label: '전체' },
  { id: 'jeju', label: '제주공항' },
  { id: 'airport2', label: '제2공항 예정지' },
  { id: 'hallasan', label: '한라산' },
  { id: 'east', label: '성산·우도·하도종달' },
];

const SUBTITLE: Record<Topic, string> = {
  oreum: '오름 절취 — 절취 깊이·체적·잔존 OLS 저촉 (단순화 OLS·DEM 기반)',
  birds: '버드스트라이크 — 조류 위험 히트맵 · 서식지 경보 · 비행경로 (공간·계절은 GBIF 관측 기반, 개체수·고도는 가정)',
  flood: '숨골 · 침수 — 숨골 매몰 시 저지대 침수 모식 (숨골 위치·수위는 가정)',
};

interface Props {
  mode: AppMode;
  onMode: (m: AppMode) => void;
  topic: Topic;
  topics: Topic[];
  view: ViewPreset;
  onView: (v: ViewPreset) => void;
  autoRotate: boolean;
  onAutoRotate: () => void;
  onOpenMethod: () => void;
  leftOpen: boolean;
  rightOpen: boolean;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  islandFocus: string;
  onIslandFocus: (id: string) => void;
}

export function TopBar({
  mode,
  onMode,
  topic,
  topics,
  view,
  onView,
  autoRotate,
  onAutoRotate,
  onOpenMethod,
  leftOpen,
  rightOpen,
  onToggleLeft,
  onToggleRight,
  islandFocus,
  onIslandFocus,
}: Props) {
  const detailViews = detailViewsFor(topic);
  const multi = topics.length > 1;
  const detailTopicClass = multi ? 'topic-multi' : `topic-${topic}`;
  const subtitle = multi
    ? `복합 분석 — ${topics.map((t) => TOPIC_SHORT[t]).join(' + ')} (각 모델의 가정·관측 구분은 해설·근거 참고)`
    : SUBTITLE[topic];
  const badge =
    mode === 'island'
      ? '실측 지형 모형 · v0.13'
      : multi
        ? '복합 분석 · 가정 기반'
        : topic === 'birds'
          ? '버드스트라이크 모델 · 관측+가정'
          : topic === 'oreum'
            ? '오름 절취 계산 · 모식 OLS'
            : '숨골·침수 모식 모델 · 가정 기반';
  return (
    <header className={`topbar mode-${mode} ${mode === 'detail' ? detailTopicClass : ''}`}>
      <div className="brand">
        <div className="brand-mark" aria-hidden>
          <svg viewBox="0 0 40 40" width="34" height="34">
            <circle cx="20" cy="20" r="19" fill="rgba(255,77,109,0.12)" stroke="rgba(255,77,109,0.55)" strokeWidth="1.2" />
            <path d="M4 27 L13 15 L19 22 L25 11 L36 27 Z" fill="none" stroke="#ff8a5c" strokeWidth="1.8" strokeLinejoin="round" />
            <path d="M15 6 L15 8.8 L12 9.6 L12 10.6 L15 10.2 L15 11.2 L10.6 11.6 L10.6 12.4 L17 12 L17 6 Z" fill="#e6edf7" />
          </svg>
        </div>
        <div className="brand-text">
          <h1>
            제주 제2공항 <span>시뮬레이션</span>
          </h1>
          <p>
            {mode === 'island'
              ? '제주 전도 — 제주국제공항 · 제2공항 예정지 · 성산일출봉 · 우도 · 하도종달 철새도래지 (실측 지형 모형)'
              : subtitle}
          </p>
        </div>
        <span className="badge badge-demo" title="지형은 SRTM 실측 고도, 지명은 OSM 좌표. 활주로 기준점·OLS·비행경로·조류·숨골 침수 모델은 추정·가정입니다">
          {badge}
        </span>
      </div>

      <div className="mode-switch" role="tablist" aria-label="화면 모드">
        <button role="tab" aria-selected={mode === 'island'} className={mode === 'island' ? 'active' : ''} onClick={() => onMode('island')}>
          제주 전도
        </button>
        <button role="tab" aria-selected={mode === 'detail'} className={mode === 'detail' ? 'active' : ''} onClick={() => onMode('detail')}>
          제2공항 상세
        </button>
      </div>

      <nav className="view-nav" aria-label={mode === 'island' ? '제주 전도 장소' : '시점 프리셋'}>
        {mode === 'island'
          ? ISLAND_BUTTONS.map((b) => (
              <button key={b.id} className={`chip ${islandFocus === b.id ? 'active' : ''}`} onClick={() => onIslandFocus(b.id)}>
                {b.label}
              </button>
            ))
          : detailViews.map((b) => (
              <button key={b.id} className={`chip ${view === b.id ? 'active' : ''}`} onClick={() => onView(b.id)}>
                {b.label}
              </button>
            ))}
        {mode === 'detail' && (
          <>
            <span className="nav-sep" />
            <button className={`chip ${autoRotate ? 'active' : ''}`} onClick={onAutoRotate} title="카메라 자동 회전">
              자동 회전
            </button>
          </>
        )}
        <button
          className="chip chip-info chip-method"
          onClick={onOpenMethod}
          title="읽기 가이드 · 시나리오 비교 · 원리 해설 · 데이터 한계 · 용어집 · 핵심 포인트 투어"
        >
          해설 · 근거
        </button>
      </nav>

      <div className="mobile-toggles">
        {mode === 'island' ? (
          <button className={`chip ${leftOpen ? 'active' : ''}`} onClick={onToggleLeft}>
            장소 안내
          </button>
        ) : (
          <>
            <button className={`chip ${leftOpen ? 'active' : ''}`} onClick={onToggleLeft}>
              설정
            </button>
            <button className={`chip ${rightOpen ? 'active' : ''}`} onClick={onToggleRight}>
              분석
            </button>
          </>
        )}
      </div>
    </header>
  );
}
