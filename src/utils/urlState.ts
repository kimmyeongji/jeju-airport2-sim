import { detailViewsFor, type AppMode, type Topic } from '../components/TopBar';
import type { ViewPreset } from '../scene/SimulationScene';
import { ALL_OREUM_IDS } from '../sim/engine';
import type { HiddenDrainMode } from '../sim/sumgol';

/**
 * 화면 상태 ↔ URL 쿼리스트링 직렬화/역직렬화 (조작 편의성·URL 공유).
 *
 * ── URL 파라미터 규약 ────────────────────────────────────────────
 *  mode    : 'island' (생략 시 'detail' = 제2공항 상세)
 *  topics  : 쉼표로 구분한 분석 주제 목록. 마지막 항목이 오른쪽 패널의 기본 주제.
 *            예) topics=oreum,birds  (생략 시 birds)
 *  month   : 1–12 (사람이 읽는 월. 내부 monthIdx = month - 1). 생략 시 10 (10월)
 *  hour    : 0–23 정수. 생략 시 7
 *  view    : 상세 모드 시점 프리셋 id (현재 기본 주제의 시점 목록에 있을 때만 유효).
 *            생략 시 주제 기본 시점(oreum→oreums, birds→birds, flood→flood)
 *  cut     : 'none' | 'ols' | 'nodaesusan' | 'custom'
 *            (생략 시 ols = 검토 10곳 모두 절취)
 *  cuts    : cut=custom 일 때 절취할 오름 id 목록 (쉼표 구분). cuts만 단독으로 와도 custom으로 해석.
 *  drain   : 'buried' | 'preserve' (생략 시 buried = 숨골 매몰)
 *  rain    : 강우량(mm). 20–200 사이 10의 배수. 생략 시 100
 *  island  : 제주 전도 모드일 때 장소 포커스 'overview' | 'jeju' | 'airport2' | 'hallasan' | 'east'
 *  site    : 제주 전도 모드일 때 선택한 장소 id (예: seongsan)
 *
 * 기본값과 같은 값은 URL에 쓰지 않는다 → 기본 상태의 주소는 깨끗한 주소(파라미터 없음)로 유지된다.
 * 값이 잘못된 파라미터는 무시하고 기본값으로 되돌린다.
 */
export const URL_PARAM_KEYS = ['mode', 'topics', 'month', 'hour', 'view', 'cut', 'cuts', 'drain', 'rain', 'island', 'site'] as const;

export type CutPresetParam = 'none' | 'ols' | 'nodaesusan' | 'custom';

export interface ShareState {
  mode: AppMode;
  /** 분석 주제 목록 — 마지막 항목이 기본(오른쪽 패널) 주제 */
  topics: Topic[];
  /** 0–11 */
  monthIdx: number;
  /** 0–23 */
  hour: number;
  view: ViewPreset;
  cutIds: string[];
  hiddenDrainMode: HiddenDrainMode;
  rainfallMm: number;
  islandFocus: string;
  selectedSite: string;
}

export interface ParsedUrlState {
  state: ShareState;
  /** URL에 유효한 상태 파라미터가 하나 이상 있었는지(공유 링크로 열었는지) */
  hasStateParams: boolean;
}

export const TOPIC_DEFAULT_VIEW: Record<Topic, ViewPreset> = { oreum: 'oreums', birds: 'birds', flood: 'flood' };
export const DEFAULT_TOPIC: Topic = 'birds';
export const DEFAULT_TOPICS: Topic[] = ['birds'];
export const DEFAULT_MONTH_IDX = 9; // 10월
export const DEFAULT_HOUR = 7;
export const DEFAULT_RAINFALL_MM = 100;
export const DEFAULT_HIDDEN_DRAIN: HiddenDrainMode = 'buried';
export const DEFAULT_ISLAND_FOCUS = 'overview';
export const DEFAULT_SELECTED_SITE = 'airport2';

