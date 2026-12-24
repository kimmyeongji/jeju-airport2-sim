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
          <span className="section-tag kpi-time">공항 높이 54m · 높이 제한 99m</span>
        </div>

        <div className="oreum-hero">
          <div>
            <div className="risk-number">
              {formatVolume(scenario.oreumCutM3)}
              <small>㎥</small>
            </div>
            <div className="risk-unit">오름에서 깎아내는 흙의 양</div>
          </div>
          <div className="oreum-hero-side">
            <span>
              총 깎는 양 <b>{formatVolume(scenario.totalCutM3)}</b>
            </span>
            <span>
              메우는 흙 <b>{formatVolume(scenario.totalFillM3)}</b>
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
            <span>제한 높이를 넘는 오름</span>
            <b className={scenario.obstacleCount ? 'amber' : 'green'}>
              {scenario.obstacleCount}
              <small>곳</small>
            </b>
          </div>
          <div>
            <span>제한 초과 면적(전체)</span>
            <b>
              {scenario.violationAreaKm2.toFixed(2)}
              <small>㎢</small>
            </b>
          </div>
          <div>
            <span>이름 없는 산지 몫</span>
            <b>
              {scenario.otherViolationAreaKm2.toFixed(2)}
              <small>㎢</small>
            </b>
          </div>
        </div>
        <p className="footnote">
          <b>비상도민회의 주장(핵심):</b> 오름 절취를 전제로 한 예타·기본계획 검토와 조류·숨골·동굴·과수원 조사가 부실하다며 사업 전면
          재검토·백지화를 요구해 왔습니다(2023-04-13, 2025-09-30, 2026-05-13, 2026-11-17). 활주로에서 250m 떨어진 거대한 동굴과 육상
          양식장·감귤 과수원 조사가 빠졌다고 주장합니다(2026-05-13). 오름별 절취 체적·깊이에 대한 비상도민회의 자체 산정 수치는 확인되지
          않았습니다.
        </p>
        <p className="footnote">
          <b>이 모델의 계산(가정):</b> ‘KDI 방식’은 검토한 오름 10곳 중 단순화한 높이 제한(OLS: 활주로 주변에서 넘으면 안 되는 높이)을 넘는
          9곳을 깎고, <b>은월봉</b>은 그보다 낮아 영향이 없는 것으로 계산됩니다. 깎는 양과 깊이는 실측 지형(SRTM)과 단순화한 높이 제한(수평
          99m·반경 4km 등)을 기준으로 한 <b>모델 계산값</b>이며 실제 공사 설계와 다릅니다.
        </p>
        <p className="footnote">
          <b>참고 — 정부·용역기관은 이렇게 밝혔다(확인·대조용):</b> KDI 예비타당성조사(2016년 12월 완료) 요약보고서의 장애물 검토에서 오름
          10곳 절취가 거명됐고, 국토교통부는 2017년 실제 절취 계획은 없다고 설명했으며, 2024년 기본계획 공시에서는 제한표면을 침투하는 27개
          지형을 모두 존치하기로 밝혔습니다(2024-09-10 설명). 2025-06-19 환경영향평가 협의회에서는 용역진이 대수산봉을 절취하지 않겠다고
          답했다고 보도됐습니다(KBS).
        </p>
      </section>

      <section className="panel-section">
        <div className="section-head">
          <h2>검토 대상 오름 10곳</h2>
          <span className="section-tag">현재 {cutCount}곳 절취</span>
        </div>
        <p className="chart-explain">
          오름을 누르면 상세 카드가 열리고, 스위치로 절취 여부를 바꿀 수 있습니다. 깎을 필요가 없는 오름(은월봉)은 지도에 이름표를 띄우지 않습니다.
        </p>
        <div className="oreum-list">
          {OREUMS.map((o, i) => {
            const st = scenario.stats[i];
            const badge =
              st.status === 'cut'
                ? { text: `−${Math.round(st.cutDepthM)}m`, cls: 'cut' }
                : st.status === 'obstacle'
                  ? { text: `초과 +${Math.round(st.remainingObstacleM)}m`, cls: 'obstacle' }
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
                    높이 {Math.round(st.modelPeakM)}m · 보도 깎기 {o.reportedCut}m · 흙 {formatVolume(st.cutVolumeM3)}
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
          지도 표시: <b>빨강</b> = 깎는 깊이 · <b>파랑</b> = 메우는 흙 · <b>호박</b> = 높이 제한보다 높게 남은 곳 · <b>보라(고스트)</b> = 공사 전 지형.
        </p>
      </section>
    </aside>
  );
}
