import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FloodPanel } from './components/FloodPanel';
import { IslandPanel } from './components/IslandPanel';
import { LeftPanel } from './components/LeftPanel';
import { MobileBar } from './components/MobileBar';
import { MethodModal } from './components/MethodModal';
import { RightPanel, type ChartDatum } from './components/RightPanel';
import { Timeline } from './components/Timeline';
import { TopBar, detailViewsFor, type AppMode, type Topic } from './components/TopBar';
import { MapHint, TopicBar } from './components/TopicBar';
import { OREUMS, type PresetKey } from './data/site';
import { IslandScene } from './scene/IslandScene';
import { SimulationScene, type LayerState, type ViewPreset } from './scene/SimulationScene';
import { getBirdFields, type BirdFields } from './sim/birds';
import { ALL_OREUM_IDS, MONTHS, MONTHS_EN, createEngine, rateFor, runRisk } from './sim/engine';
import { getScenario } from './sim/scenario';
import { simulateSumgol, type HiddenDrainMode } from './sim/sumgol';

const INITIAL_LAYERS: LayerState = {
  cutColors: true,
  ghost: true,
  labels: true,
  ols: true,
  paths: true,
  heatmap: true,
  birds: true,
  hotspots: true,
  sumgol: true,
};

/** 분석 주제별 기본 시점 프리셋 */
const TOPIC_VIEW: Record<Topic, ViewPreset> = { birds: 'birds', flood: 'flood' };

/** 제주 전도 장소 id → 카메라 프리셋 & 상단 칩 id */
const ISLAND_FOCUS: Record<string, string> = {
  'jeju-airport': 'jeju',
  airport2: 'airport2',
  seongsan: 'east',
  udo: 'east',
  hado: 'east',
  hallasan: 'hallasan',
  'jeju-city': 'jeju',
  seogwipo: 'hallasan',
};

