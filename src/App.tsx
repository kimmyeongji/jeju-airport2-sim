import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExplainDrawer, type ScenarioCompareColumn, type StakesSnapshot } from './components/ExplainDrawer';
import { FloodPanel } from './components/FloodPanel';
import { InfoDrawer } from './components/InfoDrawer';
import { IslandPanel } from './components/IslandPanel';
import { LeftPanel } from './components/LeftPanel';
import { MapControls } from './components/MapControls';
import { MobileBar } from './components/MobileBar';
import { MobileInfoSheet } from './components/MobileInfoSheet';
import { OreumPanel } from './components/OreumPanel';
import { MethodModal } from './components/MethodModal';
import { RightPanel, type ChartDatum } from './components/RightPanel';
import { ShortcutsModal } from './components/ShortcutsModal';
import { Timeline } from './components/Timeline';
import { TOPIC_SHORT, TopBar, detailViewsFor, type AppMode, type CopyLinkState, type Topic } from './components/TopBar';
import { DragHint, MapHint, TopicBar } from './components/TopicBar';
import { TourBubble } from './components/TourBubble';
import { WelcomeCard } from './components/WelcomeCard';
import { TOUR_STEPS, buildInfoCard, fmtHour, scenarioLabel, type InfoContext } from './content/explain';
import { OREUMS, type PresetKey } from './data/site';
import { CROPLAND_STATS } from './data/landuse';
import { IslandScene } from './scene/IslandScene';
import { SimulationScene, type LayerState, type ViewPreset } from './scene/SimulationScene';
import { getBirdFields, type BirdFields } from './sim/birds';
import { ALL_OREUM_IDS, MONTHS, MONTHS_EN, createEngine, rateFor, runRisk } from './sim/engine';
import { formatVolume, getScenario } from './sim/scenario';
import { simulateSumgol, type HiddenDrainMode } from './sim/sumgol';
import { TOPIC_DEFAULT_VIEW, buildShareUrl, parseUrlState, type ShareState } from './utils/urlState';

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
  landuse: false,
};

/** 분석 주제별 기본 시점 프리셋 (URL 상태 직렬화와 같은 정의를 쓴다) */
const TOPIC_VIEW: Record<Topic, ViewPreset> = TOPIC_DEFAULT_VIEW;
const isDesktopLayout = () => typeof window !== 'undefined' && window.innerWidth > 1120;
const NO_DAESUSAN_IDS = ALL_OREUM_IDS.filter((id) => id !== 'daesusan');
function riskLevelLabel(v: number): string {
  return v >= 10 ? '매우 높음' : v >= 6 ? '높음' : v >= 3 ? '주의' : '낮음';
}

/** 제주 전도 장소 id → 카메라 프리셋 & 상단 칩 id */
const ISLAND_FOCUS: Record<string, string> = {
  'jeju-airport': 'jeju',
  airport2: 'airport2',
  seongsan: 'east',
  udo: 'east',
  hado: 'east',
  ojo: 'east',
  hallasan: 'hallasan',
  'jeju-city': 'jeju',
  seogwipo: 'hallasan',
};

