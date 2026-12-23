import type { LayerState } from '../scene/SimulationScene';
import type { Topic } from './TopBar';
import type { PresetKey } from '../data/site';
import { SUMGGOL_FACTS } from '../data/sumgol';
import { CROPLAND_STATS } from '../data/landuse';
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
  /** 동시에 켜진 분석 주제 목록(복수 선택) */
  topics: Topic[];
  /** 시나리오 카드의 ⓘ 버튼 → 상세 카드 열기 */
  onSelectInfo: (infoId: string) => void;
  /** 모바일 바텀 시트 닫기 / 데스크톱 패널 접기 */
  onClose?: () => void;
}

const LAYER_META: { key: keyof LayerState; label: string; hint: string; dot: string }[] = [
  { key: 'cutColors', label: '절취·잔존 장애물 색상', hint: '빨강=절취, 파랑=성토, 호박=OLS 초과 잔존', dot: 'linear-gradient(135deg,#ff2f8e,#f59e0b)' },
  { key: 'ghost', label: '절취 전 지형 (고스트)', hint: '깎여 나가는 정상부를 반투명 보라색으로 표시', dot: 'rgba(176,108,255,0.7)' },
  { key: 'ols', label: '장애물 제한표면 (OLS)', hint: '수평표면 99m·반경 4km, 접근표면', dot: '#fbbf24' },
  { key: 'paths', label: '비행경로 · 항공기', hint: '접근(하늘색) / 출발(주황)', dot: '#38bdf8' },
  { key: 'heatmap', label: '위험 히트맵', hint: '경로 주변 국소 기대 충돌 밀도', dot: 'linear-gradient(135deg,#22d3ee,#fde047,#ef4444)' },
  { key: 'birds', label: '조류 에이전트', hint: '종군별 모양·색상, 개체 수는 과장', dot: '#a3e635' },
  { key: 'hotspots', label: '조류 서식지·핫스폿 라벨', hint: '이름이 붙은 서식지 6곳 · 모두 모식 범위', dot: '#5eead4' },
  { key: 'sumgol', label: '숨골 · 침수 수면', hint: '숨골 표식, 온평천(모식), 저지대 침수', dot: '#3b82f6' },
  { key: 'labels', label: '기본 시설·지형 라벨', hint: '공항·성산일출봉·우도 등 (오름 라벨은 오름 절취 주제에서 표시)', dot: '#e6edf7' },
  { key: 'landuse', label: '농지 · 사라질 농지 (리 마을)', hint: '초록=농지, 주황=계획 부지 안 농지 · 리 이름 표시', dot: 'linear-gradient(135deg,#4ade80,#f97316)' },
];

const FARM_CLASS_KO: Record<string, string> = { tree: '산림', cropland: '농지', grass: '초지', built: '시가지', bare: '나지' };

