import type { Topic } from './TopBar';
import { migrationOf } from '../data/birds';

interface Props {
  topic: Topic;
  onTopic: (t: Topic) => void;
}

/**
 * 상세 모드의 '분석 주제' 전환 바.
 * 버드스트라이크(조류 위험)와 숨골·침수(물난리)는 서로 다른 모델이므로 한 번에 하나만 켠다.
 */
export function TopicBar({ topic, onTopic }: Props) {
  return (
    <div className={`topic-bar topic-bar-${topic}`} role="tablist" aria-label="분석 주제">
      <span className="topic-caption">분석 주제</span>
      <button
        role="tab"
        aria-selected={topic === 'birds'}
        className={`topic-btn topic-birds ${topic === 'birds' ? 'active' : ''}`}
        onClick={() => onTopic('birds')}
        title="버드스트라이크: 조류 위험 히트맵·서식지 경보·비행경로 (단축키 B)"
      >
        <span className="topic-ico" aria-hidden>
          <svg viewBox="0 0 24 24" width="18" height="18">
            <path d="M2 14.5 L9 11.2 L12 3.5 L14.2 10.2 L22 12.4 L14.2 14.6 L11.2 20.5 L9.2 14.8 Z" fill="currentColor" />
          </svg>
        </span>
        <span className="topic-text">
          <b>버드스트라이크</b>
          <small>조류 위험 · 서식지 경보</small>
        </span>
      </button>
      <button
        role="tab"
        aria-selected={topic === 'flood'}
        className={`topic-btn topic-flood ${topic === 'flood' ? 'active' : ''}`}
        onClick={() => onTopic('flood')}
        title="숨골·침수: 숨골이 사라졌을 때 저지대 침수 모식 (단축키 F)"
      >
        <span className="topic-ico" aria-hidden>
          <svg viewBox="0 0 24 24" width="18" height="18">
            <path d="M12 2.2 C12 2.2 5.2 10 5.2 14.8 A6.8 6.8 0 0 0 18.8 14.8 C18.8 10 12 2.2 12 2.2 Z" fill="currentColor" />
            <path d="M8.6 15.4 C9 17.2 10.3 18.4 12 18.6" fill="none" stroke="rgba(7,17,32,0.55)" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </span>
        <span className="topic-text">
          <b>숨골 · 침수</b>
          <small>빗물 배수 · 저지대 침수</small>
        </span>
      </button>
    </div>
  );
}

/** 지도 위에 떠 있는 한 줄 기호 안내 — 원형 파형·물결 고리가 무엇을 뜻하는지 바로 보여준다 */
export function MapHint({ topic, monthIdx }: { topic: Topic; monthIdx?: number }) {
  // 철새 이동 시기에는 현재 월의 이동 방향(봄 북상 ↑ / 가을 남하 ↓)을 함께 알려 준다
  const mig = monthIdx != null ? migrationOf(monthIdx) : null;
  return (
    <div className={`map-hint map-hint-${topic}`} role="note">
      {topic === 'birds' ? (
        <>
          <span className="mh-ring" aria-hidden />
          <span>
            {mig && mig.dirZ !== 0 && (
              <b className={`mh-mig ${mig.dirZ === -1 ? 'mh-mig-north' : 'mh-mig-south'}`}>
                {mig.dirZ === -1 ? '↑ 봄 북상(남→북)' : '↓ 가을 남하(북→남)'} ·{' '}
              </b>
            )}
            <b>원형 파형</b> = 서식지·핫스폿 <b>영향권</b>(모식) · <b>붉은 새</b> = 위험 조류
          </span>
        </>
      ) : (
        <>
          <span className="mh-ripple" aria-hidden />
          <span>
            <b>물결 고리</b> = 차오르는 수면의 물결(연출) · <b>파란 원판</b> = 침수 수면
          </span>
        </>
      )}
    </div>
  );
}