const TOPIC_IDS: Topic[] = ['oreum', 'birds', 'flood'];
const ISLAND_FOCUS_IDS = ['overview', 'jeju', 'airport2', 'hallasan', 'east'];
const ISLAND_SITE_IDS = ['jeju-airport', 'airport2', 'seongsan', 'udo', 'hado', 'ojo', 'hallasan', 'jeju-city', 'seogwipo'];
const ALL_ID_SET = new Set<string>(ALL_OREUM_IDS);

export function defaultShareState(): ShareState {
  return {
    mode: 'detail',
    topics: [...DEFAULT_TOPICS],
    monthIdx: DEFAULT_MONTH_IDX,
    hour: DEFAULT_HOUR,
    view: TOPIC_DEFAULT_VIEW[DEFAULT_TOPIC],
    cutIds: [...ALL_OREUM_IDS],
    hiddenDrainMode: DEFAULT_HIDDEN_DRAIN,
    rainfallMm: DEFAULT_RAINFALL_MM,
    islandFocus: DEFAULT_ISLAND_FOCUS,
    selectedSite: DEFAULT_SELECTED_SITE,
  };
}

/** App의 presetKey와 같은 규칙으로 절취 목록을 프리셋 이름으로 분류 */
export function cutPresetOf(cutIds: string[]): CutPresetParam {
  if (cutIds.length === 0) return 'none';
  if (cutIds.length === ALL_OREUM_IDS.length) return 'ols';
  if (cutIds.length === ALL_OREUM_IDS.length - 1 && !cutIds.includes('daesusan')) return 'nodaesusan';
  return 'custom';
}

function parseTopicList(raw: string | null): Topic[] | null {
  if (!raw) return null;
  const out: Topic[] = [];
  for (const part of raw.split(',')) {
    const t = part.trim().toLowerCase();
    if ((TOPIC_IDS as string[]).includes(t) && !out.includes(t as Topic)) out.push(t as Topic);
  }
  return out.length ? out : null;
}

/** 쉼표 목록에서 유효한 오름 id만 추린다(중복 제거, 엔진과 같은 순서로 정렬). 없으면 null */
function parseOreumList(raw: string | null): string[] | null {
  if (!raw) return null;
  const picked = new Set<string>();
  for (const part of raw.split(',')) {
    const id = part.trim().toLowerCase();
    if (ALL_ID_SET.has(id)) picked.add(id);
  }
  if (picked.size === 0) return null;
  return ALL_OREUM_IDS.filter((id) => picked.has(id));
}

/** URL 쿼리스트링을 검증해 완전한 상태로 되돌린다. 잘못된 값은 무시하고 기본값을 쓴다. */
export function parseUrlState(search: string): ParsedUrlState {
  const params = new URLSearchParams(search);
  const state = defaultShareState();
  let validCount = 0;

  const raw = (key: string): string | null => {
    const v = params.get(key);
    return v == null ? null : v.trim();
  };

  const modeRaw = raw('mode')?.toLowerCase();
  if (modeRaw === 'island' || modeRaw === 'detail') {
    state.mode = modeRaw;
    validCount++;
  }

  if (params.has('topics')) {
    const topics = parseTopicList(raw('topics'));
    if (topics) {
      state.topics = topics;
      validCount++;
    }
  }

  const monthRaw = raw('month');
  if (monthRaw && /^(?:[1-9]|1[0-2])$/.test(monthRaw)) {
    state.monthIdx = Number(monthRaw) - 1;
    validCount++;
  }

  const hourRaw = raw('hour');
  if (hourRaw && /^(?:\d|1\d|2[0-3])$/.test(hourRaw)) {
    state.hour = Number(hourRaw);
    validCount++;
  }

  const cutRaw = raw('cut')?.toLowerCase();
  if (cutRaw === 'none') {
    state.cutIds = [];
    validCount++;
  } else if (cutRaw === 'ols') {
    state.cutIds = [...ALL_OREUM_IDS];
    validCount++;
  } else if (cutRaw === 'nodaesusan') {
    state.cutIds = ALL_OREUM_IDS.filter((id) => id !== 'daesusan');
    validCount++;
  } else if (cutRaw === 'custom' || (!cutRaw && params.has('cuts'))) {
    const ids = parseOreumList(raw('cuts'));
    if (ids) {
      state.cutIds = ids;
      validCount++;
    }
  }

  const drainRaw = raw('drain')?.toLowerCase();
  if (drainRaw === 'buried' || drainRaw === 'preserve') {
    state.hiddenDrainMode = drainRaw;
    validCount++;
  }

  const rainRaw = raw('rain');
  if (rainRaw && /^(?:[2-9]0|1[0-9]0|200)$/.test(rainRaw)) {
    state.rainfallMm = Number(rainRaw);
    validCount++;
  }

  const islandRaw = raw('island')?.toLowerCase();
  if (islandRaw && ISLAND_FOCUS_IDS.includes(islandRaw)) {
    state.islandFocus = islandRaw;
    validCount++;
  }

  const siteRaw = raw('site')?.toLowerCase();
  if (siteRaw && ISLAND_SITE_IDS.includes(siteRaw)) {
    state.selectedSite = siteRaw;
    validCount++;
  }

  // 시점은 기본 주제가 정해진 뒤에 검증한다(기본 주제의 시점 목록에 있는 id만 허용).
  const primary = state.topics[state.topics.length - 1] ?? DEFAULT_TOPIC;
  state.view = TOPIC_DEFAULT_VIEW[primary];
  const viewRaw = raw('view');
  if (viewRaw && detailViewsFor(primary).some((b) => b.id === viewRaw)) {
    state.view = viewRaw as ViewPreset;
    validCount++;
  }

  return { state, hasStateParams: validCount > 0 };
}

