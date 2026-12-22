import type { LayerState } from '../scene/SimulationScene';
import type { Topic } from './TopBar';
import type { PresetKey } from '../data/site';
import { SUMGGOL_FACTS } from '../data/sumgol';
import type { HiddenDrainMode, SumgolResult } from '../sim/sumgol';
import { formatVolume, type ScenarioResult } from '../sim/scenario';

interface Props {
  scenario: ScenarioResult;
  presetKey: PresetKey | 'custom';
  onPreset: (p: PresetKey) => void;
  layers: LayerState;
  onLayer: (key: keyof LayerState) => void;
  exag: number;
  onExag: (v: number) => void;
  presets: Record<PresetKey, ScenarioResult>;
  cutCount: number;
  totalOreums: number;
  isNoDaesusan: boolean;
  onPresetNoDaesusan: () => void;
  onExportCsv: () => void;
  onOpenMethod: () => void;
  hiddenDrainMode: HiddenDrainMode;
  onHiddenDrainMode: (m: HiddenDrainMode) => void;
  rainfallMm: number;
  onRainfall: (mm: number) => void;
  sumgolResult: SumgolResult;
  /** 현재 분석 주제 — 주제에 맞는 레이어·설정만 보여준다 */
  topic: Topic;
}

const LAYER_META: { key: keyof LayerState; label: string; hint: string; dot: string }[] = [
  { key: 'cutColors', label: '절취·잔존 장애물 색상', hint: '빨강=절취, 파랑=성토, 호박=OLS 초과 잔존', dot: 'linear-gradient(135deg,#ff2f8e,#f59e0b)' },
  { key: 'ghost', label: '절취 전 지형 (고스트)', hint: '깎여 나가는 정상부를 반투명 보라색으로 표시', dot: 'rgba(176,108,255,0.7)' },
  { key: 'ols', label: '장애물 제한표면 (OLS)', hint: '수평표면 99m·반경 4km, 접근표면', dot: '#fbbf24' },
  { key: 'paths', label: '비행경로 · 항공기', hint: '접근(하늘색) / 출발(주황)', dot: '#38bdf8' },
  { key: 'heatmap', label: '위험 히트맵', hint: '경로 주변 국소 기대 충돌 밀도', dot: 'linear-gradient(135deg,#22d3ee,#fde047,#ef4444)' },
  { key: 'birds', label: '조류 에이전트', hint: '종별 색상, 개체 수는 과장', dot: '#a3e635' },
  { key: 'hotspots', label: '조류 서식지·핫스폿 라벨', hint: '하도종달 철새도래지·우도 연안 등 (모식)', dot: '#5eead4' },
  { key: 'sumgol', label: '숨골 · 침수 수면', hint: '숨골 표식, 온평천(모식), 저지대 침수', dot: '#3b82f6' },
  { key: 'labels', label: '오름 · 시설 라벨', hint: '오름 상태와 절취 깊이 표시', dot: '#e6edf7' },
];

