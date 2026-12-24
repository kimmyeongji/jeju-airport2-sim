import type { ReactNode } from 'react';
import { describeTime, fmtHour } from '../content/explain';
import { JEJU_ISLAND, type JejuSite } from '../data/site';
import { MONTHS } from '../sim/engine';
import { FingerDragIcon, MouseDragIcon, MouseWheelIcon, PinchIcon, ResetViewIcon, ZoomPmIcon } from './ControlIcons';
import { FLOOD_LEGEND } from './FloodPanel';
import { BIRD_LEGEND } from './RightPanel';
import { TOPIC_META, TOPIC_ORDER } from './TopicBar';
import { ISLAND_BUTTONS, TOPIC_SHORT, type AppMode, type CopyLinkState, type Topic } from './TopBar';

interface Props {
  mode: AppMode;
  topic: Topic;
  topics: Topic[];
  monthIdx: number;
  hour: number;
  autoRotate: boolean;
  copyState: CopyLinkState;
  emphasize: string | null;
  islandFocus: string;
  onIslandFocus: (id: string) => void;
  onToggleAutoRotate: () => void;
  onResetView: () => void;
  onCopyLink: () => void;
  onOpenExplain: () => void;
  onOpenMethod: () => void;
  onOpenShortcuts: () => void;
  onClose: () => void;
  onLegendHover: (key: string | null) => void;
  onLegendClick: (key: string) => void;
}

/** 오름 절취 주제의 기호 — MapHint·왼쪽 설정 패널의 설명을 모바일 정보 시트용으로 정리 */
const OREUM_LEGEND: { key: string; swatch: string; title: string; desc: string }[] = [
  { key: 'oreum-cut', swatch: 'ml-cut', title: '빨간색', desc: '깎는 깊이 — 오름 꼭대기를 깎아 낸 곳입니다.' },
  { key: 'oreum-fill', swatch: 'ml-fill', title: '파란색', desc: '메우는 흙(성토) — 깎아 낸 흙으로 부지를 고르는 곳입니다.' },
  { key: 'oreum-ols', swatch: 'ml-ols', title: '호박색', desc: '높이 제한(OLS)보다 높게 남은 곳 — 항공기 안전을 위해 더 깎아야 하는 지형입니다.' },
  { key: 'oreum-ghost', swatch: 'ml-ghost', title: '보라색(반투명)', desc: '공사 전 지형 — 깎이기 전 원래 오름의 모양입니다.' },
  { key: 'oreum-crop', swatch: 'ml-crop', title: '초록 · 주황', desc: '농지(초록)와 공항 부지 안에 들어가 사라지는 농지(주황)입니다. ‘농지·마을 표시’를 켜면 지도에 나타납니다.' },
];

/** 마우스·손가락·버튼으로 지도를 움직이는 방법 — 조작 안내 모달과 같은 내용 */
const CONTROLS: { icon: ReactNode; label: string }[] = [
  { icon: <MouseDragIcon className="is-ctrl-ico" />, label: '마우스 왼쪽 버튼으로 끌어서 돌리기' },
  { icon: <MouseWheelIcon className="is-ctrl-ico" />, label: '마우스 휠을 굴려 확대 · 축소하기' },
  { icon: <FingerDragIcon className="is-ctrl-ico" />, label: '한 손가락으로 끌어서 돌리기' },
  { icon: <PinchIcon className="is-ctrl-ico" />, label: '두 손가락을 벌려 확대 · 오므려 축소하기' },
  { icon: <ZoomPmIcon className="is-ctrl-ico" />, label: '+ / − 버튼으로 확대 · 축소하기' },
  { icon: <ResetViewIcon className="is-ctrl-ico" />, label: '↺ 버튼(또는 R 키)으로 처음 시점으로 돌아가기' },
];

