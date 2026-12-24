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
  { key: 'cutColors', label: '깎인 곳·남은 장애물 색', hint: '빨강=깎은 곳, 파랑=메운 곳, 호박=높이 제한보다 높게 남은 곳', dot: 'linear-gradient(135deg,#ff2f8e,#f59e0b)' },
  { key: 'ghost', label: '공사 전 지형(반투명)', hint: '깎여 나가는 원래 산 모양을 반투명 보라색으로 표시', dot: 'rgba(176,108,255,0.7)' },
  { key: 'ols', label: '높이 제한선 (OLS)', hint: '활주로 주변에서 지켜야 하는 높이 한계(99m·반경 4km 등)', dot: '#fbbf24' },
  { key: 'paths', label: '비행경로 · 항공기', hint: '착륙 접근(하늘색) / 이륙 출발(주황)', dot: '#38bdf8' },
  { key: 'heatmap', label: '위험 열점(히트맵)', hint: '비행 경로 주변에서 충돌 위험이 높게 계산된 곳', dot: 'linear-gradient(135deg,#22d3ee,#fde047,#ef4444)' },
  { key: 'birds', label: '나는 새들', hint: '종류별 모양·색이 다릅니다. 실제보다 크고 많이 그렸습니다', dot: '#a3e635' },
  { key: 'hotspots', label: '서식지·관측 밀집 라벨', hint: '공개 지도 좌표 3곳 + 관측 기록이 많이 모인 곳 2곳', dot: '#5eead4' },
  { key: 'sumgol', label: '숨골 · 침수 지역', hint: '숨골 표시, 온평천(가정 위치), 물이 고이는 낮은 땅', dot: '#3b82f6' },
  { key: 'labels', label: '공항·지형 이름표', hint: '공항·성산일출봉·우도 등 (오름 이름표는 오름 절취 주제에서 표시)', dot: '#e6edf7' },
  { key: 'landuse', label: '농지 · 사라질 농지 (마을 이름)', hint: '초록=농지, 주황=공항 부지 안에 들어가는 농지 · 마을 이름 표시', dot: 'linear-gradient(135deg,#4ade80,#f97316)' },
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
          <h2>오름 깎기 시나리오</h2>
          <span className="section-tag">절취(깎기) 범위</span>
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
            <strong>최소 깎기</strong>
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
          <p>공항 부지만 높이 54m로 고르고 오름은 그대로 둔다. 높이 제한(OLS)을 넘는 오름은 깎지 않아 ‘남은 장애물’이 된다.</p>
          <div className="scenario-stats">
            <span>
              총 깎기 <b>{formatVolume(none.totalCutM3)}</b>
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
              10곳 중 {olsCut}곳 깎기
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
            높이 제한(OLS)을 넘는 <b>{olsCut}개 오름</b>의 꼭대기를 정해진 높이 한계(활주로 주변 99m 등)까지 깎는다.{' '}
            {olsClearNames.length > 0 && (
              <>
                <b>{olsClearNames.join(', ')}</b>은 단순화한 높이 한계보다 낮아 제외된다.{' '}
              </>
            )}
            실측 지형 높이와 보도된 깎기 깊이 40~100m를 나란히 비교합니다. 참고(정부 수주 용역기관)로 KDI 예비타당성조사 요약보고서의
            장애물 검토를 바탕으로 한 가정 시나리오이며, 비상도민회의는 이런 절취 전제와 부실한 생태·동굴 조사를 비판하며 사업 전면
            재검토·백지화를 요구합니다. 국토교통부는 2024년 기본계획에서 제한표면을 침투하는 27개 지형을 모두 존치한다고 밝혔습니다.
          </p>
          <div className="scenario-stats">
            <span>
              총 깎기 <b>{formatVolume(ols.totalCutM3)}</b>
            </span>
            <span>
              오름에서 깎기 <b className="rose">{formatVolume(ols.oreumCutM3)}</b>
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
            title="2025-06-19 환경영향평가 협의회에서 용역진이 대수산봉을 절취하지 않겠다고 답한 보도(KBS)를 반영한 시나리오"
          >
            대수산봉만 제외 (9곳)
          </button>
        </div>

        {/* 현재 시나리오 요약 — 큰 카드 4장 대신 한 줄 요약 */}
        <div className="mini-stats" aria-label="현재 시나리오 요약">
          <div>
            <span>총 깎기</span>
            <b className="rose">{formatVolume(scenario.totalCutM3)}</b>
          </div>
          <div>
            <span>메우기(성토)</span>
            <b className="blue">{formatVolume(scenario.totalFillM3)}</b>
          </div>
          <div>
            <span>깎는 오름</span>
            <b>
              {cutOreums}
              <small>/{totalOreums}곳</small>
            </b>
          </div>
          <div>
            <span>제한 높이를 넘는 오름</span>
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
              ? ` · 다른 산지 높이 제한 초과 ${scenario.otherViolationAreaKm2.toFixed(2)}㎢`
              : ' · 높이 제한 초과 없음'}
        </p>
      </section>
      )}

      {hasFlood && (
        <section className="panel-section">
          <div className="section-head">
            <h2>숨골 · 침수 시나리오</h2>
            <span className="section-tag">가정으로 계산 · 직접 바꿔 보기</span>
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
            <span title="한 번에 내리는 비의 총량(시간당 세기가 아님)">내리는 비(총량)</span>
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
              ? `부지 안 숨골 ${sumgolResult.buriedCount}곳과 온평천(가정 위치) ${SUMGGOL_FACTS.streamKm}km가 사라져 빗물이 저지대 3개 구역(온평리·신산리·수산리 남부)에 고인다고 가정합니다. 수위·면적은 「분석」에서 확인하세요.`
              : '숨골과 온평천(가정 위치)이 빗물을 땅속·바다로 빼내 지표에 물이 고이지 않는다고 가정했습니다.'}
          </p>
        </section>
      )}

      {/* 성산읍 마을 · 사라질 농지 — ESA WorldCover 2021(10m) + OSM 리 경계 기반 근사치 */}
      {hasOreum && (
      <section className="panel-section farm-section">
        <div className="section-head">
          <h2>성산읍 마을 · 사라질 농지</h2>
          <span className="section-tag">위성사진 분류 10m</span>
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
          ※ 유럽우주국 위성사진(10m)으로 본 농지 분류를 모델 부지 경계(약 {CROPLAND_STATS.footprintAreaKm2.toFixed(2)}㎢) 안에서 계산하고, 공개 지도(OpenStreetMap)의 마을 경계로 나눈 근사치입니다.
          부지 경계는 실제 고시 도면이 아니며, 공개 지도에는 부지 안 농지 정보가 거의 없어(0㎢) 위성사진 분류를 대신 썼습니다. 실제 땅 이용과 다를 수 있습니다.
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
        <p>
          <b>지도 조작:</b> 컴퓨터에서는 마우스 왼쪽 버튼을 누른 채 끌어 돌리고, 휠을 굴려 확대·축소합니다. 휴대폰에서는 손가락 한 개로 끌어 돌리고, 두 손가락을
          벌리거나 오므려 확대·축소합니다. 화면의 +/− 버튼과 ‘처음 시점으로’ 버튼도 쓸 수 있습니다.
        </p>
        <p>
          이 앱은 <b>비상도민회의가 공개한 문제 제기와 주장을 중심</b>에 두고, 정부·용역기관 자료는 확인·대조나 빠진 데이터를 채우는
          참고로 씁니다. 실측 지형과 공개 지도 좌표를 바탕으로 한 프로토타입이며, 활주로 위치·높이 한계(OLS)·비행 경로·새 분포·물 높이는
          추정 또는 가정이라 정확한 예측보다 조건별 비교용입니다.
        </p>
      </div>
    </aside>
  );
}