export default function App() {
  const engine = useMemo(() => createEngine(), []);
  const [mode, setMode] = useState<AppMode>('island'); // 첫 화면: 제주 전도 모형
  const [selectedSite, setSelectedSite] = useState('airport2');
  const [islandFocus, setIslandFocus] = useState('overview');

  const [cutIds, setCutIds] = useState<string[]>(ALL_OREUM_IDS);
  const [monthIdx, setMonthIdx] = useState(9); // 10월 (가을 이동 시기)
  const [hour, setHour] = useState(7);
  const [playing, setPlaying] = useState(false);
  const [exag, setExag] = useState(3.5);
  const [layers, setLayers] = useState<LayerState>(INITIAL_LAYERS);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<ViewPreset>('overview');
  const [autoRotate, setAutoRotate] = useState(false);
  const [methodOpen, setMethodOpen] = useState(false);
  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);
  const [hiddenDrainMode, setHiddenDrainMode] = useState<HiddenDrainMode>('buried');
  const [rainfallMm, setRainfallMm] = useState(100);
  // 상세 모드의 분석 주제 — 버드스트라이크와 숨골·침수는 서로 다른 모델이므로 한 번에 하나만 표시한다
  const [topic, setTopic] = useState<Topic>('birds');
  const [floodAnimKey, setFloodAnimKey] = useState(0);
  // 모바일: 시점 선택 바텀 시트 / 데스크톱: 패널 숨기기(지도만 크게 보기)
  const [viewsOpen, setViewsOpen] = useState(false);
  const [panelsHidden, setPanelsHidden] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const islandRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<SimulationScene | null>(null);
  const islandSceneRef = useRef<IslandScene | null>(null);
  const selectedSiteRef = useRef(selectedSite);
  selectedSiteRef.current = selectedSite;
  const islandFocusRef = useRef(islandFocus);
  islandFocusRef.current = islandFocus;
  const topicRef = useRef(topic);
  topicRef.current = topic;

  // ── 파생 상태 (실시간 재계산) ────────────────────────────────
  const scenario = useMemo(() => getScenario(engine.world, cutIds), [engine, cutIds]);
  const fields = useMemo<BirdFields>(() => getBirdFields(cutIds), [cutIds]);
  const risk = useMemo(() => runRisk(engine, fields, scenario, monthIdx, hour), [engine, fields, scenario, monthIdx, hour]);
  const sumgolResult = useMemo(
    () => simulateSumgol(engine.world, scenario, hiddenDrainMode, rainfallMm),
    [engine, scenario, hiddenDrainMode, rainfallMm],
  );
  const presetKey: PresetKey | 'custom' = cutIds.length === 0 ? 'none' : cutIds.length === ALL_OREUM_IDS.length ? 'ols' : 'custom';
  // 주제에 맞지 않는 레이어는 씬에 넘기기 전에 강제로 끈다(겹침 방지)
  const effectiveLayers = useMemo<LayerState>(
    () => ({
      ...layers,
      sumgol: topic === 'flood' && layers.sumgol,
      heatmap: topic === 'birds' && layers.heatmap,
      birds: topic === 'birds' && layers.birds,
      hotspots: topic === 'birds' && layers.hotspots,
    }),
    [layers, topic],
  );

  const chart = useMemo<ChartDatum[]>(
    () =>
      MONTHS.map((_, m) => ({
        none: rateFor(engine, engine.presets.none.fields, engine.presets.none.scenario, m, hour),
        ols: rateFor(engine, engine.presets.ols.fields, engine.presets.ols.scenario, m, hour),
        current: rateFor(engine, fields, scenario, m, hour),
      })),
    [engine, fields, scenario, hour],
  );
  const monthRates = useMemo(() => chart.map((c) => c.current), [chart]);
  if (import.meta.env.DEV) {
    (window as unknown as { __sim?: unknown }).__sim = { engine, scenario, risk, fields, chart, presetKey, sumgolResult, mode, topic };
  }

  // ── 상세 씬: 상세 모드일 때만 생성 ────────────────────────────
  useEffect(() => {
    if (mode !== 'detail') return;
    const el = containerRef.current;
    if (!el) return;
    const scene = new SimulationScene(el, engine.world, {
      onSelectOreum: (id) => {
        setSelectedId(id);
        if (id) sceneRef.current?.focusOreum(id);
      },
      onHoverOreum: () => {},
    });
    sceneRef.current = scene;
    scene.setView(TOPIC_VIEW[topicRef.current]);
    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, [mode, engine]);

  // ── 제주 전도 씬: 전도 모드일 때만 생성 ───────────────────────
  useEffect(() => {
    if (mode !== 'island') return;
    const el = islandRef.current;
    if (!el) return;
    const s = new IslandScene(el, {
      onSelectSite: (id) => {
        setSelectedSite(id);
        islandSceneRef.current?.setSelected(id);
        const f = ISLAND_FOCUS[id] ?? 'overview';
        setIslandFocus(f);
        islandSceneRef.current?.focus(f);
      },
    });
    islandSceneRef.current = s;
    s.setSelected(selectedSiteRef.current);
    s.focus(islandFocusRef.current);
    return () => {
      s.dispose();
      islandSceneRef.current = null;
    };
  }, [mode]);

  // ── 상태 → 상세 씬 반영 ──────────────────────────────────────
  useEffect(() => {
    if (mode !== 'detail') return;
    sceneRef.current?.setState({
      scenario,
      fields,
      risk,
      monthIdx,
      hour,
      exag,
      layers: effectiveLayers,
      selectedOreum: selectedId,
      hiddenDrain: sumgolResult,
      floodAnimKey,
    });
  }, [mode, scenario, fields, risk, monthIdx, hour, exag, effectiveLayers, selectedId, sumgolResult, floodAnimKey]);

  useEffect(() => {
    sceneRef.current?.setAutoRotate(autoRotate);
  }, [autoRotate]);

  // ── 자동 재생 ────────────────────────────────────────────────
  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => {
      setMonthIdx((m) => (m + 1) % 12);
      setHour((h) => (h + 1) % 24);
    }, 800);
    return () => window.clearInterval(t);
  }, [playing]);

  // ── 핸들러 ───────────────────────────────────────────────────
  const handleView = useCallback((v: ViewPreset) => {
    setView(v);
    setViewsOpen(false);
    sceneRef.current?.setView(v);
  }, []);

  // 모바일 바텀 시트: 한 번에 하나만 열린다
  const handleToggleLeft = useCallback(() => {
    setViewsOpen(false);
    setLeftOpen((v) => !v);
    setRightOpen(false);
  }, []);

  const handleToggleRight = useCallback(() => {
    setViewsOpen(false);
    setRightOpen((v) => !v);
    setLeftOpen(false);
  }, []);

  const handleToggleViews = useCallback(() => {
    setViewsOpen((v) => !v);
    setLeftOpen(false);
    setRightOpen(false);
  }, []);

  const handleMode = useCallback((m: AppMode) => {
    setMode(m);
    setLeftOpen(false);
    setRightOpen(false);
    setViewsOpen(false);
    if (m === 'detail') setView(TOPIC_VIEW[topicRef.current]);
  }, []);

  /** 분석 주제 전환: 한 주제의 시각화·패널만 보이게 하고, 주제에 맞는 시점으로 이동 */
  const handleTopic = useCallback((t: Topic) => {
    setTopic(t);
    setView(TOPIC_VIEW[t]);
    setRightOpen(false);
    setViewsOpen(false);
    sceneRef.current?.setView(TOPIC_VIEW[t]);
    if (t === 'flood') setFloodAnimKey((k) => k + 1);
    if (t === 'birds') {
      // 버드스트라이크로 돌아오면 히트맵·조류 레이어를 켜 둔 상태로 보여준다
      setLayers((prev) => ({ ...prev, heatmap: true, birds: true, hotspots: true }));
    } else {
      setLayers((prev) => ({ ...prev, sumgol: true }));
    }
  }, []);

  const handleReplayFlood = useCallback(() => {
    setFloodAnimKey((k) => k + 1);
  }, []);

  // ── 키보드 단축키: 1 제주 전도 / 2 제2공항 상세 / B 버드스트라이크 / F 숨골·침수 / Esc 닫기 ──────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === '1') handleMode('island');
      else if (e.key === '2') handleMode('detail');
      else if (e.key === 'b' || e.key === 'B') handleTopic('birds');
      else if (e.key === 'f' || e.key === 'F') handleTopic('flood');
      else if (e.key === 'Escape') {
        setMethodOpen(false);
        setLeftOpen(false);
        setRightOpen(false);
        setViewsOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleMode, handleTopic]);

  const handleEnterDetail = useCallback(() => {
    setMode('detail');
    setLeftOpen(false);
    setRightOpen(false);
    setViewsOpen(false);
    setView(TOPIC_VIEW[topicRef.current]);
  }, []);

  const handleIslandSelect = useCallback((id: string) => {
    setSelectedSite(id);
    islandSceneRef.current?.setSelected(id);
    const f = ISLAND_FOCUS[id] ?? 'overview';
    setIslandFocus(f);
    islandSceneRef.current?.focus(f);
  }, []);

  const handleIslandFocus = useCallback((id: string) => {
    setIslandFocus(id);
    islandSceneRef.current?.focus(id);
  }, []);

  const handlePreset = useCallback((p: PresetKey) => {
    setCutIds(p === 'none' ? [] : ALL_OREUM_IDS);
  }, []);

  const handleToggleCut = useCallback((id: string) => {
    setCutIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  const handleNoDaesusan = useCallback(() => {
    setCutIds(ALL_OREUM_IDS.filter((id) => id !== 'daesusan'));
  }, []);

  const handleExportCsv = useCallback(() => {
    const lines: string[][] = [];
    lines.push(['구분', '값']);
    lines.push(['분석_주제', topic === 'birds' ? '버드스트라이크' : '숨골·침수']);
    lines.push(['시나리오', presetKey === 'none' ? '최소 절취' : presetKey === 'ols' ? 'KDI 방식(10곳)' : `사용자 선택(${cutIds.length}곳)`]);
    lines.push(['기준월', MONTHS[monthIdx], '기준시각', `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.round((hour % 1) * 60)).padStart(2, '0')}`]);
    lines.push(['총_절취량_m3', scenario.totalCutM3.toFixed(0), '부지_절취_m3', scenario.footprintCutM3.toFixed(0), '오름_절취_m3', scenario.oreumCutM3.toFixed(0), '부지_성토_m3', scenario.totalFillM3.toFixed(0)]);
    lines.push(['잔존_OLS_저촉_오름수', String(scenario.obstacleCount), 'OLS_초과_면적_km2', scenario.violationAreaKm2.toFixed(3), '기타지형_초과_면적_km2', scenario.otherViolationAreaKm2.toFixed(3)]);
    lines.push(['기대_충돌_만기1만회', risk.expectedPer10k.toFixed(3), '포아송90_하한', risk.lowPer10k.toFixed(3), '포아송90_상한', risk.highPer10k.toFixed(3)]);
    lines.push([]);
    lines.push(['오름', '위도', '경도', '좌표근거', '모델정상해발_m', '보도해발_m', '보도절취_m', '모델절취_m', '절취후정상_m', '잔존OLS저촉_m', '절취체적_m3', 'OLS까지_제거가능체적_m3', '정상부제거율_pct', '상태']);
    for (const st of scenario.stats) {
      const o = OREUMS.find((d) => d.id === st.id)!;
      lines.push([
        o.name, o.lat.toFixed(5), o.lon.toFixed(5), o.locationBasis,
        st.modelPeakM.toFixed(1), o.reportedPeak != null ? String(o.reportedPeak) : '', String(o.reportedCut),
        st.cutDepthM.toFixed(1), st.finalPeakM.toFixed(1), st.remainingObstacleM.toFixed(1),
        st.cutVolumeM3.toFixed(0), st.potentialAboveOlsM3.toFixed(0), st.removedPct.toFixed(2), st.status,
      ]);
    }
    lines.push([]);
    lines.push(['숨골_시나리오', hiddenDrainMode === 'buried' ? '공항 건설(매몰)' : '숨골·온평천 유지', '강우량_mm', String(rainfallMm)]);
    lines.push(['매몰_숨골_대표지점', String(hiddenDrainMode === 'buried' ? sumgolResult.buriedCount : 0), '지표_유출량_m3', sumgolResult.runoffM3.toFixed(0), '침수_면적_km2', sumgolResult.floodedAreaKm2.toFixed(3), '최대_수심_m', sumgolResult.maxDepthM.toFixed(2)]);
    for (const z of sumgolResult.zones) {
      lines.push([`침수구역_${z.name}`, z.levelM == null ? '침수 없음' : `수위 ${z.levelM.toFixed(1)}m, 최대수심 ${z.maxDepthM.toFixed(2)}m, 면적 ${z.floodedAreaKm2.toFixed(3)}km2`]);
    }
    lines.push([]);
    lines.push(['출처', '지형: OpenTopoData SRTM 30m / 좌표: OpenStreetMap(Nominatim) / 보도: KBS·한겨레·헤드라인제주·연합뉴스']);
    lines.push(['주의', '활주로 기준점(ARP)·OLS·비행경로·조류·숨골 침수 모델은 추정·가정이며, 절대값이 아닌 시나리오 간 상대 비교용']);
    const csv = '\uFEFF' + lines.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jeju2-sim_${presetKey}_${MONTHS_EN[monthIdx]}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }, [topic, presetKey, cutIds.length, monthIdx, hour, scenario, risk, hiddenDrainMode, rainfallMm, sumgolResult]);

  const handleLayer = useCallback((key: keyof LayerState) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleSelect = useCallback((id: string | null) => {
    setSelectedId(id);
    if (id) sceneRef.current?.focusOreum(id);
  }, []);

  const handleFocus = useCallback((id: string) => {
    sceneRef.current?.focusOreum(id);
  }, []);

  const handleMonth = useCallback((m: number) => {
    setMonthIdx(m);
    setPlaying(false);
  }, []);

  return (
    <div className={`app ${panelsHidden && mode === 'detail' ? 'panels-hidden' : ''}`}>
      {mode === 'island' ? <div className="canvas-wrap" ref={islandRef} /> : <div className="canvas-wrap" ref={containerRef} />}

      <TopBar
        mode={mode}
        onMode={handleMode}
        topic={topic}
        view={view}
        onView={handleView}
        autoRotate={autoRotate}
        onAutoRotate={() => setAutoRotate((v) => !v)}
        onOpenMethod={() => setMethodOpen(true)}
        leftOpen={leftOpen}
        rightOpen={rightOpen}
        onToggleLeft={handleToggleLeft}
        onToggleRight={handleToggleRight}
        panelsHidden={panelsHidden}
        onTogglePanels={() => setPanelsHidden((v) => !v)}
        islandFocus={islandFocus}
        onIslandFocus={handleIslandFocus}
      />

      {mode === 'detail' && (
        <>
          <TopicBar topic={topic} onTopic={handleTopic} />
          <MapHint topic={topic} />
        </>
      )}

      {mode === 'island' ? (
        <div className={leftOpen ? 'drawer-open-left' : ''}>
          <IslandPanel
            selectedId={selectedSite}
            onSelect={handleIslandSelect}
            onOpenMethod={() => setMethodOpen(true)}
            onEnterDetail={handleEnterDetail}
            onClose={() => setLeftOpen(false)}
          />
        </div>
      ) : (
        <>
          <div className={leftOpen ? 'drawer-open-left' : ''}>
            <LeftPanel
              scenario={scenario}
              presetKey={presetKey}
              onPreset={handlePreset}
              layers={layers}
              onLayer={handleLayer}
              exag={exag}
              onExag={setExag}
              presets={{ none: engine.presets.none.scenario, ols: engine.presets.ols.scenario }}
              cutCount={cutIds.length}
              totalOreums={ALL_OREUM_IDS.length}
              isNoDaesusan={presetKey === 'custom' && cutIds.length === ALL_OREUM_IDS.length - 1 && !cutIds.includes('daesusan')}
              onPresetNoDaesusan={handleNoDaesusan}
              onExportCsv={handleExportCsv}
              onOpenMethod={() => setMethodOpen(true)}
              hiddenDrainMode={hiddenDrainMode}
              onHiddenDrainMode={setHiddenDrainMode}
              rainfallMm={rainfallMm}
              onRainfall={setRainfallMm}
              sumgolResult={sumgolResult}
              topic={topic}
              onClose={() => setLeftOpen(false)}
            />
          </div>

          <div className={rightOpen ? 'drawer-open-right' : ''}>
            {topic === 'birds' ? (
              <RightPanel
                risk={risk}
                scenario={scenario}
                presetKey={presetKey}
                monthIdx={monthIdx}
                hour={hour}
                cutIds={cutIds}
                onToggleCut={handleToggleCut}
                onPreset={handlePreset}
                selectedId={selectedId}
                onSelect={handleSelect}
                onFocus={handleFocus}
                chart={chart}
                onMonth={handleMonth}
                onClose={() => setRightOpen(false)}
              />
            ) : (
              <FloodPanel
                mode={hiddenDrainMode}
                rainfallMm={rainfallMm}
                result={sumgolResult}
                onReplay={handleReplayFlood}
                onOpenMethod={() => setMethodOpen(true)}
                onClose={() => setRightOpen(false)}
              />
            )}
          </div>

          <Timeline
            monthIdx={monthIdx}
            hour={hour}
            playing={playing}
            onMonth={handleMonth}
            onHour={setHour}
            onPlay={() => setPlaying((p) => !p)}
            monthRates={monthRates}
          />
        </>
      )}

      <MobileBar
        mode={mode}
        topic={topic}
        leftOpen={leftOpen}
        rightOpen={rightOpen}
        viewsOpen={viewsOpen}
        onToggleLeft={handleToggleLeft}
        onToggleRight={handleToggleRight}
        onToggleViews={handleToggleViews}
        onEnterDetail={handleEnterDetail}
      />

      {viewsOpen && mode === 'detail' && (
        <>
          <div className="sheet-scrim" onClick={() => setViewsOpen(false)} />
          <div className="mobile-sheet" role="dialog" aria-label="시점 선택">
            <div className="sheet-head">
              <b>시점 선택</b>
              <button className="sheet-close" onClick={() => setViewsOpen(false)} aria-label="시점 선택 닫기">
                ✕ 닫기
              </button>
            </div>
            <div className="mview-grid">
              {detailViewsFor(topic).map((v) => (
                <button key={v.id} className={`mview-btn ${view === v.id ? 'active' : ''}`} onClick={() => handleView(v.id)}>
                  {v.label}
                </button>
              ))}
            </div>
            <div className="mview-foot">
              <button className={`mview-chip ${autoRotate ? 'active' : ''}`} onClick={() => setAutoRotate((v) => !v)}>
                자동 회전 {autoRotate ? '켜짐' : '꺼짐'}
              </button>
              <button
                className="mview-chip"
                onClick={() => {
                  setViewsOpen(false);
                  setMethodOpen(true);
                }}
              >
                방법론 · 출처
              </button>
            </div>
          </div>
        </>
      )}

      {methodOpen && <MethodModal onClose={() => setMethodOpen(false)} />}
    </div>
  );
}