/**
 * 모바일 전용 '앱 정보 · 안내' 바텀 시트.
 * 데스크톱 상단 바에만 있던 정보(앱 소개·연락처·GitHub, 해설·근거, 방법론, 지도 읽는 법,
 * 조작 안내, 현재 시점 맥락, 버전·데이터 기준)를 한 곳에 모아 손가락으로 닿기 쉽게 보여 준다.
 */
export function MobileInfoSheet({
  mode,
  topic,
  topics,
  monthIdx,
  hour,
  autoRotate,
  copyState,
  emphasize,
  islandFocus,
  onIslandFocus,
  onToggleAutoRotate,
  onResetView,
  onCopyLink,
  onOpenExplain,
  onOpenMethod,
  onOpenShortcuts,
  onClose,
  onLegendHover,
  onLegendClick,
}: Props) {
  const badge = mode === 'island' ? '제주 전도 · 실측 지형 모형 v0.21' : '환경 변화·위험 시뮬레이션';
  const hasBirds = topics.includes('birds');
  const hasFlood = topics.includes('flood');
  const hasOreum = topics.includes('oreum');
  const hasTimeline = mode === 'detail' && (hasBirds || hasFlood);
  const t = describeTime(monthIdx, hour);
  const update = (fn: () => void) => () => {
    fn();
    onClose();
  };
  const legendRow = (l: { key: string; swatch: string; title: string; desc: string; icon?: string }) => (
    <button
      key={l.key}
      type="button"
      className={`ml-row ml-btn ${emphasize === l.key ? 'is-active' : ''}`}
      onMouseEnter={() => onLegendHover(l.key)}
      onMouseLeave={() => onLegendHover(null)}
      onFocus={() => onLegendHover(l.key)}
      onBlur={() => onLegendHover(null)}
      onClick={() => onLegendClick(l.key)}
      title="누르면 지도에서 강조, 다시 누르면 해제"
    >
      <i className={`ml-swatch ${l.swatch}`} aria-hidden>
        {l.icon === 'bird' ? (
          <svg viewBox="0 0 24 14" width="22" height="13">
            <path d="M1 9 L8 6.5 L12 1 L14.5 6 L23 7.5 L14.5 9.2 L11.5 13.5 L9.2 9.6 Z" fill="currentColor" />
          </svg>
        ) : (
          l.icon
        )}
      </i>
      <span>
        <b>{l.title}</b> — {l.desc}
      </span>
    </button>
  );
  const islandRow = (s: JejuSite) => (
    <div key={s.id} className="ml-row is-site-row">
      <i className="ml-swatch is-site-dot" style={{ background: s.color, boxShadow: `0 0 8px ${s.color}88` }} aria-hidden />
      <span>
        <b>{s.name}</b> — {s.sub}
      </span>
    </div>
  );

  return (
    <>
      <div className="sheet-scrim is-scrim" onClick={onClose} />
      <div className="mobile-sheet info-sheet" role="dialog" aria-modal="true" aria-label="앱 정보 · 안내">
        <div className="sheet-head">
          <b>앱 정보 · 안내</b>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="앱 정보 닫기">
            ✕ 닫기
          </button>
        </div>

        <div className="info-sheet-body">
          {/* 앱 소개 — 목적 문장 · 버전 배지 · 연락처 · GitHub */}
          <section className="is-sec is-about" aria-labelledby="is-about-h">
            <h3 id="is-about-h" className="is-h">
              앱 소개
            </h3>
            <p className="is-purpose">이 웹사이트는 제주 제2공항 건설이 제주의 자연환경에 미칠 영향을 시민들에게 보여주기 위해 만들어졌습니다.</p>
            <div className="is-badges">
              <span
                className="badge badge-demo"
                title="제2공항 건설이 제주의 지형·농지·새·물 환경을 어떻게 바꾸는지 보여 주는 시뮬레이션입니다. 일부는 공개 자료, 일부는 추정·가정입니다."
              >
                {badge}
              </span>
            </div>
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
          </section>

          {/* 해설 · 근거 · 투어 / 방법론 */}
          <section className="is-sec" aria-label="해설과 방법론">
            <div className="is-actions">
              <button type="button" className="is-action is-action-primary" onClick={update(onOpenExplain)}>
                📖 해설 · 근거 · 투어
              </button>
              <button type="button" className="is-action" onClick={update(onOpenMethod)}>
                방법론 · 출처 · 한계
              </button>
            </div>
          </section>

          {/* 빠른 조작 — 자동 회전(상세) · 시점 초기화 · 링크 복사 */}
          <section className="is-sec" aria-label="빠른 조작">
            <h3 className="is-h">빠른 조작</h3>
            <div className="is-actions is-actions-3">
              {mode === 'detail' && (
                <button type="button" className={`is-action ${autoRotate ? 'active' : ''}`} aria-pressed={autoRotate} onClick={onToggleAutoRotate}>
                  자동 회전 {autoRotate ? '켜짐' : '꺼짐'}
                </button>
              )}
              <button type="button" className="is-action" onClick={onResetView}>
                ↺ 시점 초기화
              </button>
              <button
                type="button"
                className={`is-action ${copyState === 'copied' ? 'active' : ''}`}
                onClick={onCopyLink}
                title={copyState === 'failed' ? '복사를 하지 못했어요. 한 번 더 눌러 주세요.' : '지금 화면과 설정을 그대로 담은 링크를 복사합니다'}
              >
                {copyState === 'copied' ? '✓ 복사됨' : copyState === 'failed' ? '복사 실패' : '🔗 링크 복사'}
              </button>
            </div>
          </section>

          {/* 분석 주제 캡션·부제 — 모바일 주제 바에서 숨겨진 설명을 여기서 보여 준다 */}
          {mode === 'detail' && (
            <section className="is-sec" aria-label="분석 주제">
              <h3 className="is-h">
                분석 주제 <small>복수 선택 · 여러 개를 동시에 켤 수 있습니다</small>
              </h3>
              <ul className="is-topics">
                {TOPIC_ORDER.map((tp) => {
                  const on = topics.includes(tp);
                  return (
                    <li key={tp} className={`is-topic is-topic-${tp} ${on ? 'active' : ''}`}>
                      <span className="is-topic-mark" aria-hidden>
                        {on ? '✓' : '+'}
                      </span>
                      <span className="is-topic-text">
                        <b>
                          {TOPIC_SHORT[tp]} <em>{on ? '켜짐' : '꺼짐'}</em>
                        </b>
                        <small>{TOPIC_META[tp].sub}</small>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* 제주 전도: 장소별 시점 칩(데스크톱 상단 view-nav 와 같은 목록) */}
          {mode === 'island' && (
            <section className="is-sec" aria-label="제주 전도 시점">
              <h3 className="is-h">
                전도 시점 <small>장소로 바로 이동</small>
              </h3>
              <div className="is-view-grid">
                {ISLAND_BUTTONS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    className={`is-view-chip ${islandFocus === b.id ? 'active' : ''}`}
                    aria-pressed={islandFocus === b.id}
                    onClick={() => onIslandFocus(b.id)}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* 현재 시점 맥락 — 모바일 타임라인에도 한 줄로 표시되지만 여기서는 설명까지 보여 준다 */}
          {hasTimeline && (
            <section className="is-sec" aria-label="지금 보는 시점">
              <h3 className="is-h">지금 보는 시점</h3>
              <div className="is-now" title={t.title}>
                <div className="is-now-top">
                  <b>
                    {MONTHS[monthIdx]} · {fmtHour(hour)}
                  </b>
                  <span className="tl-ctx-season">
                    {t.icon} {t.season}
                  </span>
                  <span className="tl-ctx-period">{t.period}</span>
                </div>
                <p>
                  {t.seasonNote} · {t.periodDesc}
                </p>
              </div>
            </section>
          )}

          {/* 지도 읽는 법 — 켜진 분석 주제마다 기호 설명. 누르면 지도에서 강조 */}
          <section className="is-sec" aria-labelledby="is-legend-h">
            <h3 id="is-legend-h" className="is-h">
              지도 읽는 법 <small>{mode === 'island' ? '장소별 색 구분' : '기호를 누르면 지도에서 강조'}</small>
            </h3>
            {mode === 'island' ? (
              <div className="map-legend-list is-legend">{JEJU_ISLAND.sites.map(islandRow)}</div>
            ) : (
              <>
                {hasBirds && (
                  <>
                    <div className="is-legend-sub">버드스트라이크</div>
                    <div className="map-legend-list is-legend">{BIRD_LEGEND.map(legendRow)}</div>
                  </>
                )}
                {hasFlood && (
                  <>
                    <div className="is-legend-sub">숨골 · 침수</div>
                    <div className="map-legend-list is-legend">{FLOOD_LEGEND.map(legendRow)}</div>
                  </>
                )}
                {hasOreum && (
                  <>
                    <div className="is-legend-sub">오름 절취</div>
                    <div className="map-legend-list is-legend">{OREUM_LEGEND.map(legendRow)}</div>
                  </>
                )}
                {!hasBirds && !hasFlood && !hasOreum && <p className="is-fine">표시 중인 분석 주제가 없습니다.</p>}
              </>
            )}
          </section>

          {/* 조작 안내 */}
          <section className="is-sec" aria-labelledby="is-controls-h">
            <h3 id="is-controls-h" className="is-h">
              조작 안내
            </h3>
            <ul className="is-controls">
              {CONTROLS.map((row) => (
                <li key={row.label} className="is-ctrl-row">
                  <span className="is-ctrl-ico-wrap">{row.icon}</span>
                  <span>{row.label}</span>
                </li>
              ))}
              <li className="is-ctrl-row">
                <span className="is-ctrl-ico-wrap">
                  <kbd className="shortcuts-kbd">?</kbd>
                </span>
                <span>키보드 ? 키로 조작 · 단축키 안내 열기 (1·2 전도/상세, O·B·F 주제)</span>
              </li>
            </ul>
            <button type="button" className="is-action is-action-wide" onClick={update(onOpenShortcuts)}>
              ? 조작 방법 · 단축키 한눈에 보기
            </button>
          </section>

          {/* 버전 · 데이터 기준 요약 */}
          <section className="is-sec is-fine-sec" aria-label="버전과 데이터 기준">
            <h3 className="is-h">버전 · 데이터 기준</h3>
            <p className="is-fine">
              <b>v0.21</b> · {badge} · 일부는 공개 자료, 일부는 추정·가정입니다. 절대값이 아닌 시나리오 간 상대 비교용입니다.
            </p>
            <p className="is-fine">
              <b>자료:</b> 지형 OpenTopoData SRTM 30m · 좌표 OpenStreetMap · 보도 KBS·한겨레·헤드라인제주·연합뉴스 · 생물 관측 GBIF · 토지피복 ESA WorldCover 2021.
              자세한 출처와 한계는 ‘방법론 · 출처 · 한계’에서 볼 수 있습니다.
            </p>
            {mode === 'island' && (
              <p className="is-fine">
                <b>전도 모형:</b> 전도 지형은 SRTM 30m를 약 1km 간격으로 다시 계산했고, 높이는 보기 쉽도록 실제의 2.2배로 키웠습니다.
              </p>
            )}
            {mode === 'detail' && !hasOreum && (
              <p className="is-fine">
                <b>현재 분석 주제:</b> {topic === 'birds' ? '버드스트라이크' : '숨골 · 침수'}. 다른 주제는 상단 ‘분석 주제’에서 함께 켤 수 있습니다.
              </p>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