/** 상태를 기본값과 다른 항목만 담은 쿼리 파라미터로 직렬화 */
export function serializeShareState(state: ShareState): URLSearchParams {
  const params = new URLSearchParams();
  const primary = state.topics[state.topics.length - 1] ?? DEFAULT_TOPIC;

  if (state.mode !== 'detail') params.set('mode', state.mode);
  if (!(state.topics.length === 1 && state.topics[0] === DEFAULT_TOPIC)) params.set('topics', state.topics.join(','));
  if (state.monthIdx !== DEFAULT_MONTH_IDX) params.set('month', String(state.monthIdx + 1));
  if (state.hour !== DEFAULT_HOUR) params.set('hour', String(state.hour));
  if (state.view !== TOPIC_DEFAULT_VIEW[primary]) params.set('view', state.view);

  const preset = cutPresetOf(state.cutIds);
  if (preset === 'none') {
    params.set('cut', 'none');
  } else if (preset === 'nodaesusan') {
    params.set('cut', 'nodaesusan');
  } else if (preset === 'custom') {
    const picked = new Set(state.cutIds);
    params.set('cut', 'custom');
    params.set('cuts', ALL_OREUM_IDS.filter((id) => picked.has(id)).join(','));
  }

  if (state.hiddenDrainMode !== DEFAULT_HIDDEN_DRAIN) params.set('drain', state.hiddenDrainMode);
  if (state.rainfallMm !== DEFAULT_RAINFALL_MM) params.set('rain', String(state.rainfallMm));

  // 전도 모드에서만 의미 있는 값 — 상세 모드로 돌아오면 주소에서 빠진다
  if (state.mode === 'island') {
    if (state.islandFocus !== DEFAULT_ISLAND_FOCUS) params.set('island', state.islandFocus);
    if (state.selectedSite !== DEFAULT_SELECTED_SITE) params.set('site', state.selectedSite);
  }

  return params;
}

/**
 * 현재 주소(href)에서 우리 상태 파라미터만 갈아 끼운 전체 공유 주소를 만든다.
 * 모르는 파라미터(utm 등)와 해시는 그대로 둔다. 쉼표는 읽기 쉽게 그대로 둔다.
 */
export function buildShareUrl(href: string, state: ShareState): string {
  const url = new URL(href);
  for (const key of URL_PARAM_KEYS) url.searchParams.delete(key);
  const next = serializeShareState(state);
  next.forEach((value, key) => url.searchParams.set(key, value));
  const parts: string[] = [];
  url.searchParams.forEach((value, key) => {
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(value).replace(/%2C/gi, ',')}`);
  });
  url.search = parts.length ? `?${parts.join('&')}` : '';
  return url.toString();
}