export function LeftPanel({
  scenario,
  presetKey,
  onPreset,
  layers,
  onLayer,
  exag,
  onExag,
  presets,
  cutCount,
  totalOreums,
  isNoDaesusan,
  onPresetNoDaesusan,
  onExportCsv,
  onOpenMethod,
  hiddenDrainMode,
  onHiddenDrainMode,
  rainfallMm,
  onRainfall,
  sumgolResult,
  topic,
}: Props) {
  const none = presets.none;
  const ols = presets.ols;
  const cutOreums = scenario.stats.filter((s) => s.status === 'cut').length;
  // 버드스트라이크 주제에서는 숨골 레이어를, 숨골·침수 주제에서는 조류 레이어를 숨긴다
  const visibleLayers = LAYER_META.filter((l) =>
    topic === 'flood' ? l.key !== 'heatmap' && l.key !== 'birds' && l.key !== 'hotspots' : l.key !== 'sumgol',
  );

  return (
    <aside className="panel panel-left">
      <section className="panel-section">
        <div className="section-head">
          <h2>시나리오</h2>
          <span className="section-tag">절취 범위</span>
        </div>
        <button className={`scenario-card ${presetKey === 'none' ? 'active' : ''}`} onClick={() => onPreset('none')}>
          <div className="scenario-title">
            <span className="radio" />
            <strong>최소 절취</strong>
            <span className="mini-tag">오름 유지</span>
          </div>
          <p>공항 사업부지만 54m로 정지하고 오름은 그대로 둔다. OLS를 넘는 오름은 &lsquo;미절취 장애물&rsquo;로 표시.</p>
          <div className="scenario-stats">
            <span>
              총 절취 <b>{formatVolume(none.totalCutM3)}</b>
            </span>
            <span>
              잔존 장애물 <b className="amber">{none.obstacleCount}곳</b>
            </span>
          </div>
        </button>

        <button className={`scenario-card ${presetKey === 'ols' ? 'active' : ''}`} onClick={() => onPreset('ols')}>
          <div className="scenario-title">
            <span className="radio" />
            <strong>KDI 방식</strong>
            <span className="mini-tag">10곳 절취</span>
          </div>
          <p>OLS를 넘는 10개 오름의 정상부를 허용고도(수평표면 99m·원추표면)까지 절취. 실측 DEM 높이와 보도된 절취량 40~100m를 나란히 비교.</p>
          <div className="scenario-stats">
            <span>
              총 절취 <b>{formatVolume(ols.totalCutM3)}</b>
            </span>
            <span>
              오름 절취 <b className="rose">{formatVolume(ols.oreumCutM3)}</b>
            </span>
          </div>
        </button>

        {presetKey === 'custom' && (
          <div className="custom-note">
            <span>
              사용자 선택 <b>{cutCount}/{totalOreums}곳</b> 절취
            </span>
            <button className="link-btn" onClick={() => onPreset('ols')}>
              프리셋으로 되돌리기
            </button>
          </div>
        )}
        <div className="quick-row">
          <span>빠른 선택</span>
          <button className={`quick-btn ${isNoDaesusan ? 'active' : ''}`} onClick={onPresetNoDaesusan} title="2025년 환경영향평가 협의회에서 용역진이 대수산봉을 절취하지 않겠다고 답한 보도를 반영한 시나리오">
            대수산봉만 제외 (9곳)
          </button>
        </div>
      </section>

      {topic === 'flood' && (
          <section className="panel-section">
            <div className="section-head">
              <h2>숨골 · 침수 시나리오</h2>
              <span className="section-tag">모식 모델</span>
            </div>
            <div className="seg" role="group" aria-label="숨골 시나리오">
              <button className={hiddenDrainMode === 'preserve' ? 'active' : ''} onClick={() => onHiddenDrainMode('preserve')}>
                숨골·온평천 유지
              </button>
              <button className={hiddenDrainMode === 'buried' ? 'active danger' : ''} onClick={() => onHiddenDrainMode('buried')}>
                공항 건설 (매몰)
              </button>
            </div>
            <div className="rain-row">
              <span>강우량</span>
              <input
                className="slider"
                type="range"
                min={20}
                max={200}
                step={10}
                value={rainfallMm}
                onChange={(e) => onRainfall(Number(e.target.value))}
                aria-label="강우량(mm)"
              />
              <b>{rainfallMm}mm</b>
            </div>
            <div className="stat-grid stat-grid-3">
              <div className="stat-box">
                <span className="stat-label">매몰되는 숨골</span>
                <span className={`stat-value ${hiddenDrainMode === 'buried' ? 'rose' : 'green'}`}>
                  {hiddenDrainMode === 'buried' ? sumgolResult.buriedCount : 0}
                  <small> / {sumgolResult.buriedCount + sumgolResult.activeCount}곳</small>
                </span>
                <span className="stat-sub">대표 모식 지점</span>
              </div>
              <div className="stat-box">
                <span className="stat-label">지표 유출량</span>
                <span className="stat-value blue">{formatVolume(sumgolResult.runoffM3)}</span>
                <span className="stat-sub">{hiddenDrainMode === 'buried' ? '부지+고지 → 저지대' : '숨골·하천으로 배수'}</span>
              </div>
              <div className="stat-box">
                <span className="stat-label">침수 면적</span>
                <span className={`stat-value ${sumgolResult.floodedAreaKm2 > 0.01 ? 'amber' : 'green'}`}>
                  {sumgolResult.floodedAreaKm2.toFixed(2)}
                  <small> ㎢</small>
                </span>
                <span className="stat-sub">최대 수심 {sumgolResult.maxDepthM.toFixed(2)}m</span>
              </div>
            </div>
            <p className="sumgol-note">
              {hiddenDrainMode === 'buried'
                ? `부지 안 숨골 ${sumgolResult.buriedCount}곳과 온평천(모식) ${SUMGGOL_FACTS.streamKm}km 구간이 사라져, 빗물이 온평리·신산리·수산리 남부 저지대에 고인다고 가정했습니다.`
                : '숨골과 온평천(모식)이 빗물을 지하·바다로 배수해 지표 침수가 없다고 가정했습니다.'}
            </p>
            <p className="sumgol-fact">
              보도 기준: 예정지 숨골 {SUMGGOL_FACTS.eiaCount}곳(전략환경영향평가 초안) → {SUMGGOL_FACTS.survey2019}곳(2019 주민·환경단체 조사) →{' '}
              {SUMGGOL_FACTS.reported2023}여 곳(2023 KBS). 저류지 {SUMGGOL_FACTS.reservoirs}곳과 온평천 {SUMGGOL_FACTS.streamKm}km도 사라질 수 있다는
              지적이 있었습니다. 위치·수위는 실제 조사가 아닌 모식값입니다.
            </p>
            <button className="link-btn" onClick={onOpenMethod}>
              숨골·침수 모델 가정 보기 →
            </button>
          </section>
      )}

      <section className="panel-section">
        <div className="section-head">
          <h2>현재 시나리오</h2>
          <span className="section-tag">실시간 계산</span>
        </div>
        <div className="stat-grid">
          <div className="stat-box">
            <span className="stat-label">총 절취량</span>
            <span className="stat-value rose">{formatVolume(scenario.totalCutM3)}</span>
            <span className="stat-sub">부지 {formatVolume(scenario.footprintCutM3)} · 오름 {formatVolume(scenario.oreumCutM3)}</span>
          </div>
          <div className="stat-box">
            <span className="stat-label">성토량 (부지)</span>
            <span className="stat-value blue">{formatVolume(scenario.totalFillM3)}</span>
            <span className="stat-sub">공항 부지 내를 54m로 정지</span>
          </div>
          <div className="stat-box">
            <span className="stat-label">절취된 오름</span>
            <span className="stat-value">{cutOreums}<small> / {totalOreums}곳</small></span>
            <span className="stat-sub">최대 깊이 {Math.round(Math.max(...scenario.stats.map((s) => s.cutDepthM)))}m</span>
          </div>
          <div className="stat-box">
            <span className="stat-label">잔존 OLS 저촉</span>
            <span className={`stat-value ${scenario.obstacleCount ? 'amber' : 'green'}`}>{scenario.obstacleCount}<small>곳</small></span>
            <span className="stat-sub">
              {scenario.obstacleCount
                ? `최대 +${Math.round(scenario.maxRemainingObstacleM)}m · 영향 면적 ${scenario.violationAreaKm2.toFixed(2)}㎢`
                : scenario.otherViolationAreaKm2 > 0.05
                  ? `명명 오름 0곳 · 기타 지형 ${scenario.otherViolationAreaKm2.toFixed(2)}㎢`
                  : 'OLS 침범 없음'}
            </span>
          </div>
        </div>
      </section>

      <section className="panel-section">
        <div className="section-head">
          <h2>레이어</h2>
          <span className="section-tag">표시</span>
        </div>
        <div className="layer-list">
          {visibleLayers.map((l) => (
            <label key={l.key} className="layer-row" title={l.hint}>
              <span className="layer-dot" style={{ background: l.dot }} />
              <span className="layer-text">
                <span className="layer-name">{l.label}</span>
                <span className="layer-hint">{l.hint}</span>
              </span>
              <input type="checkbox" checked={layers[l.key]} onChange={() => onLayer(l.key)} />
              <span className="switch" aria-hidden />
            </label>
          ))}
        </div>
      </section>

      <section className="panel-section">
        <div className="section-head">
          <h2>지형 수직 과장</h2>
          <span className="section-value">×{exag.toFixed(1)}</span>
        </div>
        <input
          className="slider"
          type="range"
          min={1.5}
          max={5}
          step={0.5}
          value={exag}
          onChange={(e) => onExag(Number(e.target.value))}
          aria-label="지형 수직 과장"
        />
        <div className="slider-scale">
          <span>×1.5 (완만)</span>
          <span>×5.0 (극적)</span>
        </div>
      </section>

      <section className="panel-foot">
        <p>
          <b>실측 DEM(SRTM 30m) + OSM 좌표 기반 프로토타입.</b> 지형과 지명 위치는 실제 자료를 썼지만, 활주로 기준점·OLS·비행경로·
          조류 모델은 추정·가정입니다. 절취량·위험도는 절대값이 아닌 <b>시나리오 간 상대 비교</b>용으로 읽어야 합니다.
        </p>
        <div className="foot-actions">
          <button className="link-btn" onClick={onOpenMethod}>
            방법론·가정·출처 →
          </button>
          <button className="link-btn" onClick={onExportCsv}>
            현재 결과 CSV 내보내기
          </button>
        </div>
      </section>
    </aside>
  );
}
