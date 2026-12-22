import { MONTHS, isSummerMonth } from '../sim/engine';

interface Props {
  monthIdx: number;
  hour: number;
  playing: boolean;
  onMonth: (m: number) => void;
  onHour: (h: number) => void;
  onPlay: () => void;
  monthRates: number[];
}

function fmtHour(h: number): string {
  const hh = Math.floor(h) % 24;
  const mm = Math.round((h - Math.floor(h)) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function Timeline({ monthIdx, hour, playing, onMonth, onHour, onPlay, monthRates }: Props) {
  const maxRate = Math.max(0.01, ...monthRates);
  return (
    <footer className="timeline">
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
              title={`${m} · 기대 ${monthRates[i].toFixed(1)}건/만기`}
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
          <span className="tl-hour-icon" title={isSummerMonth(monthIdx) ? '하절기' : '동절기'}>
            {hour >= 6 && hour < 18 ? '☀' : '☾'}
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
          />
          <span className="tl-hour-value">{fmtHour(hour)}</span>
        </div>
        <div className="tl-caption">
          <b>{MONTHS[monthIdx]}</b> · {monthRates[monthIdx].toFixed(1)}건 / 만기 10,000회
        </div>
      </div>
    </footer>
  );
}
