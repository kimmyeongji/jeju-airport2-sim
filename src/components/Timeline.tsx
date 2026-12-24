import { useEffect, useRef } from 'react';
import { describeTime, fmtHour } from '../content/explain';
import { MONTHS } from '../sim/engine';

interface Props {
  monthIdx: number;
  hour: number;
  playing: boolean;
  onMonth: (m: number) => void;
  onHour: (h: number) => void;
  onPlay: () => void;
  monthRates: number[];
}

export function Timeline({ monthIdx, hour, playing, onMonth, onHour, onPlay, monthRates }: Props) {
  const maxRate = Math.max(0.01, ...monthRates);
  const ref = useRef<HTMLElement>(null);
  // 타임라인 실제 높이를 CSS 변수(--tl-h)로 알려, 지도 안내 배지·라벨·패널이 겹치지 않게 한다
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const apply = () => document.documentElement.style.setProperty('--tl-h', `${el.offsetHeight}px`);
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => {
      ro.disconnect();
      document.documentElement.style.removeProperty('--tl-h');
    };
  }, []);

  const t = describeTime(monthIdx, hour);
  return (
    <footer className="timeline" ref={ref}>
      <div className="tl-months" role="tablist" aria-label="월 선택">
        {MONTHS.map((m, i) => {
          const k = monthRates[i] / maxRate;
          return (
            <button
              key={m}
              role="tab"
              aria-selected={monthIdx === i}
              className={`tl-month ${monthIdx === i ? 'active' : ''}`}
              onClick={() => onMonth(i)}
              title={`${m} · 추정 ${monthRates[i].toFixed(1)}건 / 이착륙 1만 회당`}
            >
              <span className="tl-bar-wrap">
                <span className="tl-bar" style={{ height: `${Math.max(8, k * 100)}%` }} />
              </span>
              <span className="tl-month-label">{i + 1}</span>
            </button>
          );
        })}
      </div>
      <div className="tl-controls">
        <button className="play-btn" onClick={onPlay} aria-label={playing ? '일시정지' : '재생'}>
          {playing ? '❚❚' : '▶'}
        </button>
        <div className="tl-hour">
          <span className="tl-hour-icon" title={t.title} aria-label={t.title}>
            {t.icon}
          </span>
          <input
            className="slider slider-hour"
            type="range"
            min={0}
            max={23.5}
            step={0.5}
            value={hour}
            onChange={(e) => onHour(Number(e.target.value))}
            aria-label="시각"
            title={t.title}
          />
          <span className="tl-hour-value">{fmtHour(hour)}</span>
        </div>
        <div className="tl-caption">
          <b>{MONTHS[monthIdx]}</b> · {fmtHour(hour)} · 추정 {monthRates[monthIdx].toFixed(1)}건 / 이착륙 1만 회당
        </div>
      </div>
      {/* 선택한 월(계절)과 시간대에 따라 달라지는 맥락 설명 */}
      <div className="tl-context" title={t.title}>
        <span className="tl-ctx-season">{t.icon} {t.season}</span>
        <span className="tl-ctx-period">{t.period}</span>
        <span className="tl-ctx-desc">{t.seasonNote} · {t.periodDesc}</span>
      </div>

      {/* 모바일 전용 컴팩트 컨트롤: 12개 막대 대신 ◀ ▶ 스테퍼로 달·시각을 바꾼다 */}
      <div className="tl-mobile">
        <button className="tl-step-play" onClick={onPlay} aria-label={playing ? '일시정지' : '재생'}>
          {playing ? '❚❚' : '▶'}
        </button>
        <div className="tl-stepper" role="group" aria-label="월 선택">
          <button onClick={() => onMonth((monthIdx + 11) % 12)} aria-label="이전 달">
            ◀
          </button>
          <b>{MONTHS[monthIdx]}</b>
          <button onClick={() => onMonth((monthIdx + 1) % 12)} aria-label="다음 달">
            ▶
          </button>
        </div>
        <div className="tl-stepper" role="group" aria-label="시각 선택">
          <button onClick={() => onHour((hour + 23) % 24)} aria-label="이전 시각">
            ◀
          </button>
          <b title={t.title}>
            {t.icon} {fmtHour(hour)}
          </b>
          <button onClick={() => onHour((hour + 1) % 24)} aria-label="다음 시각">
            ▶
          </button>
        </div>
      </div>

      {/* 모바일 전용 컴팩트 맥락: 계절·시간대 설명을 한 줄로 (데스크톱은 위 .tl-context 가 전체를 보여 준다) */}
      <div className="tl-mob-context" title={t.title}>
        <span className="tl-ctx-season">
          {t.icon} {t.season}
        </span>
        <span className="tl-ctx-period">{t.period}</span>
        <span className="tl-ctx-desc">
          추정 {monthRates[monthIdx].toFixed(1)}건 / 이착륙 1만 회당
        </span>
      </div>
    </footer>
  );
}