export default function App() {
  const engine = useMemo(() => createEngine(), []);
  // URL 공유 상태 — 첫 로드 때 쿼리스트링을 검증해 읽는다(잘못된 값은 무시하고 기본값).
  // 공유 파라미터가 하나라도 유효하면 시작 안내 모달은 건너뛰고 그 화면을 바로 보여 준다.
  // 파라미터가 없는 첫 방문 주소는 예전과 똑같이 동작한다(상세 모드 · 버드스트라이크 · 시작 안내 표시).
  const [initialUrl] = useState(() => parseUrlState(typeof window !== 'undefined' ? window.location.search : ''));
  const initial = initialUrl.state;
  // 첫 화면: 제2공항 상세 시뮬레이션(제주 전도는 상단 모드 전환으로 들어가는 보조 화면)
  const [mode, setMode] = useState<AppMode>(initial.mode);
  const [selectedSite, setSelectedSite] = useState(initial.selectedSite);
  const [islandFocus, setIslandFocus] = useState(initial.islandFocus);

  const [cutIds, setCutIds] = useState<string[]>(initial.cutIds);
  const [monthIdx, setMonthIdx] = useState(initial.monthIdx); // 기본 9 = 10월 (가을 이동 시기)
  const [hour, setHour] = useState(initial.hour);
  const [playing, setPlaying] = useState(false);
  const [exag, setExag] = useState(3.5);
  const [layers, setLayers] = useState<LayerState>(INITIAL_LAYERS);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<ViewPreset>(initial.view);
  const [autoRotate, setAutoRotate] = useState(false);
  const [methodOpen, setMethodOpen] = useState(false);
  // 첫 방문에는 지도를 먼저 보여 주도록 PC·모바일 모두 좌우 패널을 접어 둔다(필요할 때 탭·버튼으로 연다)
  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);
  // 첫 방문 시작 안내 카드 (지도 위 짧은 질문 + 시작 버튼) — 공유 링크로 열면 건너뛴다
  const [welcomeOpen, setWelcomeOpen] = useState(() => !initialUrl.hasStateParams);
  // 키보드 단축키 안내 모달 · '링크 복사' 피드백
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [copyState, setCopyState] = useState<CopyLinkState>('idle');
  const [hiddenDrainMode, setHiddenDrainMode] = useState<HiddenDrainMode>(initial.hiddenDrainMode);
  const [rainfallMm, setRainfallMm] = useState(initial.rainfallMm);
  // 상세 모드의 분석 주제 — 오름 절취·버드스트라이크·숨골·침수를 각각 켜고 끌 수 있고, 여러 주제를 동시에 켤 수 있다.
  // 배열의 마지막 항목이 오른쪽 분석 패널에 표시되는 '기본 주제'다.
  const [topics, setTopics] = useState<Topic[]>(initial.topics);
  const topic: Topic = topics[topics.length - 1];
  const [floodAnimKey, setFloodAnimKey] = useState(0);
  // 모바일: 시점 선택 바텀 시트 · 앱 정보/안내 바텀 시트
  const [viewsOpen, setViewsOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  // 2·3단계 해설: 상세 카드 id, 심층 해설 드로어, 핵심 포인트 투어, 지도 안내 배지, 범례 강조
  const [infoId, setInfoId] = useState<string | null>(null);
  const [explainOpen, setExplainOpen] = useState(false);
  const [tourStep, setTourStep] = useState<number | null>(null);
  const [hintVisible, setHintVisible] = useState(true);
  /** 드래그 조작 안내: 투어 중에도 보이고, 사용자가 지도를 한 번 조작하면 숨긴다 */
  const [dragHintVisible, setDragHintVisible] = useState(true);
  const [emphasize, setEmphasize] = useState<string | null>(null);
  const [emphPinned, setEmphPinned] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const islandRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<SimulationScene | null>(null);
  const islandSceneRef = useRef<IslandScene | null>(null);
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const shortcutsOpenRef = useRef(shortcutsOpen);
  shortcutsOpenRef.current = shortcutsOpen;
  const selectedSiteRef = useRef(selectedSite);
  selectedSiteRef.current = selectedSite;
  const islandFocusRef = useRef(islandFocus);
  islandFocusRef.current = islandFocus;
  const topicRef = useRef(topic);
  topicRef.current = topic;
  const topicsRef = useRef(topics);
  topicsRef.current = topics;
  // 상세 씬이 새로 만들어질 때 적용할 시점(투어·진입·URL 복원 시 요청한 시점이 주제 기본 시점보다 우선)
  const pendingViewRef = useRef<ViewPreset | null>(initial.view);
  const copyTimerRef = useRef<number | null>(null);

  // URL에 반영할 현재 화면 상태(공유 링크로 재현할 수 있는 값들)
  const shareState = useMemo<ShareState>(
    () => ({ mode, topics, monthIdx, hour, view, cutIds, hiddenDrainMode, rainfallMm, islandFocus, selectedSite }),
    [mode, topics, monthIdx, hour, view, cutIds, hiddenDrainMode, rainfallMm, islandFocus, selectedSite],
  );
  const shareStateRef = useRef(shareState);
  shareStateRef.current = shareState;

  // ── 파생 상태 (실시간 재계산) ────────────────────────────────
  const scenario = useMemo(() => getScenario(engine.world, cutIds), [engine, cutIds]);
  const fields = useMemo<BirdFields>(() => getBirdFields(cutIds), [cutIds]);
  const risk = useMemo(() => runRisk(engine, fields, scenario, monthIdx, hour), [engine, fields, scenario, monthIdx, hour]);
  const sumgolResult = useMemo(
    () => simulateSumgol(engine.world, scenario, hiddenDrainMode, rainfallMm),
    [engine, scenario, hiddenDrainMode, rainfallMm],
  );
  const presetKey: PresetKey | 'custom' = cutIds.length === 0 ? 'none' : cutIds.length === ALL_OREUM_IDS.length ? 'ols' : 'custom';
  const isNoDaesusan = presetKey === 'custom' && cutIds.length === ALL_OREUM_IDS.length - 1 && !cutIds.includes('daesusan');
  // 켜진 주제에 해당하는 레이어만 씬에 넘긴다(복수 주제는 각 레이어를 동시에 표시).
  const effectiveLayers = useMemo<LayerState>(() => {
    const hasOreum = topics.includes('oreum');
    const hasBirds = topics.includes('birds');
    const hasFlood = topics.includes('flood');
    return {
      ...layers,
      cutColors: hasOreum && layers.cutColors,
      ghost: hasOreum && layers.ghost,
      ols: hasOreum && layers.ols,
      landuse: hasOreum && layers.landuse,
      paths: hasBirds && layers.paths,
      sumgol: hasFlood && layers.sumgol,
      heatmap: hasBirds && layers.heatmap,
      birds: hasBirds && layers.birds,
      hotspots: hasBirds && layers.hotspots,
    };
  }, [layers, topics]);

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
  const stakesSnapshot = useMemo<StakesSnapshot>(() => {
    const peakIdx = monthRates.indexOf(Math.max(...monthRates));
    const lowIdx = monthRates.indexOf(Math.min(...monthRates));
    return {
      cutOreums: scenario.stats.filter((s) => s.status === 'cut').length,
      totalCut: formatVolume(scenario.totalCutM3),
      oreumCut: formatVolume(scenario.oreumCutM3),
      farmlandKm2: CROPLAND_STATS.croplandInFootprintKm2.toFixed(2),
      birdRate: risk.expectedPer10k.toFixed(1),
      birdPeak: monthRates[peakIdx].toFixed(1),
      birdPeakMonth: `${peakIdx + 1}월`,
      birdLow: monthRates[lowIdx].toFixed(1),
      birdLowMonth: `${lowIdx + 1}월`,
      monthLabel: MONTHS[monthIdx],
      timeLabel: fmtHour(hour),
      floodArea: sumgolResult.floodedAreaKm2.toFixed(2),
      floodDepth: sumgolResult.maxDepthM.toFixed(1),
      rainfallMm,
      hiddenBuried: hiddenDrainMode === 'buried',
    };
  }, [scenario, risk, monthRates, monthIdx, hour, sumgolResult, rainfallMm, hiddenDrainMode]);

  // 상세 카드(2단계) — id와 현재 상태로 실시간 생성
  const infoCtx = useMemo<InfoContext>(
    () => ({
      scenario,
      presetKey,
      isNoDaesusan,
      risk,
      monthIdx,
      hour,
      sumgol: sumgolResult,
      hiddenDrainMode,
      rainfallMm,
      presets: { none: engine.presets.none.scenario, ols: engine.presets.ols.scenario },
      monthVals: monthRates,
    }),
    [scenario, presetKey, isNoDaesusan, risk, monthIdx, hour, sumgolResult, hiddenDrainMode, rainfallMm, engine, monthRates],
  );
  const infoCard = useMemo(() => buildInfoCard(infoId, infoCtx), [infoId, infoCtx]);

  // 시나리오 비교 표(3단계 해설 드로어) — 모든 칸을 같은 조건(현재 시각·강우·가정)에서 실시간 계산
  const compareColumns = useMemo<ScenarioCompareColumn[]>(() => {
    const fieldsNoD = getBirdFields(NO_DAESUSAN_IDS);
    const scenNoD = getScenario(engine.world, NO_DAESUSAN_IDS);
    const cutOf = (sc: typeof scenario) => sc.stats.filter((s) => s.status === 'cut').length;
    const cols = [
      { key: 'none', name: '최소 절취', tag: '오름 유지', scen: engine.presets.none.scenario, flds: engine.presets.none.fields },
      { key: 'ols', name: 'KDI 방식', tag: `검토 10곳 중 ${cutOf(engine.presets.ols.scenario)}곳 절취`, scen: engine.presets.ols.scenario, flds: engine.presets.ols.fields },
      { key: 'nodaesusan', name: '대수산봉만 제외', tag: `${cutOf(scenNoD)}곳 절취`, scen: scenNoD, flds: fieldsNoD },
      { key: 'custom', name: '사용자 선택', tag: `${cutOf(scenario)}곳 절취`, scen: scenario, flds: fields },
    ];
    const currentKey = presetKey === 'none' ? 'none' : presetKey === 'ols' ? 'ols' : isNoDaesusan ? 'nodaesusan' : 'custom';
    return cols.map((c) => {
      const cutN = cutOf(c.scen);
      const birdRate = rateFor(engine, c.flds, c.scen, monthIdx, hour);
      const fl = simulateSumgol(engine.world, c.scen, hiddenDrainMode, rainfallMm);
      return {
        key: c.key,
        name: c.name,
        tag: c.key === 'custom' && !isNoDaesusan ? '현재 선택' : c.tag,
        current: c.key === currentKey,
        rows: [
          { label: '절취 오름', value: c.key === 'none' ? '0곳' : `${cutN}곳 (검토 10곳 중)` },
          { label: '총 절취량', value: formatVolume(c.scen.totalCutM3) },
          { label: '성토량(부지)', value: formatVolume(c.scen.totalFillM3) },
          { label: '잔존 OLS 저촉', value: c.scen.obstacleCount ? `${c.scen.obstacleCount}곳 (최대 +${Math.round(c.scen.maxRemainingObstacleM)}m)` : '0곳' },
          { label: `버드스트라이크 (${MONTHS[monthIdx]} ${String(Math.floor(hour)).padStart(2, '0')}시)`, value: `${birdRate.toFixed(1)}건 / 만기 1만` },
          { label: `숨골 침수 (${rainfallMm}mm · ${hiddenDrainMode === 'buried' ? '매몰' : '유지'})`, value: fl.floodedAreaKm2 > 0.005 ? `${fl.floodedAreaKm2.toFixed(2)}㎢ · 최대 ${fl.maxDepthM.toFixed(1)}m` : '침수 없음' },
        ],
      };
    });
  }, [engine, scenario, fields, cutIds, presetKey, isNoDaesusan, monthIdx, hour, hiddenDrainMode, rainfallMm]);

  if (import.meta.env.DEV) {
    (window as unknown as { __sim?: unknown }).__sim = { engine, scenario, risk, fields, chart, presetKey, sumgolResult, mode, topic, topics, infoCard, compareColumns, get scene() { return sceneRef.current; } };
  }

  // ── 상세 씬: 상세 모드일 때만 생성 ────────────────────────────
  useEffect(() => {
    if (mode !== 'detail') return;
    const el = containerRef.current;
    if (!el) return;
    const scene = new SimulationScene(el, engine.world, {
      onSelectOreum: (id) => {
        setSelectedId(id);
      },
      onHoverOreum: () => {},
      onSelectInfo: (iid) => setInfoId(iid),
      // 지도를 처음 드래그·줌하면 안내 배지를 자동으로 숨긴다
      onUserInteract: () => {
        setHintVisible((v) => (v ? false : v));
        setDragHintVisible((v) => (v ? false : v));
      },
    });
    sceneRef.current = scene;
    const initialView = pendingViewRef.current ?? TOPIC_VIEW[topicRef.current];
    pendingViewRef.current = null;
    scene.setView(initialView);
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
      onUserInteract: () => {
        setHintVisible((v) => (v ? false : v));
        setDragHintVisible((v) => (v ? false : v));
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
      emphasize,
      showOreum: topics.includes('oreum'),
      showWelcome: mode === 'detail' && welcomeOpen,
    });
  }, [mode, scenario, fields, risk, monthIdx, hour, exag, effectiveLayers, selectedId, sumgolResult, floodAnimKey, emphasize, topics, welcomeOpen]);

  useEffect(() => {
    sceneRef.current?.setAutoRotate(autoRotate);
  }, [autoRotate]);

  // ── 상태 → URL 동기화 (history.replaceState) ──────────────────
  // 히스토리를 쌓지 않고 현재 항목의 주소만 바꾼다. 기본값과 같은 값은 주소에 남기지 않는다.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const next = buildShareUrl(window.location.href, shareState);
    if (next !== window.location.href) window.history.replaceState(window.history.state, '', next);
  }, [shareState]);

  // ── popstate(뒤로/앞으로, 주소 직접 수정)로 주소가 바뀌면 그 상태를 화면에 반영 ──
  useEffect(() => {
    const onPop = () => {
      const s = parseUrlState(window.location.search).state;
      setWelcomeOpen(false);
      setTourStep(null);
      setInfoOpen(false);
      setMode(s.mode);
      setTopics(s.topics);
      setMonthIdx(s.monthIdx);
      setHour(s.hour);
      setCutIds(s.cutIds);
      setHiddenDrainMode(s.hiddenDrainMode);
      setRainfallMm(s.rainfallMm);
      setView(s.view);
      pendingViewRef.current = s.view;
      sceneRef.current?.resetView(s.view);
      setIslandFocus(s.islandFocus);
      islandSceneRef.current?.focus(s.islandFocus);
      setSelectedSite(s.selectedSite);
      islandSceneRef.current?.setSelected(s.selectedSite);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // 언마운트 시 '복사됨' 피드백 타이머 정리
  useEffect(
    () => () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    },
    [],
  );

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
  /** 모바일·태블릿에서만 시트/드로어를 닫는다(데스크톱은 패널 열림 상태를 유지) */
  const closeSheetsForSmall = useCallback(() => {
    if (!isDesktopLayout()) {
      setLeftOpen(false);
      setRightOpen(false);
    }
  }, []);

  const handleView = useCallback((v: ViewPreset) => {
    setView(v);
    setViewsOpen(false);
    setTourStep(null);
    sceneRef.current?.setView(v);
  }, []);

  // 패널 토글(데스크톱: 접기/펼치기, 모바일: 바텀 시트 한 번에 하나)
  const handleToggleLeft = useCallback(() => {
    setViewsOpen(false);
    setInfoOpen(false);
    setLeftOpen((v) => !v);
    setRightOpen(false);
  }, []);

  const handleToggleRight = useCallback(() => {
    setViewsOpen(false);
    setInfoOpen(false);
    setRightOpen((v) => !v);
    setLeftOpen(false);
  }, []);

  const handleToggleViews = useCallback(() => {
    setInfoOpen(false);
    setViewsOpen((v) => !v);
    setLeftOpen(false);
    setRightOpen(false);
  }, []);

  /** 모바일 '정보' 시트 토글 — 다른 바텀 시트/패널은 한 번에 하나만 열리도록 닫는다 */
  const handleToggleInfo = useCallback(() => {
    setViewsOpen(false);
    setLeftOpen(false);
    setRightOpen(false);
    setInfoOpen((v) => !v);
  }, []);

  const handleMode = useCallback((m: AppMode) => {
    setWelcomeOpen(false);
    setMode(m);
    closeSheetsForSmall();
    setViewsOpen(false);
    setInfoOpen(false);
    setTourStep(null);
    setInfoId(null);
    setEmphasize(null);
    setEmphPinned(null);
    pendingViewRef.current = TOPIC_VIEW[topicRef.current];
    if (m === 'detail') setView(TOPIC_VIEW[topicRef.current]);
  }, [closeSheetsForSmall]);

  /** 시점 초기화: 상세 모드는 현재 주제의 기본 시점, 제주 전도는 전체 시점으로 카메라를 되돌린다 */
  const handleResetView = useCallback(() => {
    setViewsOpen(false);
    if (modeRef.current === 'island') {
      setIslandFocus('overview');
      islandFocusRef.current = 'overview';
      islandSceneRef.current?.resetView();
      return;
    }
    const v = TOPIC_VIEW[topicRef.current];
    setTourStep(null);
    setView(v);
    pendingViewRef.current = v;
    sceneRef.current?.resetView(v);
  }, []);

  /** 지도 위 +/− 버튼: 화면 모드에 맞는 씬의 카메라를 시선 방향으로 가깝게/멀게 옮긴다 */
  const handleZoomIn = useCallback(() => {
    if (modeRef.current === 'island') islandSceneRef.current?.zoomIn();
    else sceneRef.current?.zoomIn();
  }, []);

  const handleZoomOut = useCallback(() => {
    if (modeRef.current === 'island') islandSceneRef.current?.zoomOut();
    else sceneRef.current?.zoomOut();
  }, []);

  const handleOpenShortcuts = useCallback(() => setShortcutsOpen(true), []);
  const handleCloseShortcuts = useCallback(() => setShortcutsOpen(false), []);

  /** 클립보드 복사: navigator.clipboard 우선, 실패하면(권한·비보안 컨텍스트) execCommand('copy')로 대체 */
  const writeClipboard = useCallback(async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // 아래 대체 경로로 이어서 시도
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.left = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }, []);

  const showCopyFeedback = useCallback((next: CopyLinkState) => {
    setCopyState(next);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      setCopyState('idle');
      copyTimerRef.current = null;
    }, 2000);
  }, []);

  /** '링크 복사' — 주소 동기화(effect)를 기다리지 않고 현재 상태로 공유 주소를 바로 만든다 */
  const handleCopyLink = useCallback(() => {
    const url = buildShareUrl(window.location.href, shareStateRef.current);
    void writeClipboard(url).then((ok) => showCopyFeedback(ok ? 'copied' : 'failed'));
  }, [showCopyFeedback, writeClipboard]);

  /** 분석 주제 켜기/끄기 — 여러 주제를 동시에 켤 수 있고, 마지막에 켠 주제가 기본 패널이 된다 */
  const handleTopic = useCallback((t: Topic) => {
    const cur = topicsRef.current;
    const isOn = cur.includes(t);
    if (isOn && cur.length === 1) return; // 최소 한 주제는 켜 둔다
    const next = isOn ? cur.filter((x) => x !== t) : [...cur, t];
    setTopics(next);
    topicsRef.current = next;
    const primary = next[next.length - 1];
    setView(TOPIC_VIEW[primary]);
    setViewsOpen(false);
    setTourStep(null);
    setInfoId(null);
    setEmphasize(null);
    setEmphPinned(null);
    setHintVisible(true);
    pendingViewRef.current = TOPIC_VIEW[primary];
    sceneRef.current?.setView(TOPIC_VIEW[primary]);
    if (!isOn && t === 'flood') setFloodAnimKey((k) => k + 1);
    setLayers((prev) => {
      const nl = { ...prev };
      if (next.includes('birds')) {
        nl.heatmap = true;
        nl.birds = true;
        nl.hotspots = true;
      }
      if (next.includes('flood')) nl.sumgol = true;
      if (next.includes('oreum')) {
        nl.cutColors = true;
        nl.ghost = true;
        nl.ols = true;
        nl.labels = true;
      }
      return nl;
    });
  }, []);

  /** 패널 탭 전환: 활성 주제는 그대로 두고 오른쪽 패널에 보여 줄 주제만 바꾼다(카메라는 유지) */
  const handleSwitchTopic = useCallback((t: Topic) => {
    const cur = topicsRef.current;
    if (!cur.includes(t) || cur[cur.length - 1] === t) return;
    const next = [...cur.filter((x) => x !== t), t];
    setTopics(next);
    topicsRef.current = next;
  }, []);

  const handleReplayFlood = useCallback(() => {
    setFloodAnimKey((k) => k + 1);
  }, []);

  // ── 2단계 상세 카드 / 3단계 해설 / 투어 / 범례 강조 ────────────
  const handleSelectInfo = useCallback((iid: string) => setInfoId(iid), []);
  const handleInfoAction = useCallback((action: { kind: 'focusOreum' | 'view'; target: string }) => {
    if (action.kind === 'focusOreum') {
      sceneRef.current?.focusOreum(action.target);
    } else {
      handleView(action.target as ViewPreset);
    }
  }, [handleView]);
  const handleOpenExplain = useCallback(() => {
    setInfoId(null);
    setExplainOpen(true);
  }, []);
  const handleOpenMethodDoc = useCallback(() => {
    setExplainOpen(false);
    setMethodOpen(true);
  }, []);

  const handleLegendHover = useCallback((key: string | null) => {
    setEmphasize((prev) => {
      // 고정(pin)된 기호가 있으면 호버로는 바꾸지 않는다
      if (emphPinned) return emphPinned;
      return key;
    });
  }, [emphPinned]);
  const handleLegendClick = useCallback((key: string) => {
    setEmphPinned((prev) => {
      const next = prev === key ? null : key;
      setEmphasize(next);
      return next;
    });
  }, []);

  const applyTourStep = useCallback((i: number) => {
    const step = TOUR_STEPS[i];
    if (!step) return;
    setWelcomeOpen(false);
    setTourStep(i);
    setExplainOpen(false);
    setInfoId(null);
    setViewsOpen(false);
    setInfoOpen(false);
    setEmphasize(null);
    setEmphPinned(null);
    setHintVisible(false);
    const desktop = isDesktopLayout();
    setLeftOpen(desktop && step.panel === 'left');
    setRightOpen(desktop && step.panel === 'right');
    if (step.mode === 'island') {
      setMode('island');
      const f = step.islandFocus ?? 'overview';
      setIslandFocus(f);
      islandFocusRef.current = f;
      islandSceneRef.current?.focus(f);
    } else {
      const tps = step.topics && step.topics.length ? (step.topics as Topic[]) : ([ 'birds' ] as Topic[]);
      const tp = tps[tps.length - 1];
      const v = (step.view ?? TOPIC_VIEW[tp]) as ViewPreset;
      setMode('detail');
      setTopics(tps);
      topicsRef.current = tps;
      topicRef.current = tp;
      setView(v);
      pendingViewRef.current = v;
      setLayers((prev) => {
        const nl = { ...prev };
        if (tps.includes('birds')) {
          nl.heatmap = true;
          nl.birds = true;
          nl.hotspots = true;
        }
        if (tps.includes('flood')) nl.sumgol = true;
        if (tps.includes('oreum')) {
          nl.cutColors = true;
          nl.ghost = true;
          nl.ols = true;
          nl.labels = true;
        }
        return nl;
      });
      if (tp === 'flood') setFloodAnimKey((k) => k + 1);
      sceneRef.current?.setView(v);
    }
  }, []);
  const startTour = useCallback(() => applyTourStep(0), [applyTourStep]);
  /** 시작 안내에서 '지도에서 둘러보기' → 투어 시작, '바로 지도 보기' → 안내만 닫고 자유 탐색 */
  const handleWelcomeTour = useCallback(() => {
    setWelcomeOpen(false);
    startTour();
  }, [startTour]);
  const handleWelcomeDismiss = useCallback(() => {
    setWelcomeOpen(false);
    setHintVisible(true);
    setDragHintVisible(true);
  }, []);
  /** 투어를 끝내거나 건너뛰면 현재 지도·주제를 유지한 채 계속 탐색할 수 있게 한다 */
  const finishTour = useCallback(() => {
    setTourStep(null);
    setInfoId(null);
    if (isDesktopLayout()) {
      setLeftOpen(true);
      setRightOpen(true);
    }
  }, []);

  // ── 키보드 단축키: 1 제주 전도 / 2 제2공항 상세 / O 오름 절취 / B 버드스트라이크 / F 숨골·침수 / R 시점 초기화 / ? 단축키 안내 / Esc 닫기 ──
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // 단축키 안내 모달이 열려 있으면 Esc로 닫기만 하고, 뒤쪽 화면·다른 모달은 건드리지 않는다
      // (이 리스너는 App 마운트 때 한 번 등록되어 모달·방법론 모달의 리스너보다 먼저 실행된다)
      if (shortcutsOpenRef.current) {
        e.stopImmediatePropagation();
        if (e.key === 'Escape') {
          e.preventDefault();
          setShortcutsOpen(false);
        }
        return;
      }
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === '1') handleMode('island');
      else if (e.key === '2') handleMode('detail');
      else if (e.key === 'o' || e.key === 'O') handleTopic('oreum');
      else if (e.key === 'b' || e.key === 'B') handleTopic('birds');
      else if (e.key === 'f' || e.key === 'F') handleTopic('flood');
      else if (e.key === 'r' || e.key === 'R' || e.code === 'KeyR') handleResetView();
      else if (e.key === '?' || (e.code === 'Slash' && e.shiftKey)) {
        e.preventDefault();
        setShortcutsOpen(true);
      } else if (e.key === 'Escape') {
        setMethodOpen(false);
        setExplainOpen(false);
        setInfoId(null);
        setTourStep(null);
        setViewsOpen(false);
        setInfoOpen(false);
        closeSheetsForSmall();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleMode, handleTopic, closeSheetsForSmall, handleResetView]);

  const handleEnterDetail = useCallback(() => {
    setWelcomeOpen(false);
    setMode('detail');
    closeSheetsForSmall();
    setViewsOpen(false);
    setInfoOpen(false);
    setTourStep(null);
    pendingViewRef.current = TOPIC_VIEW[topicRef.current];
    setView(TOPIC_VIEW[topicRef.current]);
  }, [closeSheetsForSmall]);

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
    lines.push(['분석_주제', topics.map((t) => TOPIC_SHORT[t]).join(' + ')]);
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
  }, [topics, presetKey, cutIds.length, monthIdx, hour, scenario, risk, hiddenDrainMode, rainfallMm, sumgolResult]);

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
    <div
      className={`app ${leftOpen ? '' : 'left-collapsed'} ${rightOpen ? '' : 'right-collapsed'} ${topics.includes('birds') || topics.includes('flood') ? '' : 'no-timeline'} ${tourStep !== null ? 'tour-active' : ''}`}
    >
      {mode === 'island' ? <div className="canvas-wrap" ref={islandRef} /> : <div className="canvas-wrap" ref={containerRef} />}

      <TopBar
        mode={mode}
        onMode={handleMode}
        topic={topic}
        topics={topics}
        view={view}
        onView={handleView}
        autoRotate={autoRotate}
        onAutoRotate={() => setAutoRotate((v) => !v)}
        onOpenMethod={handleOpenExplain}
        leftOpen={leftOpen}
        rightOpen={rightOpen}
        onToggleLeft={handleToggleLeft}
        onToggleRight={handleToggleRight}
        islandFocus={islandFocus}
        onIslandFocus={handleIslandFocus}
        onResetView={handleResetView}
        onCopyLink={handleCopyLink}
        copyState={copyState}
        onOpenShortcuts={handleOpenShortcuts}
        shortcutsOpen={shortcutsOpen}
        onOpenInfo={handleToggleInfo}
        infoOpen={infoOpen}
      />

      {mode === 'detail' && (
        <>
          <TopicBar topics={topics} onTopic={handleTopic} />
          {welcomeOpen && mode === 'detail' && !tourStep && (
            <WelcomeCard onStartTour={handleWelcomeTour} onDismiss={handleWelcomeDismiss} />
          )}
          {hintVisible && !welcomeOpen && <MapHint topics={topics} topic={topic} monthIdx={monthIdx} />}
        </>
      )}
      {/* 지도를 한 번 조작해 안내가 사라진 뒤에도 다시 볼 수 있는 작은 버튼들 */}
      {!dragHintVisible && !(mode === 'detail' && welcomeOpen) && (
        <div className={`hint-tools hint-tools-${mode}`}>
          {mode === 'detail' && !hintVisible && (
            <button
              className="hint-help hint-legend"
              onClick={() => {
                setHintVisible(true);
                setDragHintVisible(true);
              }}
              aria-label="지도 기호 안내 다시 보기"
              title="지도 기호 안내 다시 보기"
            >
              지도 읽는 법
            </button>
          )}
          <button
            className="hint-help hint-controls"
            onClick={() => setDragHintVisible(true)}
            aria-label="지도 조작 안내 다시 보기"
            title="마우스·손가락으로 지도를 움직이는 방법 다시 보기"
          >
            조작 안내
          </button>
        </div>
      )}
      {dragHintVisible && (mode === 'island' || !welcomeOpen) && <DragHint mode={mode} />}

      {/* 데스크톱 전용: 접힌 패널을 다시 여는 가장자리 탭(오른쪽 탭은 핵심 KPI 배지 겸용) */}
      {!leftOpen && (
        <button className="panel-tab tab-left" onClick={() => setLeftOpen(true)} title="왼쪽 패널 펼치기">
          ▸ {mode === 'island' ? '장소 안내' : topics.length > 1 ? '설정 · 복합' : topic === 'flood' ? '설정 · 숨골' : topic === 'oreum' ? '설정 · 오름' : '설정 · 시나리오'}
        </button>
      )}
      {mode === 'detail' && !rightOpen && (
        <button className="panel-tab tab-right" onClick={() => setRightOpen(true)} title="오른쪽 분석 패널 펼치기">
          {topics.length > 1 ? '복합 분석' : topic === 'birds' ? '위험 분석' : topic === 'oreum' ? '오름 분석' : '침수 분석'} · 추정 보기 ◂
        </button>
      )}

      {mode === 'island' ? (
        <div className={leftOpen ? 'drawer-open-left' : ''}>
          <IslandPanel
            selectedId={selectedSite}
            onSelect={handleIslandSelect}
            onOpenMethod={handleOpenExplain}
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
              isNoDaesusan={isNoDaesusan}
              onPresetNoDaesusan={handleNoDaesusan}
              onExportCsv={handleExportCsv}
              onOpenMethod={handleOpenExplain}
              hiddenDrainMode={hiddenDrainMode}
              onHiddenDrainMode={setHiddenDrainMode}
              rainfallMm={rainfallMm}
              onRainfall={setRainfallMm}
              sumgolResult={sumgolResult}
              topic={topic}
              topics={topics}
              onSelectInfo={handleSelectInfo}
              onClose={() => setLeftOpen(false)}
            />
          </div>

          <div className={rightOpen ? 'drawer-open-right' : ''}>
            {topic === 'birds' ? (
              <RightPanel
                risk={risk}
                scenario={scenario}
                presetKey={presetKey}
                isNoDaesusan={isNoDaesusan}
                monthIdx={monthIdx}
                hour={hour}
                cutIds={cutIds}
                onToggleCut={handleToggleCut}
                onPreset={handlePreset}
                selectedId={selectedId}
                onSelect={handleSelect}
                chart={chart}
                onMonth={handleMonth}
                onSelectInfo={handleSelectInfo}
                emphasize={emphasize}
                onLegendHover={handleLegendHover}
                onLegendClick={handleLegendClick}
                onClose={() => setRightOpen(false)}
                topics={topics}
                activeTopic={topic}
                onSwitchTopic={handleSwitchTopic}
                showOreumSection={topics.includes('oreum')}
              />
            ) : topic === 'flood' ? (
              <FloodPanel
                mode={hiddenDrainMode}
                rainfallMm={rainfallMm}
                result={sumgolResult}
                presetKey={presetKey}
                isNoDaesusan={isNoDaesusan}
                monthIdx={monthIdx}
                hour={hour}
                onReplay={handleReplayFlood}
                onOpenMethod={handleOpenExplain}
                onSelectInfo={handleSelectInfo}
                emphasize={emphasize}
                onLegendHover={handleLegendHover}
                onLegendClick={handleLegendClick}
                onClose={() => setRightOpen(false)}
                topics={topics}
                activeTopic={topic}
                onSwitchTopic={handleSwitchTopic}
              />
            ) : (
              <OreumPanel
                scenario={scenario}
                presetKey={presetKey}
                isNoDaesusan={isNoDaesusan}
                selectedId={selectedId}
                onSelect={handleSelect}
                onToggleCut={handleToggleCut}
                onSelectInfo={handleSelectInfo}
                topics={topics}
                activeTopic={topic}
                onSwitchTopic={handleSwitchTopic}
                onClose={() => setRightOpen(false)}
              />
            )}
          </div>

          {(topics.includes('birds') || topics.includes('flood')) && (
            <Timeline
              monthIdx={monthIdx}
              hour={hour}
              playing={playing}
              onMonth={handleMonth}
              onHour={setHour}
              onPlay={() => setPlaying((p) => !p)}
              monthRates={monthRates}
            />
          )}
        </>
      )}

      <MobileBar
        mode={mode}
        topic={topic}
        topics={topics}
        leftOpen={leftOpen}
        rightOpen={rightOpen}
        viewsOpen={viewsOpen}
        infoOpen={infoOpen}
        onToggleLeft={handleToggleLeft}
        onToggleRight={handleToggleRight}
        onToggleViews={handleToggleViews}
        onToggleInfo={handleToggleInfo}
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
                  handleOpenExplain();
                }}
              >
                해설 · 근거 · 투어
              </button>
              <button className="mview-chip" onClick={handleResetView}>
                ↺ 시점 초기화
              </button>
              <button className={`mview-chip ${copyState === 'copied' ? 'active' : ''}`} onClick={handleCopyLink}>
                {copyState === 'copied' ? '✓ 복사됨' : copyState === 'failed' ? '복사 실패' : '🔗 링크 복사'}
              </button>
              <button
                className="mview-chip"
                onClick={() => {
                  setViewsOpen(false);
                  setShortcutsOpen(true);
                }}
              >
                ? 단축키 안내
              </button>
            </div>
          </div>
        </>
      )}

      {infoOpen && (
        <MobileInfoSheet
          mode={mode}
          topic={topic}
          topics={topics}
          monthIdx={monthIdx}
          hour={hour}
          autoRotate={autoRotate}
          copyState={copyState}
          emphasize={emphasize}
          islandFocus={islandFocus}
          onIslandFocus={(id) => {
            setInfoOpen(false);
            handleIslandFocus(id);
          }}
          onToggleAutoRotate={() => setAutoRotate((v) => !v)}
          onResetView={() => {
            setInfoOpen(false);
            handleResetView();
          }}
          onCopyLink={handleCopyLink}
          onOpenExplain={() => {
            setInfoOpen(false);
            handleOpenExplain();
          }}
          onOpenMethod={() => {
            setInfoOpen(false);
            handleOpenMethodDoc();
          }}
          onOpenShortcuts={() => {
            setInfoOpen(false);
            setShortcutsOpen(true);
          }}
          onClose={() => setInfoOpen(false)}
          onLegendHover={handleLegendHover}
          onLegendClick={handleLegendClick}
        />
      )}

      {tourStep !== null && tourStep < TOUR_STEPS.length && (
        <TourBubble
          step={tourStep}
          context={
            tourStep === 1
              ? `${MONTHS[monthIdx]} ${fmtHour(hour)} 기준 · 예상 ${risk.expectedPer10k.toFixed(1)}건 / 이착륙 1만 회당 (추정) · 1월 ${monthRates[0].toFixed(1)}건 / 7월 ${monthRates[6].toFixed(1)}건`
              : tourStep === 2
                ? `${scenarioLabel(presetKey, isNoDaesusan)} · 오름 ${scenario.stats.filter((s) => s.status === 'cut').length}곳 깎음 · 총 ${formatVolume(scenario.totalCutM3)} · 농지 ${CROPLAND_STATS.croplandInFootprintKm2.toFixed(2)}㎢ 사라짐(가정)`
                : tourStep === 3
                  ? `강우 ${rainfallMm}mm · ${hiddenDrainMode === 'buried' ? '공항 건설(숨골 매몰) 가정' : '숨골·온평천 유지 가정'} · 침수 ${sumgolResult.floodedAreaKm2.toFixed(2)}㎢ · 최대 ${sumgolResult.maxDepthM.toFixed(1)}m (추정)`
                  : undefined
          }
          onPrev={() => applyTourStep(Math.max(0, tourStep - 1))}
          onNext={() => applyTourStep(tourStep + 1)}
          onClose={finishTour}
        />
      )}

      <InfoDrawer info={infoCard} onClose={() => setInfoId(null)} onAction={handleInfoAction} />

      <ExplainDrawer
        open={explainOpen}
        topic={topic}
        columns={compareColumns}
        snapshot={stakesSnapshot}
        onClose={() => setExplainOpen(false)}
        onStartTour={startTour}
        onOpenMethod={handleOpenMethodDoc}
      />

      {methodOpen && <MethodModal onClose={() => setMethodOpen(false)} />}

      {/* 지도 조작 버튼: 확대(+), 축소(−), 처음 시점으로(↺) — 상세·전도 화면 모두에서 동작 */}
      <MapControls
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onReset={handleResetView}
        resetLabel={mode === 'island' ? '제주 전도 전체 보기로 되돌리기' : '이 주제의 처음 시점으로 되돌리기'}
        resetTitle={mode === 'island' ? '지금 보는 방향을 제주 전도 전체 모습으로 되돌립니다' : '지금 보는 방향을 이 주제의 처음 시점으로 되돌립니다'}
      />

      {/* 모바일 전용 빠른 버튼 — 상단 view-nav가 숨겨지는 ≤640px에서만 보인다(styles-controls.css) */}
      <div className="quick-dock" role="group" aria-label="빠른 조작">
        <button
          type="button"
          className={`qd-btn ${copyState === 'copied' ? 'copied' : ''} ${copyState === 'failed' ? 'failed' : ''}`}
          onClick={handleCopyLink}
          aria-label={copyState === 'copied' ? '링크를 복사했어요' : copyState === 'failed' ? '링크 복사 실패' : '링크 복사'}
          title={copyState === 'failed' ? '복사를 하지 못했어요. 한 번 더 눌러 주세요.' : '지금 화면과 설정을 그대로 담은 링크를 복사합니다'}
        >
          {copyState === 'copied' ? '✓' : '🔗'}
        </button>
        <button
          type="button"
          className="qd-btn"
          onClick={handleOpenShortcuts}
          aria-label="키보드 단축키 안내 보기"
          aria-haspopup="dialog"
          title="키보드 단축키 안내 보기 (?)"
        >
          ?
        </button>
      </div>
      {copyState !== 'idle' && (
        <div className="quick-toast" role="status" aria-live="polite">
          {copyState === 'copied' ? '✓ 링크를 복사했어요' : '복사하지 못했어요. 다시 눌러 주세요'}
        </div>
      )}

      {shortcutsOpen && <ShortcutsModal onClose={handleCloseShortcuts} />}
    </div>
  );
}
