import { TOPIC_SHORT, type AppMode, type Topic } from './TopBar';
import { FingerDragIcon, MouseDragIcon, MouseWheelIcon, PinchIcon } from './ControlIcons';
import { migrationOf } from '../data/birds';

interface Props {
  topics: Topic[];
  onTopic: (t: Topic) => void;
}

export const TOPIC_ORDER: Topic[] = ['oreum', 'birds', 'flood'];

export const TOPIC_META: Record<Topic, { sub: string; hint: string; key: string }> = {
  oreum: {
    sub: '깎는 깊이 · 흙의 양 · 높이 한계',
    hint: '오름 절취: 깎는 깊이·흙의 양·높이 한계를 넘는 곳·공사 전 지형 (단축키 O)',
    key: 'O',
  },
  birds: {
    sub: '새 충돌 위험 · 서식지 표시',
    hint: '버드스트라이크: 충돌 위험 지도·서식지 표시·비행 경로 (단축키 B)',
    key: 'B',
  },
  flood: {
    sub: '빗물 길이 막히면 고이는 곳',
    hint: '숨골·침수: 숨골이 막히면 낮은 땅에 물이 고이는 모습 (단축키 F)',
    key: 'F',
  },
};

function TopicIcon({ topic }: { topic: Topic }) {
  if (topic === 'oreum') {
    return (
      <svg viewBox="0 0 24 24" width="18" height="18">
        <path d="M2 20 L9 7 L13 13 L16 9 L22 20 Z" fill="currentColor" />
        <path d="M9 7 L11 11 L7.2 11 Z" fill="rgba(7,17,32,0.55)" />
      </svg>
    );
  }
  if (topic === 'birds') {
    return (
      <svg viewBox="0 0 24 24" width="18" height="18">
        <path d="M2 14.5 L9 11.2 L12 3.5 L14.2 10.2 L22 12.4 L14.2 14.6 L11.2 20.5 L9.2 14.8 Z" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="18" height="18">
      <path d="M12 2.2 C12 2.2 5.2 10 5.2 14.8 A6.8 6.8 0 0 0 18.8 14.8 C18.8 10 12 2.2 12 2.2 Z" fill="currentColor" />
      <path d="M8.6 15.4 C9 17.2 10.3 18.4 12 18.6" fill="none" stroke="rgba(7,17,32,0.55)" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/**
 * 상세 모드의 '분석 주제' 바 (v0.13).
 * 오름 절취 · 버드스트라이크 · 숨골·침수를 각각 켜고 끌 수 있으며, 여러 주제를 동시에 켜면
 * 지도에 해당 레이어들이 함께 표시된다(마지막에 누른 주제가 오른쪽 분석 패널의 기본 탭).
 */
export function TopicBar({ topics, onTopic }: Props) {
  return (
    <div className="topic-bar topic-bar-multi" role="group" aria-label="분석 주제 (여러 개 동시에 켤 수 있음)">
      <span className="topic-caption">
        분석 주제
        <small>복수 선택</small>
      </span>
      {TOPIC_ORDER.map((t) => {
        const active = topics.includes(t);
        return (
          <button
            key={t}
            type="button"
            aria-pressed={active}
            className={`topic-btn topic-${t} ${active ? 'active' : ''}`}
            onClick={() => onTopic(t)}
            title={`${TOPIC_META[t].hint} · 클릭하면 켜기/끄기 (여러 주제 동시 표시 가능)`}
          >
            <span className="topic-ico" aria-hidden>
              <TopicIcon topic={t} />
            </span>
            <span className="topic-text">
              <b>
                {TOPIC_SHORT[t]}
                <i className="topic-check" aria-hidden>
                  {active ? '✓' : '+'}
                </i>
              </b>
              <small>{TOPIC_META[t].sub}</small>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** 오른쪽 분석 패널 상단의 활성 주제 탭 — 여러 주제가 켜져 있을 때 패널 내용을 골라 본다 */
export function PanelTabs({
  topics,
  active,
  onSwitch,
}: {
  topics: Topic[];
  active: Topic;
  onSwitch: (t: Topic) => void;
}) {
  if (topics.length < 2) return null;
  return (
    <div className="panel-topic-tabs" role="tablist" aria-label="활성 분석 주제 전환">
      {TOPIC_ORDER.filter((t) => topics.includes(t)).map((t) => (
        <button
          key={t}
          type="button"
          role="tab"
          aria-selected={active === t}
          className={`ptab ptab-${t} ${active === t ? 'active' : ''}`}
          onClick={() => onSwitch(t)}
        >
          {TOPIC_SHORT[t]}
        </button>
      ))}
    </div>
  );
}

/**
 * 지도를 처음 조작하기 전까지 보여 주는 조작 안내.
 * 마우스 사용자에게는 '왼쪽 버튼으로 끌어서 돌리기 / 휠로 확대·축소'를,
 * 손가락 사용자에게는 '한 손가락으로 끌어서 돌리기 / 두 손가락으로 벌려 확대·축소'를
 * 아이콘과 두 줄의 짧은 문구로 알려 준다(표시 전환은 styles-controls.css가 화면 폭·입력 방식에 따라 처리).
 */
export function DragHint({ mode = 'detail' }: { mode?: AppMode }) {
  return (
    <div className={`drag-hint drag-hint-${mode}`} role="note" aria-label="지도 조작 안내">
      {/* 마우스: 두 줄(끌어서 돌리기 · 휠 확대/축소) */}
      <div className="dh-row dh-desktop">
        <MouseDragIcon className="dh-ico" />
        <span>
          <b>왼쪽 버튼</b>으로 끌어서 돌리기
        </span>
      </div>
      <div className="dh-row dh-desktop">
        <MouseWheelIcon className="dh-ico" />
        <span>
          <b>휠</b>로 확대 · 축소
        </span>
        <span className="dh-keys" aria-hidden>
          <i>+</i>
          <i>−</i>
        </span>
      </div>

      {/* 터치: 두 줄(한 손가락 끌기 · 두 손가락 벌리기) */}
      <div className="dh-row dh-touch">
        <FingerDragIcon className="dh-ico" />
        <span>
          <b>한 손가락</b>으로 끌어서 돌리기
        </span>
      </div>
      <div className="dh-row dh-touch">
        <PinchIcon className="dh-ico" />
        <span>
          <b>두 손가락</b>으로 벌려 확대 · 축소
        </span>
      </div>
    </div>
  );
}

/** 지도 위에 떠 있는 한 줄 기호 안내 */
export function MapHint({ topics, topic, monthIdx }: { topics: Topic[]; topic: Topic; monthIdx?: number }) {
  const mig = monthIdx != null ? migrationOf(monthIdx) : null;
  const hasBirds = topics.includes('birds');
  const hasFlood = topics.includes('flood');
  const hasOreum = topics.includes('oreum');
  const cls = topics.length > 1 ? 'multi' : topic;
  return (
    <div className={`map-hint map-hint-${cls}`} role="note">
      {hasBirds && (
        <>
          <span className="mh-ring" aria-hidden />
          <span>
            {mig && mig.dirZ !== 0 && (
              <b className={`mh-mig ${mig.dirZ === -1 ? 'mh-mig-north' : 'mh-mig-south'}`}>
                {mig.dirZ === -1 ? '↑ 봄 북상(남→북)' : '↓ 가을 남하(북→남)'} ·{' '}
              </b>
            )}
            <b>원형 파형</b> = 관측이 많은 곳 주변 범위 · <b>붉은 새</b> = 항공기와 부딪힐 수 있는 새
          </span>
        </>
      )}
      {hasFlood && (
        <>
          {hasBirds && <span className="mh-sep" aria-hidden />}
          <span className="mh-ripple" aria-hidden />
          <span>
            <b>파란 원판</b> = 물에 잠긴 곳 · <b>물결 고리</b> = 수면 물결(효과)
          </span>
        </>
      )}
      {!hasBirds && !hasFlood && hasOreum && (
        <>
          <span className="mh-cut" aria-hidden />
          <span>
            <b>빨강</b> = 깎는 깊이 · <b>파랑</b> = 메우는 흙 · <b>호박</b> = 높이 제한보다 높게 남음 · <b>보라</b> = 공사 전 지형
          </span>
        </>
      )}
      {hasBirds && hasOreum && !hasFlood && (
        <>
          <span className="mh-sep" aria-hidden />
          <span>
            <b>빨강·파랑</b> = 깎기·메우기 · <b>호박</b> = 높이 제한보다 높게 남음
          </span>
        </>
      )}
    </div>
  );
}
