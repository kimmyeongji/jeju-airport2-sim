import { useState } from 'react';
import type { ViewPreset } from '../scene/SimulationScene';

export type AppMode = 'island' | 'detail';
export type Topic = 'oreum' | 'birds' | 'flood';
/** '링크 복사' 칩의 짧은 피드백 상태 */
export type CopyLinkState = 'idle' | 'copied' | 'failed';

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

export const ISLAND_BUTTONS: { id: string; label: string }[] = [
  { id: 'overview', label: '전체' },
  { id: 'jeju', label: '제주공항' },
  { id: 'airport2', label: '제2공항 예정지' },
  { id: 'hallasan', label: '한라산' },
  { id: 'east', label: '성산·우도·하도종달' },
];

const SUBTITLE: Record<Topic, string> = {
  oreum: '제2공항이 제주 환경에 미칠 영향 — 오름 깎기와 사라지는 농지',
  birds: '제2공항이 제주 환경에 미칠 영향 — 새 충돌 위험과 서식지 변화',
  flood: '제2공항이 제주 환경에 미칠 영향 — 숨골이 막히면 생기는 침수',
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
  /** 시점 초기화 — 상세: 현재 주제 기본 시점 / 전도: 전체 시점 */
  onResetView: () => void;
  /** 현재 상태가 담긴 주소를 클립보드로 복사 */
  onCopyLink: () => void;
  copyState: CopyLinkState;
  /** 키보드 단축키 안내 모달 열기 */
  onOpenShortcuts: () => void;
  shortcutsOpen: boolean;
  /** 모바일 '정보' 시트 열기 — 헤더 아래 목적 문장 버튼과 하단 바 '정보' 버튼이 함께 쓴다 */
  onOpenInfo: () => void;
  infoOpen?: boolean;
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
  onResetView,
  onCopyLink,
  copyState,
  onOpenShortcuts,
  shortcutsOpen,
  onOpenInfo,
  infoOpen = false,
}: Props) {
  const [aboutOpen, setAboutOpen] = useState(false);
  const detailViews = detailViewsFor(topic);
  const multi = topics.length > 1;
  const detailTopicClass = multi ? 'topic-multi' : `topic-${topic}`;
  const subtitle =
    mode === 'island'
      ? '제2공항이 제주 환경에 미칠 영향 — 제주 전도에서 위치와 주변 지형 보기'
      : multi
        ? `제2공항이 제주 환경에 미칠 영향 — ${topics.map((t) => TOPIC_SHORT[t]).join(' + ')} 함께 보기`
        : SUBTITLE[topic];
  const badge = mode === 'island' ? '제주 전도 · 실측 지형 모형 v0.21' : multi ? '환경 변화·위험 시뮬레이션' : '환경 변화·위험 시뮬레이션';
  return (
    <>
    <header className={`topbar mode-${mode} ${mode === 'detail' ? detailTopicClass : ''}`}>
      <div className="brand">
        <div className="brand-mark" aria-hidden>
          {/* 홈페이지(nojeju2ndairport.com/assets/logo.svg) 로고 — 흰 배경 사각형만 제거하고 원본 색(검은 비행기·빨간 원·흰 글자) 유지 */}
          <svg viewBox="0 0 220 220" width="44" height="44">
            <circle cx="138" cy="122" r="74" fill="#ef1d27" />
            <circle cx="138" cy="122" r="28" fill="none" stroke="#7f7f7f" strokeWidth="16" opacity="0.7" />
            <g fill="#000000" transform="rotate(-52 108 110)">
              <path d="M18 88c6-5 16-5 22 0l58 46 70-11c7-1 13 0 18 4l10 9-92 25-18 35-17-4 8-35-50-38c-6-5-9-14-7-22z" />
              <path d="M81 87 121 11c3-5 8-8 14-7l10 1-22 88z" />
              <path d="m73 98-44-34c-3-2-4-6-3-9l4-13 57 37z" />
              <path d="m94 118-20-2-20 15 6 7 22-6z" />
            </g>
            <g fontFamily="'Arial Black', 'Helvetica Neue', Arial, sans-serif" fontWeight="900" textAnchor="middle">
              <text x="136" y="116" fontSize="38" fill="#ffffff">
                제2공항
              </text>
              <text x="136" y="162" fontSize="56" fill="#ffffff">
                OUT
              </text>
            </g>
          </svg>
        </div>
        <div className="brand-text">
          <h1>
            제주 제2공항 <span>시뮬레이션</span>
          </h1>
          <p>
            {subtitle}
          </p>
        </div>
        <span className="badge badge-demo" title="제2공항 건설이 제주의 지형·농지·새·물 환경을 어떻게 바꾸는지 보여 주는 시뮬레이션입니다. 일부는 공개 자료, 일부는 추정·가정입니다.">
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
        <span className="nav-sep" />
        <button
          type="button"
          className="chip chip-reset"
          onClick={onResetView}
          title={
            mode === 'island'
              ? '지금 보는 방향을 제주 전도 전체 모습으로 되돌립니다 (단축키 R)'
              : '지금 보는 방향을 이 주제의 처음 시점으로 되돌립니다 (단축키 R)'
          }
        >
          ↺ 시점 초기화
        </button>
        <button
          type="button"
          className={`chip chip-share ${copyState === 'copied' ? 'copied' : copyState === 'failed' ? 'failed' : ''}`}
          onClick={onCopyLink}
          title={
            copyState === 'failed'
              ? '복사를 하지 못했어요. 한 번 더 눌러 주세요.'
              : '지금 화면과 설정을 그대로 담은 링크를 복사합니다'
          }
        >
          <span aria-live="polite">{copyState === 'copied' ? '✓ 복사됨' : copyState === 'failed' ? '복사 실패' : '링크 복사'}</span>
        </button>
        <button
          type="button"
          className={`chip chip-help ${shortcutsOpen ? 'active' : ''}`}
          onClick={onOpenShortcuts}
          aria-haspopup="dialog"
          aria-expanded={shortcutsOpen}
          aria-label="키보드 단축키 안내 보기"
          title="키보드 단축키 안내 보기 (?)"
        >
          ?
        </button>
        <button
          className="chip chip-info chip-method"
          onClick={onOpenMethod}
          title="읽기 가이드 · 시나리오 비교 · 원리 해설 · 데이터 한계 · 용어집 · 핵심 포인트 투어"
        >
          해설 · 근거
        </button>
        <button
          className={`chip chip-about ${aboutOpen ? 'active' : ''}`}
          onClick={() => setAboutOpen((v) => !v)}
          aria-expanded={aboutOpen}
          aria-controls="about-pop"
          title="이 웹사이트 소개 · 연락처 · GitHub"
        >
          소개
        </button>
      </nav>

      {aboutOpen && (
        <div className="about-pop" id="about-pop" role="dialog" aria-label="웹사이트 소개">
          <div className="about-pop-head">
            <b>사이트 소개</b>
            <button type="button" className="about-close" onClick={() => setAboutOpen(false)} aria-label="소개 닫기">
              ✕
            </button>
          </div>
          <p>이 웹사이트는 제주 제2공항 건설이 제주의 자연환경에 미칠 영향을 시민들에게 보여주기 위해 만들어졌습니다.</p>
          <ul className="about-links">
            <li>
              <span>Contact |</span>
              <a href="mailto:myeongji0888@gmail.com">myeongji0888@gmail.com</a>
            </li>
            <li>
              <span>github |</span>
              <a href="https://github.com/kimmyeongji/jeju-airport2-sim" target="_blank" rel="noreferrer">
                https://github.com/kimmyeongji/jeju-airport2-sim
              </a>
            </li>
          </ul>
        </div>
      )}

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
    {/* 모바일 전용: 헤더 바로 아래 목적 문장 한 줄(최대 2줄) + 버전/정보 버튼. 누르면 '정보' 시트가 열린다. */}
    <button
      type="button"
      className={`mobile-purpose ${infoOpen ? 'active' : ''}`}
      onClick={onOpenInfo}
      aria-label={`앱 정보와 안내 열기 — ${subtitle}`}
      aria-haspopup="dialog"
      aria-expanded={infoOpen}
      title={`${subtitle} · 앱 정보와 안내 보기`}
    >
      <span className="mp-text">{subtitle}</span>
      <span className="mp-ver">v0.21 · 정보 ⓘ</span>
    </button>
    </>
  );
}
