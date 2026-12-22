import { MONTHS, MONTHS_EN } from '../sim/engine';
import type { RiskResult } from '../sim/birds';
import { OREUMS, type PresetKey } from '../data/site';
import { formatVolume, type ScenarioResult } from '../sim/scenario';

export interface ChartDatum {
  none: number;
  ols: number;
  current: number;
}

interface Props {
  risk: RiskResult;
  scenario: ScenarioResult;
  presetKey: PresetKey | 'custom';
  monthIdx: number;
  hour: number;
  cutIds: string[];
  onToggleCut: (id: string) => void;
  onPreset: (p: PresetKey) => void;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onFocus: (id: string) => void;
  chart: ChartDatum[];
  onMonth: (m: number) => void;
  /** 모바일 바텀 시트 닫기 (데스크톱에서는 숨김) */
  onClose?: () => void;
}

const BASIS_LABEL: Record<string, string> = {
  osm: 'OSM 좌표',
  dem: 'DEM 봉우리',
  estimated: '위치 추정',
};

function fmtHour(h: number): string {
  const hh = Math.floor(h) % 24;
  const mm = Math.round((h - Math.floor(h)) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function RightPanel(props: Props) {
  const { risk, scenario, presetKey, monthIdx, hour, cutIds, onToggleCut, onPreset, selectedId, onSelect, onFocus, chart, onMonth, onClose } = props;
  const topSpecies = risk.bySpecies[0];
  const topOp = risk.byOp[0];
  const selectedDef = selectedId ? OREUMS.find((o) => o.id === selectedId) : null;
  const selectedStat = selectedId ? scenario.stats.find((s) => s.id === selectedId) : null;
  // 위험 등급(모델 가정 기준의 표시용 구분): 3건 미만 낮음 / 3~6건 주의 / 6~10건 높음 / 10건 이상 매우 높음
  const lvl =
    risk.expectedPer10k >= 10
      ? { cls: 'lvl-4', label: '매우 높음' }
      : risk.expectedPer10k >= 6
        ? { cls: 'lvl-3', label: '높음' }
        : risk.expectedPer10k >= 3
          ? { cls: 'lvl-2', label: '주의' }
          : { cls: 'lvl-1', label: '낮음' };

  return (
    <aside className={`panel panel-right risk-${lvl.cls}`}>
      <div className="sheet-head">
        <b>분석 · 버드스트라이크</b>
        <button className="sheet-close" onClick={onClose} aria-label="분석 닫기">
          ✕ 닫기
        </button>
      </div>
      <section className="panel-section">
        <div className="section-head">
          <h2>버드스트라이크 위험</h2>
          <span className="section-tag">{MONTHS_EN[monthIdx]} · {fmtHour(hour)}</span>
        </div>
        <div className={`risk-level ${lvl.cls}`} title="모델 가정에 기반한 표시용 등급입니다(절대적 위험 등급이 아님)">
          <span className="risk-level-pulse" aria-hidden />
          <span className="risk-level-label">위험 수준</span>
          <b>{lvl.label}</b>
          <span className="risk-level-note">모델 추정 · 표시용 구분</span>
        </div>
        <div className="risk-hero">
          <div>
            <div className="risk-number">{risk.expectedPer10k.toFixed(1)}<small>건</small></div>
            <div className="risk-unit">만기 10,000회당 기대 충돌</div>
          </div>
          <div className="risk-ci">
            <span>포아송 90% 구간 · 4만 회 기준</span>
            <b>{risk.lowPer10k.toFixed(1)} – {risk.highPer10k.toFixed(1)}</b>
            <span className="risk-cal">연평균 4.0건/만기 기준 보정</span>
          </div>
        </div>
        {(() => {
          const base = presetKey === 'none' ? chart[monthIdx].ols : chart[monthIdx].none;
          const delta = chart[monthIdx].current - base;
          const pct = base > 0.05 ? (delta / base) * 100 : 0;
          const baseLabel = presetKey === 'none' ? 'KDI 방식 대비' : '최소 절취 대비';
          return (
            <div className="delta-line">
              <span>{baseLabel}</span>
              <b className={delta > 0.02 ? 'amber' : delta < -0.02 ? 'green' : ''}>
                {Math.abs(delta) < 0.02 ? '차이 없음 (±0.0건)' : `${delta > 0 ? '+' : '−'}${Math.abs(delta).toFixed(1)}건 (${delta > 0 ? '+' : '−'}${Math.abs(pct).toFixed(0)}%)`}
              </b>
            </div>
          );
        })()}
        <p className="insight">
          {MONTHS_EN[monthIdx]} {fmtHour(hour)} 기준 위험의 <b>{Math.round(topSpecies.share * 100)}%</b>가{' '}
          <b style={{ color: topSpecies.color }}>{topSpecies.name}</b>에서, 운항 구간별로는 <b>{topOp.label}</b>에 가장 크게
          나타납니다.
          {Math.abs(chart[monthIdx].current - (presetKey === 'none' ? chart[monthIdx].ols : chart[monthIdx].none)) < 0.2 &&
            ' 이 모델에서는 오름 절취 여부가 기대 충돌 건수를 거의 바꾸지 않습니다.'}
        </p>

        <div className="bars">
          {risk.bySpecies.map((s) => (
            <div key={s.id} className="bar-row" title={s.name}>
              <span className="bar-label">{s.name}</span>
              <div className="bar-track">
                <div className="bar-fill" style={{ width: `${Math.max(2, s.share * 100)}%`, background: s.color }} />
              </div>
              <span className="bar-value">{Math.round(s.share * 100)}%</span>
            </div>
          ))}
        </div>

        <details className="fold">
          <summary>
            운항 구간별 기여 <small>접근·출발 4개 구간</small>
          </summary>
          <div className="fold-body">
            <div className="op-list">
              {risk.byOp.map((o) => (
                <div key={o.id} className="op-row">
                  <span>{o.label}</span>
                  <b>{o.rate.toFixed(1)}건</b>
                </div>
              ))}
            </div>
            <p className="footnote">
              절대값은 가정에 크게 좌우됩니다. <b>시나리오 간 차이</b>와 <b>계절·시간대별 패턴</b>을 읽는 용도로만 사용하세요.
            </p>
          </div>
        </details>
      </section>

      <section className="panel-section">
        <details className="map-legend">
          <summary>
            지도 기호 읽는 법 <span>원형 파형 = 서식지 영향권(모식)</span>
          </summary>
          <div className="ml-row">
            <i className="ml-swatch ml-heat" aria-hidden />
            <span>
              <b>붉은 빛무리</b> — 위험 열점. 비행경로 주변에서 기대 충돌 밀도가 높은 공기층이 점멸합니다.
            </span>
          </div>
          <div className="ml-row">
            <i className="ml-swatch ml-ring" aria-hidden />
            <span>
              <b>퍼지는 원형 파형</b> — 서식지·핫스폿이 활주로 주변에 미치는 <b>영향권(모식)</b>입니다. 바깥 고정 테두리가 최대
              범위이고, 파형은 그 안쪽에서 바깥으로 퍼집니다. 강한 서식지일수록 원이 큽니다.
            </span>
          </div>
          <div className="ml-row">
            <i className="ml-swatch ml-bird" aria-hidden>
              <svg viewBox="0 0 24 14" width="22" height="13">
                <path d="M1 9 L8 6.5 L12 1 L14.5 6 L23 7.5 L14.5 9.2 L11.5 13.5 L9.2 9.6 Z" fill="currentColor" />
              </svg>
            </i>
            <span>
              <b>붉은 새</b> — 활주로·접근 구간(좌우 2km·남북 7km)에 머무는 위험 조류. <b>종 색 새</b>는 그 밖의 개체입니다.
            </span>
          </div>
          <div className="ml-row">
            <i className="ml-swatch ml-warn" aria-hidden>
              ⚠
            </i>
            <span>
              <b>⚠ 라벨</b> — 하도종달 철새도래지·우도 연안 등 철새 서식지(모식 위치)입니다.
            </span>
          </div>
        </details>
      </section>

      <section className="panel-section">
        <div className="section-head">
          <h2>월별 버드스트라이크 위험</h2>
          <span className="section-tag">{fmtHour(hour)} 기준 · 만기 1만 회당</span>
        </div>
        <p className="chart-explain">
          1~12월 각 달의 기대 충돌 건수를 <b>최소 절취 ↔ KDI 방식</b>으로 비교합니다. 모두 지금 시각({fmtHour(hour)}) 기준이며{' '}
          <b>막대를 누르면 그 달로 이동</b>합니다.
        </p>
        <MonthChart chart={chart} monthIdx={monthIdx} presetKey={presetKey} onMonth={onMonth} />
        <div className="chart-legend">
          <span><i style={{ background: '#7dd3fc' }} /> 최소 절취 (오름 유지)</span>
          <span><i style={{ background: '#fb7185' }} /> KDI 방식 (10곳 절취)</span>
          {presetKey === 'custom' && <span><i style={{ background: '#fbbf24', borderRadius: '50%' }} /> 사용자 선택</span>}
          <span><i className="lg-now" /> 지금 선택한 달</span>
        </div>
        {(() => {
          const curVals = chart.map((c) => (presetKey === 'none' ? c.none : presetKey === 'ols' ? c.ols : c.current));
          const peakM = curVals.indexOf(Math.max(...curVals));
          const lowM = curVals.indexOf(Math.min(...curVals));
          return (
            <p className="chart-read">
              지금은 <b>{MONTHS[monthIdx]}</b> · <b>{curVals[monthIdx].toFixed(1)}건</b>
              <br />
              가장 높은 달 <b>{peakM + 1}월 {curVals[peakM].toFixed(1)}건</b> · 가장 낮은 달 <b>{lowM + 1}월 {curVals[lowM].toFixed(1)}건</b>
              <br />
              <span className="chart-read-sub">봄·가을 이동 시기와 겨울철에 값이 커지고 여름에 작아지는 것은 계절별 도래 지수(가정) 때문입니다.</span>
            </p>
          );
        })()}
      </section>

      <section className="panel-section">
        <div className="section-head">
          <h2>절취 대상 오름</h2>
          <span className="section-tag">10곳 · 클릭해 확대</span>
        </div>

        {selectedDef && selectedStat && (
          <div className={`detail-card status-${selectedStat.status}`}>
            <div className="detail-head">
              <div>
                <h3>{selectedDef.name}</h3>
                <span className="detail-source">
                  {selectedDef.lat.toFixed(4)}°N, {selectedDef.lon.toFixed(4)}°E · {BASIS_LABEL[selectedDef.locationBasis]} · 보도 절취{' '}
                  {selectedDef.reportedCut}m
                </span>
              </div>
              <button className="icon-btn" onClick={() => onSelect(null)} aria-label="선택 해제">
                ✕
              </button>
            </div>
            <div className="detail-grid">
              <div>
                <span>모델 해발</span>
                <b>{selectedDef.reportedPeak ? `${selectedDef.reportedPeak}m (보도)` : `${Math.round(selectedStat.modelPeakM)}m (추정)`}</b>
              </div>
              <div>
                <span>모델 절취 깊이</span>
                <b className={selectedStat.cutDepthM > 1 ? 'rose' : 'amber'}>
                  {selectedStat.cutDepthM > 1 ? `${Math.round(selectedStat.cutDepthM)}m` : '0m'}
                </b>
              </div>
              <div>
                <span>절취 후 정상</span>
                <b>{Math.round(selectedStat.finalPeakM)}m</b>
              </div>
              <div>
                <span>절취 체적</span>
                <b>{formatVolume(selectedStat.cutVolumeM3)}</b>
              </div>
              <div title="절취 깊이 ÷ 원 정상 해발 × 100 (보도된 '1/3', '절반' 표현과 비교)">
                <span>정상부 제거율</span>
                <b>{selectedStat.removedPct.toFixed(1)}%</b>
              </div>
              <div>
                <span>OLS 잔존 저촉</span>
                <b className={selectedStat.remainingObstacleM > 1 ? 'amber' : 'green'}>
                  {selectedStat.remainingObstacleM > 1 ? `+${Math.round(selectedStat.remainingObstacleM)}m` : '없음'}
                </b>
              </div>
            </div>
            <p className="detail-note">{selectedDef.note}</p>
            <div className="detail-actions">
              <button className="btn btn-sm" onClick={() => onFocus(selectedDef.id)}>
                이 오름 확대
              </button>
              <label className="inline-check" onClick={(e) => e.stopPropagation()}>
                <input type="checkbox" checked={cutIds.includes(selectedDef.id)} onChange={() => onToggleCut(selectedDef.id)} />
                <span>절취 대상에 포함</span>
              </label>
            </div>
          </div>
        )}

        <details className="fold" open={!!selectedDef}>
          <summary>
            오름 10곳 목록 · 절취 토글 <small>클릭해 확대</small>
          </summary>
          <div className="fold-body fold-body-tight">
        <div className="oreum-list">
          {OREUMS.map((o, i) => {
            const st = scenario.stats[i];
            const badge =
              st.status === 'cut'
                ? { text: `−${Math.round(st.cutDepthM)}m`, cls: 'cut' }
                : st.status === 'obstacle'
                  ? { text: `저촉 +${Math.round(st.remainingObstacleM)}m`, cls: 'obstacle' }
                  : { text: '영향 없음', cls: 'clear' };
            return (
              <div
                key={o.id}
                className={`oreum-row ${selectedId === o.id ? 'selected' : ''} ${st.cut ? 'is-cut' : ''}`}
                onClick={() => onSelect(o.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') onSelect(o.id);
                }}
              >
                <span className="oreum-idx">{String(i + 1).padStart(2, '0')}</span>
                <div className="oreum-main">
                  <span className="oreum-name">{o.name}</span>
                  <span className="oreum-meta">
                    해발 {Math.round(st.modelPeakM)}m · 보도 절취 {o.reportedCut}m
                  </span>
                </div>
                <span className={`oreum-badge ${badge.cls}`}>{badge.text}</span>
                <label className="cut-toggle" title={st.cut ? '절취 대상에서 제외' : '절취 대상에 포함'} onClick={(e) => e.stopPropagation()}>
                  <input type="checkbox" checked={st.cut} onChange={() => onToggleCut(o.id)} aria-label={`${o.name} 절취 여부`} />
                  <span className="switch switch-sm" aria-hidden />
                </label>
              </div>
            );
          })}
        </div>
        {presetKey === 'custom' && (
          <div className="custom-note">
            <span>사용자 선택 시나리오입니다.</span>
            <button className="link-btn" onClick={() => onPreset('none')}>최소 절취로</button>
            <button className="link-btn" onClick={() => onPreset('ols')}>KDI 방식으로</button>
          </div>
        )}
          </div>
        </details>
      </section>
    </aside>
  );
}

function MonthChart({
  chart,
  monthIdx,
  presetKey,
  onMonth,
}: {
  chart: ChartDatum[];
  monthIdx: number;
  presetKey: PresetKey | 'custom';
  onMonth: (m: number) => void;
}) {
  const W = 316;
  const H = 144;
  const left = 26;
  const right = 4;
  const top = 24;
  const bottom = 26;
  const plotW = W - left - right;
  const plotH = H - top - bottom;
  const maxV = Math.max(0.5, ...chart.map((c) => Math.max(c.none, c.ols, presetKey === 'custom' ? c.current : 0))) * 1.12;
  const groupW = plotW / 12;
  const barW = 7;
  const y = (v: number) => top + plotH - (v / maxV) * plotH;

  const customPts = chart.map((c, m) => `${left + groupW * (m + 0.5)},${y(c.current)}`).join(' ');

  return (
    <svg
      className="month-chart"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="1~12월 각 달의 기대 충돌 건수(만기 1만 회당)를 최소 절취와 KDI 방식으로 비교한 막대그래프. 막대를 누르면 그 달로 이동합니다."
    >
      <text x={left - 2} y={9} className="chart-unit">
        기대 충돌 건수 (건 / 만기 1만 회)
      </text>
      {[0, 0.5, 1].map((t) => (
        <g key={t}>
          <line x1={left} x2={W - right} y1={y(maxV * t)} y2={y(maxV * t)} stroke="rgba(148,163,184,0.16)" strokeWidth="1" />
          <text x={left - 4} y={y(maxV * t) + 3} textAnchor="end" className="chart-tick">
            {(maxV * t).toFixed(1)}
          </text>
        </g>
      ))}
      <rect
        x={left + groupW * monthIdx + 1}
        y={top}
        width={groupW - 2}
        height={plotH}
        rx="3"
        fill="rgba(94,234,212,0.1)"
        stroke="rgba(94,234,212,0.55)"
        strokeWidth="1"
        strokeDasharray="3 2"
      />
      {chart.map((c, m) => {
        const cx = left + groupW * (m + 0.5);
        const hn = Math.max(1.5, (c.none / maxV) * plotH);
        const ho = Math.max(1.5, (c.ols / maxV) * plotH);
        return (
          <g key={m} onClick={() => onMonth(m)} style={{ cursor: 'pointer' }}>
            <title>{`${m + 1}월 · 최소 절취 ${c.none.toFixed(2)}건 / KDI 방식 ${c.ols.toFixed(2)}건${presetKey === 'custom' ? ` / 사용자 선택 ${c.current.toFixed(2)}건` : ''}`}</title>
            <rect x={left + groupW * m} y={top} width={groupW} height={H - top} fill="transparent" />
            <rect x={cx - barW - 1} y={top + plotH - hn} width={barW} height={hn} rx="1.5" fill="#7dd3fc" opacity={monthIdx === m ? 1 : 0.72} />
            <rect x={cx + 1} y={top + plotH - ho} width={barW} height={ho} rx="1.5" fill="#fb7185" opacity={monthIdx === m ? 1 : 0.78} />
            <text x={cx} y={H - 12} textAnchor="middle" className={`chart-month ${monthIdx === m ? 'active' : ''}`}>
              {m + 1}
            </text>
          </g>
        );
      })}
      {presetKey === 'custom' && (
        <polyline points={customPts} fill="none" stroke="#fbbf24" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
      )}
      {presetKey === 'custom' &&
        chart.map((c, m) => (
          <circle key={m} cx={left + groupW * (m + 0.5)} cy={y(c.current)} r={monthIdx === m ? 3.4 : 2.2} fill="#fbbf24" stroke="#0b1220" strokeWidth="1" pointerEvents="none" />
        ))}
      <line x1={left} x2={W - right} y1={top + plotH} y2={top + plotH} stroke="rgba(148,163,184,0.35)" strokeWidth="1" />
      {(() => {
        // 지금 선택한 달의 막대 위에 현재 시나리오 값과 '지금' 표시
        const c = chart[monthIdx];
        const cur = presetKey === 'none' ? c.none : presetKey === 'ols' ? c.ols : c.current;
        const cx = left + groupW * (monthIdx + 0.5);
        return (
          <g pointerEvents="none">
            <text x={cx} y={top - 7} textAnchor="middle" className="chart-cur">
              {cur.toFixed(1)}건
            </text>
            <text x={cx} y={H - 1} textAnchor="middle" className="chart-now-tag">
              ▲ 지금
            </text>
          </g>
        );
      })()}
    </svg>
  );
}
