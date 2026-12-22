import { scenarioLabel } from '../content/explain';
import { OREUMS, type PresetKey } from '../data/site';
import { formatVolume, type ScenarioResult } from '../sim/scenario';
import { PanelTabs } from './TopicBar';
import type { Topic } from './TopBar';

interface Props {
  scenario: ScenarioResult;
  presetKey: PresetKey | 'custom';
  isNoDaesusan: boolean;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onToggleCut: (id: string) => void;
  onSelectInfo: (infoId: string) => void;
  topics: Topic[];
  activeTopic: Topic;
  onSwitchTopic: (t: Topic) => void;
  onClose?: () => void;
}

/**
 * 오름 절취 분석 패널 (v0.13).
 * 절취 체적·깊이·잔존 OLS 저촉을 요약하고 검토 대상 오름 10곳의 상태를 보여 준다.
 */
export function OreumPanel({
  scenario,
  presetKey,
  isNoDaesusan,
  selectedId,
  onSelect,
  onToggleCut,
  onSelectInfo,
  topics,
  activeTopic,
  onSwitchTopic,
  onClose,
}: Props) {
  const scenarioName = scenarioLabel(presetKey, isNoDaesusan);
  const cutCount = scenario.stats.filter((s) => s.status === 'cut').length;
  const maxDepth = Math.max(0, ...scenario.stats.map((s) => s.cutDepthM));

  return (
    <aside className="panel panel-right oreum-panel">
      <div className="sheet-head">
        <b>분석 · 오름 절취</b>
        <button className="sheet-close" onClick={onClose} aria-label="분석 닫기">
          <span className="sc-mobile">✕ 닫기</span>
          <span className="sc-desktop">접기 ▶</span>
        </button>
      </div>
      <PanelTabs topics={topics} active={activeTopic} onSwitch={onSwitchTopic} />

      <section className="panel-section">
        <div className="kpi-top">
          <span className="kpi-tab kpi-tab-oreum">오름 절취</span>
          <span className="kpi-scenario">{scenarioName}</span>
          <span className="section-tag kpi-time">기준 해발 54m · OLS 99m</span>
        </div>

        <div className="oreum-hero">
          <div>
            <div className="risk-number">
              {formatVolume(scenario.oreumCutM3)}
              <small>㎥</small>
            </div>
            <div className="risk-unit">오름 정상부 절취량</div>
          </div>
          <div className="oreum-hero-side">
            <span>
              총 절취 <b>{formatVolume(scenario.totalCutM3)}</b>
            </span>
            <span>
              성토 <b>{formatVolume(scenario.totalFillM3)}</b>
            </span>
            <span>
              최대 깊이 <b>{Math.round(maxDepth)}m</b>
            </span>
          </div>
        </div>

        <div className="mini-stats" aria-label="현재 시나리오 요약">
          <div>
            <span>절취 오름</span>
            <b>
              {cutCount}
              <small>/{OREUMS.length}곳</small>
            </b>
          </div>
          <div>
            <span>잔존 OLS 저촉</span>
            <b className={scenario.obstacleCount ? 'amber' : 'green'}>
              {scenario.obstacleCount}
              <small>곳</small>
            </b>
          </div>
          <div>
            <span>OLS 초과 면적</span>
            <b>
              {scenario.violationAreaKm2.toFixed(2)}
              <small>㎢</small>
            </b>
          </div>
          <div>
            <span>기타 지형 초과</span>
            <b>
              {scenario.otherViolationAreaKm2.toFixed(2)}
              <small>㎢</small>
            </b>
          </div>
        </div>
        <p className="footnote">
          KDI 방식은 검토 10곳 중 단순화 OLS를 넘는 9곳을 절취하며, <b>은월봉</b>은 허용고도보다 낮아 영향 없음으로 계산됩니다. 절취량·깊이는
          SRTM DEM과 단순화 OLS(수평표면 99m·반경 4km, 원추·접근표면) 기준의 <b>모델 계산값</b>이며 실제 토목 설계와 다릅니다.
        </p>
      </section>

      <section className="panel-section">
        <div className="section-head">
          <h2>검토 대상 오름 10곳</h2>
          <span className="section-tag">현재 {cutCount}곳 절취</span>
        </div>
        <p className="chart-explain">
          오름을 누르면 상세 카드가 열리고, 스위치로 절취 여부를 바꿀 수 있습니다. 절취·저촉이 없는 오름(은월봉)은 지도 라벨을 표시하지 않습니다.
        </p>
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
                onClick={() => {
                  onSelect(o.id);
                  onSelectInfo(`oreum:${o.id}`);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    onSelect(o.id);
                    onSelectInfo(`oreum:${o.id}`);
                  }
                }}
              >
                <span className="oreum-idx">{String(i + 1).padStart(2, '0')}</span>
                <div className="oreum-main">
                  <span className="oreum-name">{o.name}</span>
                  <span className="oreum-meta">
                    해발 {Math.round(st.modelPeakM)}m · 보도 절취 {o.reportedCut}m · 체적 {formatVolume(st.cutVolumeM3)}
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
        <p className="footnote oreum-map-note">
          지도 표시: <b>빨강</b> = 절취 깊이 · <b>파랑</b> = 성토 · <b>호박</b> = OLS 초과 잔존 · <b>보라(고스트)</b> = 절취 전 지형.
        </p>
      </section>
    </aside>
  );
}