/**
 * 왼쪽 패널 = "입력(설정)".
 * 핵심 조작(절취 시나리오 · 숨골 시나리오)만 펼쳐 두고, 레이어·수직 과장·CSV는 '표시 설정'으로 접어 정보량을 줄인다.
 */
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
  topics,
  onSelectInfo,
  onClose,
}: Props) {
  const none = presets.none;
  const ols = presets.ols;
  const cutOreums = scenario.stats.filter((s) => s.status === 'cut').length;
  // KDI 방식은 '검토 대상 10곳'을 모두 깎는 것이 아니라, 단순화 OLS를 넘는 오름만 절취한다(은월봉은 허용고도 아래 → 영향 없음).
  const olsCut = ols.stats.filter((s) => s.status === 'cut').length;
  const olsClearNames = ols.stats.filter((s) => s.status !== 'cut').map((s) => s.name);
  // 켜진 분석 주제에 맞는 레이어만 목록에 보여준다(복수 선택 시 해당 레이어 모두 표시)
  const hasOreum = topics.includes('oreum');
  const hasBirds = topics.includes('birds');
  const hasFlood = topics.includes('flood');
  const maxVillageCrop = Math.max(...CROPLAND_STATS.byVillage.map((v) => v.areaKm2));
  const visibleLayers = LAYER_META.filter((l) => {
    if (l.key === 'heatmap' || l.key === 'birds' || l.key === 'hotspots') return hasBirds;
    if (l.key === 'sumgol') return hasFlood;
    if (l.key === 'paths') return hasBirds;
    if (l.key === 'cutColors' || l.key === 'ghost' || l.key === 'ols' || l.key === 'landuse') return hasOreum;
    return true;
  });
  const panelTitle = topics.length > 1 ? '복합 분석' : topic === 'flood' ? '숨골·침수' : topic === 'oreum' ? '오름 절취' : '버드스트라이크';

  return (
    <aside className="panel panel-left">
      <div className="sheet-head">
        <b>설정 · {panelTitle}</b>
        <button className="sheet-close" onClick={onClose} aria-label="설정 닫기">
          <span className="sc-mobile">✕ 닫기</span>
          <span className="sc-desktop">◀ 접기</span>
        </button>
      </div>

      {hasOreum && (
      <section className="panel-section">
        <div className="section-head">
          <h2>절취 시나리오</h2>
          <span className="section-tag">오름 절취 범위</span>
        </div>
        <div
          role="button"
          tabIndex={0}
          className={`scenario-card ${presetKey === 'none' ? 'active' : ''}`}
          onClick={() => onPreset('none')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onPreset('none');
            }
          }}
        >
          <div className="scenario-title">
            <span className="radio" />
            <strong>최소 절취</strong>
            <span className="mini-tag">오름 유지</span>
            <button
              type="button"
              className="sc-info"
              aria-label="최소 절취 시나리오 설명 보기"
              title="이 시나리오 설명 보기"
              onClick={(e) => {
                e.stopPropagation();
                onSelectInfo('scenario:none');
              }}
            >
              ⓘ
            </button>
          </div>
          <p>공항 사업부지만 54m로 정지하고 오름은 그대로 둔다. OLS를 넘는 오름은 &lsquo;미절취 장애물&rsquo;로 남는다.</p>
          <div className="scenario-stats">
            <span>
              총 절취 <b>{formatVolume(none.totalCutM3)}</b>
            </span>
            <span>
              잔존 장애물 <b className="amber">{none.obstacleCount}곳</b>
            </span>
          </div>
        </div>

        <div
          role="button"
          tabIndex={0}
          className={`scenario-card ${presetKey === 'ols' ? 'active' : ''}`}
          onClick={() => onPreset('ols')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onPreset('ols');
            }
          }}
        >
          <div className="scenario-title">
            <span className="radio" />
            <strong>KDI 방식</strong>
            <span className="mini-tag">
              검토 10곳 중 {olsCut}곳 절취
            </span>
            <button
              type="button"
              className="sc-info"
              aria-label="KDI 방식 시나리오 설명 보기"
              title="이 시나리오 설명 보기"
              onClick={(e) => {
                e.stopPropagation();
                onSelectInfo('scenario:ols');
              }}
            >
              ⓘ
            </button>
          </div>
          <p>
            OLS를 넘는 <b>{olsCut}개 오름</b>의 정상부를 허용고도(수평표면 99m·원추표면)까지 절취한다.{' '}
            {olsClearNames.length > 0 && (
              <>
                <b>{olsClearNames.join(', ')}</b>은 단순화 OLS 허용고도보다 낮아 제외된다.{' '}
              </>
            )}
            실측 DEM 높이와 보도된 절취량 40~100m를 나란히 비교.
          </p>
          <div className="scenario-stats">
            <span>
              총 절취 <b>{formatVolume(ols.totalCutM3)}</b>
            </span>
            <span>
              오름 절취 <b className="rose">{formatVolume(ols.oreumCutM3)}</b>
            </span>
          </div>
        </div>

        {presetKey === 'custom' && (
          <div className="custom-note">
            <span>
              사용자 선택 <b>
                {cutCount}/{totalOreums}곳
              </b>{' '}
              절취
            </span>
            <button className="link-btn" onClick={() => onPreset('ols')}>
              프리셋으로 되돌리기
            </button>
          </div>
        )}
        <div className="quick-row">
          <span>빠른 선택</span>
          <button
            className={`quick-btn ${isNoDaesusan ? 'active' : ''}`}
            onClick={onPresetNoDaesusan}
            title="2025년 환경영향평가 협의회에서 용역진이 대수산봉을 절취하지 않겠다고 답한 보도를 반영한 시나리오"
          >
            대수산봉만 제외 (9곳)
          </button>
        </div>

        {/* 현재 시나리오 요약 — 큰 카드 4장 대신 한 줄 요약 */}
        <div className="mini-stats" aria-label="현재 시나리오 요약">
          <div>
            <span>총 절취</span>
            <b className="rose">{formatVolume(scenario.totalCutM3)}</b>
          </div>
          <div>
            <span>성토</span>
            <b className="blue">{formatVolume(scenario.totalFillM3)}</b>
          </div>
          <div>
            <span>절취 오름</span>
            <b>
              {cutOreums}
              <small>/{totalOreums}곳</small>
            </b>
          </div>
          <div>
            <span>잔존 OLS 저촉</span>
            <b className={scenario.obstacleCount ? 'amber' : 'green'}>
              {scenario.obstacleCount}
              <small>곳</small>
            </b>
          </div>
        </div>
        <p className="mini-stat-note">
          부지 {formatVolume(scenario.footprintCutM3)} · 오름 {formatVolume(scenario.oreumCutM3)} · 최대 깊이{' '}
          {Math.round(Math.max(...scenario.stats.map((s) => s.cutDepthM)))}m
          {scenario.obstacleCount
            ? ` · 장애물 최대 +${Math.round(scenario.maxRemainingObstacleM)}m, 영향 면적 ${scenario.violationAreaKm2.toFixed(2)}㎢`
            : scenario.otherViolationAreaKm2 > 0.05
              ? ` · 기타 지형 OLS 초과 ${scenario.otherViolationAreaKm2.toFixed(2)}㎢`
              : ' · OLS 침범 없음'}
        </p>
      </section>
      )}

      {hasFlood && (
        <section className="panel-section">
          <div className="section-head">
            <h2>숨골 · 침수 시나리오</h2>
            <span className="section-tag">모식 모델 · 입력</span>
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
          <p className="sumgol-note">
            {hiddenDrainMode === 'buried'
              ? `부지 안 숨골 ${sumgolResult.buriedCount}곳과 온평천(모식) ${SUMGGOL_FACTS.streamKm}km가 사라져 빗물이 저지대 3개 구역(온평리·신산리·수산리 남부)에 고인다고 가정합니다. 수위·면적은 「분석」에서 확인하세요.`
              : '숨골과 온평천(모식)이 빗물을 지하·바다로 배수해 지표 침수가 없다고 가정했습니다.'}
          </p>
        </section>
      )}

      {/* 성산읍 마을 · 사라질 농지 — ESA WorldCover 2021(10m) + OSM 리 경계 기반 근사치 */}
      {hasOreum && (
      <section className="panel-section farm-section">
        <div className="section-head">
          <h2>성산읍 마을 · 사라질 농지</h2>
          <span className="section-tag">위성 토지피복 10m</span>
        </div>
        <button
          type="button"
          className={`farm-toggle ${layers.landuse ? 'active' : ''}`}
          onClick={() => onLayer('landuse')}
          aria-pressed={layers.landuse}
          title="지도에 농지(초록)·사라질 농지(주황)와 성산읍 리 이름을 표시합니다"
        >
          <span className="farm-toggle-box" aria-hidden>
            {layers.landuse ? '✓' : ''}
          </span>
          {layers.landuse ? '지도에 농지·마을 표시 중' : '지도에 농지·마을 표시'}
        </button>
        <div className="farm-total">
          <div className="farm-total-main">
            <span>사라질 농지 (계획 부지 안)</span>
            <b>
              {CROPLAND_STATS.croplandInFootprintKm2.toFixed(2)}
              <small>㎢</small>
            </b>
            <em>
              {CROPLAND_STATS.croplandInFootprintHa} ha · 부지의 {CROPLAND_STATS.croplandSharePct}%
            </em>
          </div>
          <div className="farm-classes">
            {CROPLAND_STATS.classInside.slice(0, 4).map((c) => (
              <span key={c.name} className={`farm-class farm-class-${c.name}`}>
                <i aria-hidden /> {FARM_CLASS_KO[c.name] ?? c.name} {c.pct}%
              </span>
            ))}
          </div>
        </div>
        <ul className="farm-villages" aria-label="리별 사라질 농지">
          {CROPLAND_STATS.byVillage.filter((v) => v.areaKm2 >= 0.005).map((v) => (
            <li key={v.name}>
              <span className="farm-v-name">{v.name}</span>
              <span className="farm-v-bar">
                <i style={{ width: `${Math.max(3, (v.areaKm2 / maxVillageCrop) * 100)}%` }} />
              </span>
              <b>
                {v.areaKm2.toFixed(2)}
                <small>㎢</small>
              </b>
              <em>{v.sharePct}%</em>
            </li>
          ))}
        </ul>
        <p className="farm-note">
          ※ ESA WorldCover 2021(10m) 경작지 분류를 모델 부지 경계(약 {CROPLAND_STATS.footprintAreaKm2.toFixed(2)}㎢) 안에서 계산하고 OSM 리 경계로 배분한 근사치입니다.
          부지 경계는 실제 고시 도면이 아니며, OSM landuse에는 부지 내부 농지 매핑이 거의 없어(0㎢) 위성 토지피복을 사용했습니다. 실제 지적·작물·휴경과 다를 수 있습니다.
        </p>
      </section>
      )}

      {/* 표시 설정(레이어·수직 과장·내보내기)은 오름 절취 주제가 꺼져 있으면 펼쳐 둔다 */}
      <details className="fold" open={hasOreum ? undefined : true}>
        <summary>
          표시 설정 · 레이어 <small>수직 과장 · CSV</small>
        </summary>
        <div className="fold-body">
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
          <div className="fold-exag">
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
          </div>
          <div className="foot-actions">
            <button className="link-btn" onClick={onExportCsv}>
              현재 결과 CSV 내보내기
            </button>
            <button className="link-btn" onClick={onOpenMethod}>
              방법론·가정·출처 →
            </button>
          </div>
        </div>
      </details>

      <div className="panel-foot compact">
        <p>실측 DEM(SRTM 30m) + OSM 좌표 기반 프로토타입. 활주로 기준점·OLS·비행경로·조류·숨골 침수는 추정·가정이며, 절대값보다 시나리오 간 상대 비교용입니다.</p>
      </div>
    </aside>
  );
}
