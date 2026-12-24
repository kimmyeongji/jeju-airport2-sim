/**
 * 해설·근거 콘텐츠 모음 (v0.7)
 * 문구만 다듬고 싶을 때 이 파일만 수정하면 화면(히어로 한 줄 해설, 상세 카드, 해설 드로어, 용어집)에
 * 모두 반영된다. 수치는 기존 데이터·시뮬레이션 결과에서 실시간으로 가져온다.
 */
import { BIRD_SPECIES, HABITAT_SITES, migrationOf, type BirdId } from '../data/birds';
import { CIVIC_CLAIMS, claimSources } from '../data/civicSources';
import { OBSERVED_CLUSTERS } from '../data/birdSpatial';
import { GBIF_OBS } from '../data/birdObservations';
import { JEJU_ISLAND, LANDMARKS, OREUMS, PLACES, SITE } from '../data/site';
import { FLOOD_ASSUMPTIONS, FLOOD_ZONES, SUMGGOL_FACTS, SUMGGOL_POINTS } from '../data/sumgol';
import type { RiskResult } from '../sim/birds';
import { MONTHS } from '../sim/engine';
import { formatVolume, type OreumStat, type ScenarioResult } from '../sim/scenario';
import type { HiddenDrainMode, SumgolResult } from '../sim/sumgol';

// ─────────────────────────── 시간·계절 해설 ───────────────────────────

export interface TimeContext {
  icon: '☀' | '☾';
  season: string;
  seasonNote: string;
  period: string;
  periodDesc: string;
  /** 예: "4월 봄 이동 시기 · 01:00 심야 — 야간 이동·활동 시간대" */
  title: string;
  /** 예: "봄 이동 시기 · 심야" */
  short: string;
}

// 사계절 구분은 철새 이동 방향(동아시아–대양주 철새이동경로의 일반적 방향: 봄 남→북, 가을 북→남)에 맞춘다.
// 월별 세부 문구·시기는 일반적 경향을 참고한 [가정]이며 실제 조사 자료가 아니다.
const SEASON_RULES: { months: number[]; label: string; note: string }[] = [
  { months: [11, 0, 1], label: '겨울철', note: '월동 조류가 연안·항포구에 머무는 시기(뚜렷한 이동은 적음)' },
  { months: [2, 3, 4], label: '봄 이동 시기', note: '봄 철새가 남쪽 월동지에서 북쪽 번식지로 북상(남→북)하며 일시에 늘어나는 시기' },
  { months: [5, 6], label: '여름철', note: '이동 철새는 적고 텃새·여름새가 번식·체류하는 시기' },
  { months: [7, 8, 9, 10], label: '가을 이동 시기', note: '가을 철새가 북쪽 번식지에서 남쪽 월동지로 남하(북→남)하며 일시에 크게 늘어나는 시기' },
];

export function seasonOf(monthIdx: number): { label: string; note: string } {
  return SEASON_RULES.find((r) => r.months.includes(monthIdx)) ?? SEASON_RULES[3];
}

/** 계절별 대략적 일출·일몰 시각(시). 모델의 일중 활동 곡선과 별개로 툴팁 설명용 근사값 */
function sunriseSunset(monthIdx: number): { rise: number; set: number } {
  if (monthIdx === 11 || monthIdx <= 1) return { rise: 7.3, set: 17.6 };
  if (monthIdx >= 4 && monthIdx <= 7) return { rise: 5.4, set: 19.4 };
  return { rise: 6.1, set: 18.6 };
}

export function fmtHour(h: number): string {
  const hh = Math.floor(h) % 24;
  const mm = Math.round((h - Math.floor(h)) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function describeTime(monthIdx: number, hour: number): TimeContext {
  const season = seasonOf(monthIdx);
  const { rise, set } = sunriseSunset(monthIdx);
  let period: string;
  let periodDesc: string;
  if (hour < rise - 1) {
    period = '심야';
    periodDesc = '야간 이동·야간 활동 시간대';
  } else if (hour < rise + 2) {
    period = '일출 무렵';
    periodDesc = '아침 이동·먹이활동 피크 시간대';
  } else if (hour < 11) {
    period = '오전';
    periodDesc = '오전 활동 시간대';
  } else if (hour < set - 2) {
    period = '낮';
    periodDesc = '한낮 — 조류 활동이 가장 적은 시간대';
  } else if (hour < set + 1) {
    period = '해질녘';
    periodDesc = '저녁 이동·먹이활동 피크 시간대';
  } else {
    period = '밤';
    periodDesc = '야간 이동·야간 활동 시간대';
  }
  const icon: '☀' | '☾' = hour >= rise && hour < set ? '☀' : '☾';
  return {
    icon,
    season: season.label,
    seasonNote: season.note,
    period,
    periodDesc,
    title: `${MONTHS[monthIdx]} ${season.label} · ${icon} ${fmtHour(hour)} ${period} — ${periodDesc}`,
    short: `${season.label} · ${period}`,
  };
}

// ─────────────────────────── 히어로 한 줄 해설 ───────────────────────────

const SCENARIO_NAME: Record<string, string> = {
  none: '최소 절취',
  ols: 'KDI 방식',
  nodaesusan: '대수산봉만 제외',
  custom: '사용자 선택',
};

export function scenarioLabel(presetKey: string, isNoDaesusan = false): string {
  if (presetKey === 'custom' && isNoDaesusan) return SCENARIO_NAME.nodaesusan;
  return SCENARIO_NAME[presetKey] ?? '사용자 선택';
}

/** 버드스트라이크 탭 히어로: 현재 월·시각·시나리오에 따라 달라지는 한 줄 해설 */
export function heroLineBirds(monthIdx: number, hour: number, risk: RiskResult, scenarioName: string, monthVals: number[]): string {
  const t = describeTime(monthIdx, hour);
  const topSp = risk.bySpecies[0];
  const topOp = risk.byOp[0];
  const peak = monthVals.indexOf(Math.max(...monthVals));
  const low = monthVals.indexOf(Math.min(...monthVals));
  const seasonPart =
    peak === monthIdx
      ? `연중 가장 높은 달(최고 ${monthVals[peak].toFixed(1)}건)`
      : low === monthIdx
        ? `연중 가장 낮은 달(최저 ${monthVals[low].toFixed(1)}건)`
        : `최고 ${monthVals[peak].toFixed(1)}건(${peak + 1}월)보다 낮음`;
  return `${MONTHS[monthIdx]} ${fmtHour(hour)} ${t.short} — ${t.seasonNote}. ${seasonPart}. 위험의 ${Math.round(topSp.share * 100)}%가 ${topSp.name}, 구간별로는 ${topOp.label}에 집중됩니다. (${scenarioName})`;
}

/** 숨골·침수 탭 히어로: 월·강우량·매몰 가정에 따라 달라지는 한 줄 해설 */
export function heroLineFlood(monthIdx: number, hour: number, mode: HiddenDrainMode, rainfallMm: number, sumgol: SumgolResult): string {
  const t = describeTime(monthIdx, hour);
  if (mode === 'buried' && sumgol.floodedAreaKm2 > 0.005) {
    const wet = sumgol.zones.filter((z) => z.levelM != null && z.maxDepthM > 0.02).length;
    return `${MONTHS[monthIdx]}(${t.season}) · 강우 ${rainfallMm}mm · 공항 건설(매몰) 가정 — 부지 안 숨골 ${sumgol.buriedCount}곳과 온평천 ${SUMGGOL_FACTS.streamKm}km가 사라져 저지대 ${wet}개 구역이 잠깁니다.`;
  }
  if (mode === 'buried') {
    return `${MONTHS[monthIdx]}(${t.season}) · 강우 ${rainfallMm}mm — 매몰 가정이지만 계산된 침수 면적이 거의 없습니다.`;
  }
  return `${MONTHS[monthIdx]}(${t.season}) · 강우 ${rainfallMm}mm · 숨골·온평천 유지 가정 — 숨골이 빗물을 지하·바다로 빼내 지표 침수가 없습니다.`;
}

// ─────────────────────────── 상세 카드 (2단계) ───────────────────────────

export type BadgeKind = 'real' | 'plan' | 'schematic' | 'model';
export const BADGE_LABEL: Record<BadgeKind, string> = {
  real: '실측·공개자료',
  plan: '계획안',
  schematic: '모식도·개념 위치',
  model: '시뮬레이션 추정',
};

export interface InfoMetric {
  label: string;
  value: string;
  note?: string;
  tone?: '' | 'rose' | 'amber' | 'blue' | 'green';
}

export interface InfoBadge {
  kind: BadgeKind;
  note: string;
}

export interface InfoCardData {
  id: string;
  category: string;
  title: string;
  subtitle?: string;
  /** 한 줄 요약 — 왜 중요한가 */
  summary: string;
  metrics: InfoMetric[];
  badges: InfoBadge[];
  extra?: string[];
  action?: { label: string; kind: 'focusOreum' | 'view'; target: string };
}

export interface InfoContext {
  scenario: ScenarioResult;
  presetKey: string;
  isNoDaesusan: boolean;
  risk: RiskResult;
  monthIdx: number;
  hour: number;
  sumgol: SumgolResult;
  hiddenDrainMode: HiddenDrainMode;
  rainfallMm: number;
  presets: Record<'none' | 'ols', ScenarioResult>;
  monthVals: number[];
}

const STATUS_TEXT: Record<string, string> = { cut: '절취', obstacle: '미절취 장애물', clear: '영향 없음' };

function oreumCard(o: (typeof OREUMS)[number], st: OreumStat, ctx: InfoContext): InfoCardData {
  const scenarioName = scenarioLabel(ctx.presetKey, ctx.isNoDaesusan);
  const status = STATUS_TEXT[st.status] ?? st.status;
  const noneStat = ctx.presets.none.stats.find((s) => s.id === o.id);
  const olsStat = ctx.presets.ols.stats.find((s) => s.id === o.id);
  const summary =
    st.status === 'cut'
      ? `${scenarioName}에서 꼭대기를 약 ${Math.round(st.cutDepthM)}m 깎아 높이 제한(OLS)을 넘지 않게 만드는 오름입니다.`
      : st.status === 'obstacle'
        ? `최소 깎기에서는 오름을 그대로 두어 높이 제한을 약 ${Math.round(st.remainingObstacleM)}m 넘는 장애물로 남습니다.`
        : `${scenarioName}에서도 정해진 높이 한계 아래에 있어 깎지 않습니다(단순화한 높이 제한 기준).`;
  const locationBadge: InfoBadge =
    o.locationBasis === 'osm'
      ? { kind: 'real', note: 'OpenStreetMap natural=peak 좌표' }
      : o.locationBasis === 'dem'
        ? { kind: 'model', note: 'SRTM DEM에서 확인한 봉우리 위치로 보정' }
        : { kind: 'schematic', note: '공개 지도에서 위치 미확인 — 인근 실재 구릉에 모식 배치' };
  return {
    id: `oreum:${o.id}`,
    category: '오름 · 절취 대상',
    title: o.name,
    subtitle: `${o.lat.toFixed(5)}°N, ${o.lon.toFixed(5)}°E · 활주로 기준점에서 약 ${Math.hypot(o.x, o.z).toFixed(1)}km`,
    summary,
    metrics: [
      { label: ' 모델 해발', value: o.reportedPeak ? `${o.reportedPeak}m (보도)` : `${Math.round(st.modelPeakM)}m`, note: o.reportedPeak ? '보도된 해발' : '시뮬레이션 목표 해발(추정)' },
      { label: '모델 절취 깊이', value: st.cutDepthM > 1 ? `${Math.round(st.cutDepthM)}m` : '0m', note: `보도된 절취량 ${o.reportedCut}m`, tone: st.cutDepthM > 1 ? 'rose' : '' },
      { label: '절취 후 정상', value: `${Math.round(st.finalPeakM)}m`, note: `정상부 제거율 ${st.removedPct.toFixed(0)}%` },
      { label: '절취 체적', value: formatVolume(st.cutVolumeM3), note: '권역 단위 계산값', tone: 'blue' },
      { label: '높이 제한 초과', value: st.remainingObstacleM > 1 ? `+${Math.round(st.remainingObstacleM)}m` : '없음', note: st.obstacleXZ ? '가장 높이 남은 지점 기준' : '', tone: st.remainingObstacleM > 1 ? 'amber' : 'green' },
      { label: '최소 절취 시', value: noneStat && noneStat.status === 'obstacle' ? `장애물 +${Math.round(noneStat.remainingObstacleM)}m` : '영향 없음', note: olsStat ? `KDI 방식: ${olsStat.status === 'cut' ? `절취 ${Math.round(olsStat.cutDepthM)}m` : STATUS_TEXT[olsStat.status]}` : '' },
    ],
    badges: [
      locationBadge,
      o.reportedPeak
        ? { kind: 'real', note: '해발·절취량은 한겨레(2019-03-02)가 인용한 KDI 예비타당성조사 요약보고서·보도 자료' }
        : { kind: 'real', note: '절취량은 한겨레(2019-03-02)가 인용한 KDI 예비타당성조사 요약보고서·보도 자료' },
      { kind: 'model', note: '깎는 깊이·흙의 양·제거율은 단순화한 높이 제한과 실측 지형으로 계산한 추정값' },
    ],
    extra: [
      o.note,
      '비상도민회의 주장: 오름 절취를 전제로 한 예타·기본계획 검토와 생태·동굴 조사가 부실하다며 사업 전면 재검토·백지화를 요구합니다(2023-04-13, 2026-05-13, 2026-11-17). 오름별 절취 체적·깊이에 대한 비상도민회의 자체 산정 수치는 확인되지 않았습니다.',
      '참고: 이 절취량은 KDI 예비타당성조사(2016년 12월 완료) 요약보고서(2017년 4월 KDI 홈페이지 공개)의 장애물 제한표면 검토를 인용한 것입니다. 국토교통부는 2017년 “도면상 단순 검토일 뿐 실제 오름 절취 계획은 없다”고 설명했고, 2024년 기본계획 공식 발표(고시)에서는 제한표면을 침투하는 27개 지형을 모두 존치하기로 밝혔습니다(2024-09-10 설명). 시나리오의 절취 깊이는 실제 공사 계획이 아니라 모델 계산값입니다.',
    ],
    action: { label: '3D에서 이 오름 확대', kind: 'focusOreum', target: o.id },
  };
}

const CL_FARM = OBSERVED_CLUSTERS[0];
const CL_COAST = OBSERVED_CLUSTERS[1];

const HABITAT_INFO: Record<
  string,
  { category: string; title: string; subtitle: string; summary: string; species: BirdId[]; badges: InfoBadge[]; extra?: string | string[] }
> = {
  'habitat:hado': {
    category: '철새 서식지',
    title: '하도종달 철새도래지',
    subtitle: '구좌읍 하도리~종달리 연안 · 제2공항 예정지 북쪽 약 10km',
    summary:
      '제주 동쪽 해안의 대표 철새 서식지입니다. 동아시아–대양주 철새이동경로(EAAF)를 따라 봄에는 남→북(북상), 가을에는 북→남(남하)하는 철새가 들르는 경유·월동지로 알려져 있습니다. 이 모델에서는 GBIF 위치 기록이 많이 모인 곳일수록 위험하게 계산하며, 하도·종달 연안은 관측이 많이 모인 곳 중 하나입니다.',
    species: ['migrant', 'gull'],
    badges: [
      { kind: 'real', note: '하도·종달리 해안 위치(OpenStreetMap 좌표)' },
      { kind: 'real', note: '공간 분포: GBIF 위치 기록(2010–2026)이 많이 모인 정도를 사용 — 사람들이 많이 찾는 곳에 치우침' },
      { kind: 'model', note: '새 마릿수·나는 높이·충돌 범위는 가정' },
    ],
    extra:
      '비상도민회의 주장: 제주도가 관리하는 철새도래지 3곳 가운데 하도리·오조리 2곳이 제2공항 예정지 반경 13km 안에 있고, 2023년 동시센서스에서 제주 월동 저어새 32개체 중 28개체(88%)가 하도리·성산에서 기록됐다고 밝혔습니다(2026-11-17 논평). 정부·용역기관 자료: 국립생물자원관은 2026-11-11 전국 겨울철새 서식지 100곳 평가에서 ‘제주해안 동측’을 종합 0.798점으로 1위로 꼽았습니다(한겨레 2026-11-11 보도). 이는 하도종달보다 넓은 해안 권역 평가입니다. 이동 방향(봄 남→북 / 가을 북→남)은 EAAF의 일반적 방향을 참고했습니다. 관측 기록 수는 개체수가 아니며 탐조 노력이 많은 해안·마을에 치우칩니다.',
  },
  'habitat:ojo': {
    category: '철새 서식지',
    title: '오조리 철새도래지',
    subtitle: '성산읍 오조리 · 오조천 하구(한도교 일대)',
    summary:
      '성산일출봉 서쪽 오조천 하구와 주변 농경지·습지는 월동 오리류와 도요·물떼새가 머무는 제주 동부 해안의 철새 도래지로 알려져 있습니다. 이 라벨은 공개 지도(OpenStreetMap) 좌표 기반 위치 표시이며, 주변의 GBIF 관측 기록은 위치별 위험 계산에 자동 반영됩니다.',
    species: [],
    badges: [
      { kind: 'real', note: '오조리·오조천 하구 위치(OpenStreetMap 좌표 기반 대표 지점)' },
      { kind: 'model', note: '이 지점의 개체수·도래량은 별도 수동 가중하지 않음(공간 분포는 GBIF 기록 전체로 계산)' },
    ],
    extra: '오조리 철새도래지는 하도리·성산과 함께 제주 동부 해안의 철새 서식지 벨트로 언급되는 곳입니다. 위치는 공개 좌표 기반이며 공식 보호구역 경계는 아닙니다.',
  },
  'habitat:udo': {
    category: '철새 서식지',
    title: '우도 연안 서식지',
    subtitle: '성산일출봉 동쪽 바다의 섬 주변',
    summary: '우도 주변 해안과 갯바위는 갈매기류와 이동 철새가 쉬어 가는 곳으로 알려져 있습니다. 지도 라벨은 우도 서쪽 연안의 대표 지점 표시이며, 주변 GBIF 관측 기록은 공간 분포에 자동 반영됩니다.',
    species: ['gull', 'migrant'],
    badges: [
      { kind: 'real', note: '우도 섬 위치·지형(SRTM DEM, 공개 지형정보) 및 GBIF 좌표 기록 기반 공간 분포' },
      { kind: 'model', note: '새 마릿수·나는 높이·충돌 범위는 가정' },
    ],
    extra: '우도 연안 관측 기록은 다른 해안 밀집 지대(하도·종달, 오조리, 성산 동쪽)보다 상대적으로 적습니다.',
  },
  'hotspot:gull-coast': {
    category: 'GBIF 관측 밀집 지대',
    title: CL_COAST.name,
    subtitle: `성산 동쪽 해안 · 관측 기록 중심 (${CL_COAST.records.toLocaleString()}건, 반경 2.5km)`,
    summary: `GBIF 위치 기록을 0.25km 칸에 놓고 주변 1km까지 부드럽게 퍼지게 합산했을 때 가장 많이 모인 곳 중 하나입니다. 반경 2.5km 안 기록 ${CL_COAST.records.toLocaleString()}건(갈매기 ${CL_COAST.groups.gull} · 철새 ${CL_COAST.groups.migrant} · 텃새 ${CL_COAST.groups.resident} · 맹금 ${CL_COAST.groups.raptor})이 모여 있으며, 관측 노력이 많은 탐조 지점의 영향을 받습니다.`,
    species: ['gull', 'migrant', 'resident'],
    badges: [
      { kind: 'real', note: '위치·기록 수: GBIF class Aves 좌표 기록(2010–2026, 2026-12-23 조회)' },
      { kind: 'real', note: '해안선·지형은 SRTM DEM 실측' },
      { kind: 'model', note: '새 마릿수·활동 시각·충돌 범위는 가정 / 기록 수는 개체수 아님' },
    ],
  },
  'hotspot:farm': {
    category: 'GBIF 관측 밀집 지대',
    title: CL_FARM.name,
    subtitle: `하도종달과 성산일출봉 사이 · 관측 기록 중심 (${CL_FARM.records.toLocaleString()}건, 반경 2.5km)`,
    summary: `GBIF 위치 기록이 가장 많이 모인 곳 중 하나입니다. 반경 2.5km 안 기록 ${CL_FARM.records.toLocaleString()}건(갈매기 ${CL_FARM.groups.gull} · 철새 ${CL_FARM.groups.migrant} · 텃새 ${CL_FARM.groups.resident} · 맹금 ${CL_FARM.groups.raptor})이 모여 있으며, 하도종달과 성산 사이 농경지·연안에 탐조 기록이 집중된 결과입니다(개체수가 아닌 기록 수).`,
    species: ['migrant', 'resident', 'gull'],
    badges: [
      { kind: 'real', note: '위치·기록 수: GBIF class Aves 좌표 기록(2010–2026, 2026-12-23 조회)' },
      { kind: 'real', note: '지형은 SRTM DEM 실측' },
      { kind: 'model', note: '새 마릿수·나는 높이·충돌 범위는 가정 / 기록 수는 개체수 아님' },
    ],
  },
};

function habitatCard(id: string, ctx: InfoContext): InfoCardData | null {
  const info = HABITAT_INFO[id];
  if (!info) return null;
  const site = HABITAT_SITES.find((s) => s.infoId === id);
  const cluster = OBSERVED_CLUSTERS.find((c) => c.infoId === id);
  const distKm = site ? Math.hypot(site.x, site.z) : null;
  const spShares = riskSharesFor(ctx.risk, info.species);
  const seasonIdx = ctx.monthIdx;
  const seasonNotes = info.species
    .map((sp) => {
      const def = BIRD_SPECIES.find((s) => s.id === sp);
      if (!def) return '';
      return `${def.name} ${MONTHS[seasonIdx]} 도래 지수 ${def.season[seasonIdx].toFixed(2)}`;
    })
    .filter(Boolean);
  return {
    id,
    category: info.category,
    title: info.title,
    subtitle: info.subtitle,
    summary: info.summary,
    metrics: [
      { label: '예정지(활주로 기준점)까지 거리', value: distKm != null ? `약 ${distKm.toFixed(1)}km` : '—', note: '모의 좌표 기준 직선거리' },
      ...(cluster
        ? [
            {
              label: '반경 2.5km 관측 기록',
              value: `${cluster.records.toLocaleString()}건`,
              note: `위도 ${cluster.lat.toFixed(3)} · 경도 ${cluster.lon.toFixed(3)} · 개체수 아님`,
            },
          ]
        : []),
      ...spShares.map((s) => ({ label: `${s.name} 위험 비중`, value: `${s.share}%`, note: `${MONTHS[ctx.monthIdx]} ${fmtHour(ctx.hour)} 기준`, tone: 'amber' as const })),
      { label: '현재 월 도래 지수', value: seasonNotes[0] ? seasonNotes[0].replace(/^.*도래 지수 /, '') : '—', note: seasonNotes.join(' · ') },
    ],
    badges: info.badges,
    extra: [
      '지도에서 서식지·관측 밀집 라벨은 공개 지도 좌표(OpenStreetMap)와 GBIF 관측 기록이 많이 모인 곳에서 나온 것입니다. 원형 파형은 관측 밀집 반경을 참고한 표시이며, 범례의 "지도 기호 읽는 법"에서 자세히 확인할 수 있습니다.',
      ...(info.extra ? (Array.isArray(info.extra) ? info.extra : [info.extra]) : []),
    ],
  };
}

function riskSharesFor(risk: RiskResult, species: BirdId[]): { name: string; share: number }[] {
  return risk.bySpecies
    .filter((s) => species.includes(s.id as BirdId) && s.share > 0.0005)
    .map((s) => ({ name: s.name, share: Math.round(s.share * 1000) / 10 }));
}

function airportCard(ctx: InfoContext): InfoCardData {
  const scenarioName = scenarioLabel(ctx.presetKey, ctx.isNoDaesusan);
  const buried = ctx.hiddenDrainMode === 'buried' ? ctx.sumgol.buriedCount : 0;
  return {
    id: 'airport2',
    category: '공항 예정지',
    title: '제주 제2공항 예정지 (계획)',
    subtitle: `${SITE.location}`,
    summary:
      '성산읍 온평리·신산리·난산리·수산리·고성리 일원에 활주로 01/19(3,200m)와 표고 54m 부지를 계획한 곳입니다. 이 시뮬레이터의 모든 위험 계산(오름 절취·버드스트라이크·숨골 침수)이 이 지점을 기준으로 이뤄집니다.',
    metrics: [
      { label: '활주로', value: `${SITE.runway.designator} · ${SITE.runway.lengthM.toLocaleString()}m × ${SITE.runway.widthM}m`, note: '계획안(보도)' },
      { label: '표고 · 부지', value: `${SITE.aerodromeElevationM}m · 약 ${SITE.siteAreaKm2}㎢`, note: '계획안(보도)' },
      { label: '현재 절취 시나리오', value: scenarioName, note: `총 절취 ${formatVolume(ctx.scenario.totalCutM3)} · 부지 ${formatVolume(ctx.scenario.footprintCutM3)}` },
      { label: '매몰되는 숨골(대표)', value: `${buried} / ${SUMGGOL_POINTS.length}곳`, note: '대표 위치로 잡은 곳 기준', tone: buried ? 'rose' : 'green' },
      { label: '침수 면적(현재 조건)', value: `${ctx.sumgol.floodedAreaKm2.toFixed(2)}㎢`, note: `강우 ${ctx.rainfallMm}mm · 최대 수심 ${ctx.sumgol.maxDepthM.toFixed(1)}m`, tone: ctx.sumgol.floodedAreaKm2 > 0.005 ? 'blue' : 'green' },
      { label: '현재 예상 충돌 (추정)', value: `${ctx.risk.expectedPer10k.toFixed(1)}건 / 이착륙 1만 회당`, note: `${MONTHS[ctx.monthIdx]} ${fmtHour(ctx.hour)} 기준`, tone: 'amber' },
    ],
    badges: [
      { kind: 'plan', note: '부지 551만㎡·활주로 3,200m×45m·사업비 5조 4,500억 원은 국토교통부 기본계획 고시 보도자료(2024-09-05). 표고 54m·활주로 01/19 표기는 계획안(보도·기본계획 자료)' },
      { kind: 'model', note: '활주로 기준점 위치는 보도와 지명으로 역산한 추정값(33.415°N, 126.8785°E) — 공식 좌표 미확인' },
      { kind: 'schematic', note: '숨골·온평천·비행경로·OLS는 단순화한 모식 모델' },
    ],
    extra: [
      '비상도민회의 주장: 제2공항 계획은 조류·숨골·동굴·생태 조사가 부실하고 주민 결정권이 보장되지 않았다며 백지화와 도민 결정 절차를 요구합니다(2026-11-17 논평, 2026-11-02 논평, 2026-12-19 소식지 제4호).',
      '예정지 주변에는 은월봉·대왕산·낭끼오름·대수산봉·독자봉·통오름 등 오름 10곳이 검토 대상이며, 단순화한 높이 제한(OLS)을 넘어 실제로 깎아야 하는 곳은 9곳(은월봉 제외)입니다.',
      '평가 절차 현황(2026-12-25 확인): 환경부는 2021-07-20 전략환경영향평가를 반려했다가 2023-03-06 조류 충돌·소음·법정보호종·숨골 대책을 조건으로 조건부 협의했습니다. 이후 본 환경영향평가 초안은 2026년 12월 제출 예정이었으나, 2026-12-16 국토교통부가 조류충돌 위험 검토 보완을 지시해 제출이 2027년으로 미뤄질 전망입니다(KBS 2026-12-16). 이 앱의 수치는 2026년 12월 말 공개 자료 기준이며, 아직 공개되지 않은 본 환경영향평가서의 조사 결과를 반영하지 않았습니다.',
    ],
    action: { label: '예정지 전체 시점으로 보기', kind: 'view', target: 'overview' },
  };
}

function floodZoneCard(id: string, ctx: InfoContext): InfoCardData | null {
  const z = ctx.sumgol.zones.find((x) => x.id === id);
  const def = FLOOD_ZONES.find((d) => d.id === id);
  if (!z || !def) return null;
  const wet = z.levelM != null && z.maxDepthM > 0.02;
  return {
    id: `zone:${id}`,
    category: '침수 구역 (모식)',
    title: `${z.name} 침수 구역`,
    subtitle: `구역 중심 (${z.x.toFixed(2)}, ${z.z.toFixed(2)})km · 반경 약 ${def.radiusKm}km 가정`,
    summary: wet
      ? `${z.name} 저지대는 부지·서쪽 고지에서 흘러든 빗물이 모이는 곳으로 가정한 구역입니다. 현재 조건에서 최대 ${z.maxDepthM.toFixed(1)}m까지 고입니다.`
      : `${z.name} 저지대는 물이 고일 수 있는 구역으로 가정한 곳이지만, 현재 조건에서는 침수가 계산되지 않았습니다.`,
    metrics: [
      { label: '침수 면적', value: wet ? `${z.floodedAreaKm2.toFixed(2)}㎢` : '0.00㎢', note: `구역 내 지형이 수위보다 낮은 셀 면적`, tone: wet ? 'blue' : 'green' },
      { label: '최대 수심', value: wet ? `${z.maxDepthM.toFixed(1)}m` : '0m', note: '그릇(bathtub) 모델 계산값', tone: wet ? 'amber' : '' },
      { label: '수위', value: wet ? `해발 ${z.levelM!.toFixed(1)}m` : '—', note: `구역 최저 지형 해발 ${z.minM.toFixed(1)}m` },
      { label: '고인 물', value: formatVolume(z.volumeM3), note: `유출량의 ${Math.round(def.weight * 100)}% 배분` },
    ],
    badges: [
      { kind: 'model', note: '수위·면적·수심은 유출계수·배분 비율을 가정한 그릇 모델 계산값' },
      { kind: 'schematic', note: '구역 위치·원형 경계·배분 비율(45/30/25%)은 모식값' },
      { kind: 'real', note: '구역 내 지형 고도는 SRTM 30m 실측 DEM' },
    ],
    extra: [
      FLOOD_ASSUMPTIONS.note,
      '실제 지하수위·하천 유량·조위(바닷물)·배수시설은 반영하지 않았으므로 실제 침수 범위·수심 예측이 아닙니다.',
      '국토교통부 전략환경영향평가(2023)는 빗물이 공항을 따라 난산리 쪽으로 집중된다고 분석했고, 시민사회는 수산리 등 북쪽을 물이 모여 흐르는 범위(유역)에서 뺐다며 유역 축소 의혹을 제기했습니다(KBS 2023-04-11). 이 모델의 구역 3곳(온평리·신산리·수산리 남부)과 배분 비율은 그 분석을 재현한 것이 아닌 모식값이라 난산리 방향 집중은 반영되지 않았습니다.',
    ],
  };
}

function monthCard(monthIdx: number, ctx: InfoContext): InfoCardData {
  const season = seasonOf(monthIdx);
  const mig = migrationOf(monthIdx);
  const sp = BIRD_SPECIES.map((s) => ({ name: s.name, idx: s.season[monthIdx] })).sort((a, b) => b.idx - a.idx);
  const peak = ctx.monthVals.indexOf(Math.max(...ctx.monthVals));
  const low = ctx.monthVals.indexOf(Math.min(...ctx.monthVals));
  const curName = scenarioLabel(ctx.presetKey, ctx.isNoDaesusan);
  return {
    id: `month:${monthIdx}`,
    category: '월별 위험 · 막대',
    title: `${MONTHS[monthIdx]} — ${season.label}`,
    subtitle: `현재 시각 ${fmtHour(ctx.hour)} 기준 · 이착륙 1만 회당 예상 충돌 건수(추정)`,
    summary: `${MONTHS[monthIdx]}은 ${season.label}입니다. ${mig.monthLabel} — ${mig.note}. 이 달의 도래 지수가 가장 높은 종군은 ${sp[0].name}(${sp[0].idx.toFixed(2)})입니다.`,
    metrics: [
      { label: '현재 시나리오 (추정)', value: `${ctx.monthVals[monthIdx].toFixed(1)}건`, note: `${curName} · 이착륙 1만 회당`, tone: 'amber' },
      { label: '연중 최고', value: `${peak + 1}월 ${ctx.monthVals[peak].toFixed(1)}건`, note: '현재 시나리오 기준' },
      { label: '연중 최저', value: `${low + 1}월 ${ctx.monthVals[low].toFixed(1)}건`, note: '현재 시나리오 기준' },
      { label: '종군별 도래 지수', value: `${sp[0].idx.toFixed(2)} / ${sp[1].idx.toFixed(2)}`, note: `${sp[0].name} / ${sp[1].name} (높은 순)` },
    ],
    badges: [
      { kind: 'real', note: '계절·위치 분포: GBIF 실제 관측 기록(계절 31,805건, 위치 31,849건) 기반 — 사람들이 많이 찾는 곳에 치우침' },
      { kind: 'model', note: '시간대별 활동·나는 높이·새 마릿수·충돌 범위는 가정' },
      { kind: 'real', note: '지형·해안선은 SRTM DEM 실측' },
      { kind: 'real', note: '전체 숫자 맞춤: 제주공항 보고 충돌 119건/92만6,699편 = 0.013%(이착륙 1만 회당 약 1.3건, 경향신문 2024-12-29·서울경제 2024-12-29) — 미보고 누락 가능' },
    ],
    extra: [
      '이동 방향: ' + (mig.dirZ === -1
        ? '봄 북상(남→북) — 동아시아–대양주 철새이동경로(EAAF)의 일반적 방향을 참고한 모식 화살표'
        : mig.dirZ === 1
          ? '가을 남하(북→남) — 동아시아–대양주 철새이동경로(EAAF)의 일반적 방향을 참고한 모식 화살표'
          : `${mig.seasonLabel} — 뚜렷한 이동 없이 머무는 시기(모식)`) + '. 월별 세부 시기·도래량은 실제 조사가 아닌 합성 가정입니다.',
      '막대를 누르면 그 달로 이동하며, 12개 막대 모두 지금 선택한 시각(시간대) 기준으로 계산됩니다. 시각을 바꾸면 모든 막대가 다시 계산됩니다.',
      '비교 참고: 국토교통부 2023년 전략환경영향평가 최종안(본안)은 연간 피해 조류충돌(TPDS)을 4.61~14.32건으로 추산했습니다(제주공항 1.72건의 2.7~8.3배, KBS 2023-03-09). 이는 ‘연간 피해 충돌 건수’라서 이 앱의 ‘이착륙 1만 회당 보고 건수’와 정의가 달라 숫자를 직접 비교할 수 없습니다. 비상도민회의는 2021년 재보완서보다 위험도를 축소했다고 주장합니다(2026-11-17 논평).',
    ],
  };
}

function scenarioCard(key: string, ctx: InfoContext): InfoCardData {
  const none = ctx.presets.none;
  const ols = ctx.presets.ols;
  const olsCut = ols.stats.filter((s) => s.status === 'cut').length;
  const olsClear = ols.stats.filter((s) => s.status === 'clear').map((s) => s.name);
  const isCurrent = (k: string) =>
    (k === 'none' && ctx.presetKey === 'none') ||
    (k === 'ols' && ctx.presetKey === 'ols' && !ctx.isNoDaesusan) ||
    (k === 'nodaesusan' && ctx.presetKey === 'custom' && ctx.isNoDaesusan) ||
    (k === 'custom' && ctx.presetKey === 'custom' && !ctx.isNoDaesusan);
  const titleMap: Record<string, string> = {
    none: '최소 절취 — 오름은 그대로',
    ols: 'KDI 방식 — 높이 제한을 넘는 오름 깎기',
    nodaesusan: '대수산봉만 제외 (9곳)',
    custom: '사용자 선택 시나리오',
  };
  const summaryMap: Record<string, string> = {
    none: '공항 부지만 해발 54m로 고르고 오름은 그대로 두는 기준입니다. 높이 제한(OLS)을 넘는 오름은 “깎지 않은 장애물”로 남아 안전·경관 논쟁의 출발점이 됩니다.',
    ols: `KDI 예비타당성조사(2016년 12월 완료) 요약보고서(2017년 4월 KDI 홈페이지 공개)의 장애물 제한표면 검토에서 오름 10곳 절취가 거명된 것을 참고해, 높이 제한을 넘는 오름의 꼭대기를 정해진 높이까지 깎는다고 가정한 시나리오입니다. 검토한 10곳 중 실제로 깎는 곳은 ${olsCut}곳이고, ${olsClear.join(', ')}은 높이 제한보다 낮아 제외됩니다. 국토교통부는 2017년 “도면상 단순 검토일 뿐”이라며 절취 계획이 없다고 설명했고, 2024년 기본계획 공식 발표(고시)에서는 제한표면을 침투하는 27개 지형을 모두 존치하기로 밝혔으므로, 이 시나리오는 현재 사업 계획이 아닌 가정입니다.`,
    nodaesusan: '2025-06-19 환경영향평가 협의회에서 용역진이 대수산봉을 절취하지 않겠다고 답한 보도(KBS)를 반영한 변형입니다. 나머지 9곳은 KDI 방식과 같이 절취합니다.',
    custom: '오른쪽 "절취 대상 오름" 목록에서 오름별로 절취 여부를 켜고 끈 사용자 정의 시나리오입니다. 절취량·위험도·침수는 이 선택에 맞춰 실시간으로 다시 계산됩니다.',
  };
  return {
    id: `scenario:${key}`,
    category: '절취 시나리오',
    title: titleMap[key] ?? '시나리오',
    subtitle: isCurrent(key) ? '현재 선택된 시나리오' : '다른 시나리오와 비교해 보세요',
    summary: summaryMap[key] ?? '',
    metrics: [
      { label: '절취 오름', value: key === 'none' ? '0곳' : key === 'ols' ? `${olsCut}곳 (검토 10곳 중)` : `${(key === 'none' ? none : ols).stats.filter((s) => s.status === 'cut').length}곳`, note: key === 'ols' ? `제외: ${olsClear.join(', ')}` : '' },
      { label: '총 깎는 양', value: formatVolume(key === 'none' ? none.totalCutM3 : ols.totalCutM3), note: key === 'none' ? '부지만 정지' : `부지 ${formatVolume(ols.footprintCutM3)} + 오름 ${formatVolume(ols.oreumCutM3)}` },
      { label: '메우는 흙(성토)', value: formatVolume((key === 'none' ? none : ols).totalFillM3), note: '부지 내를 54m로 정지' },
      { label: '높이 제한 초과', value: `${(key === 'none' ? none : ols).obstacleCount}곳`, note: (key === 'none' ? none : ols).obstacleCount ? `최대 +${Math.round((key === 'none' ? none : ols).maxRemainingObstacleM)}m` : '저촉 없음', tone: (key === 'none' ? none : ols).obstacleCount ? 'amber' : 'green' },
    ],
    badges: [
      { kind: 'real', note: '오름별 절취량 40~100m는 한겨레(2019-03-02)가 인용한 KDI 예비타당성조사 요약보고서·보도 자료' },
      { kind: 'plan', note: '부지 54m 정지·활주로 제원은 계획안(국토부 2024-09-05 기본계획 고시 보도자료에 부지 551만㎡·활주로 3,200m×45m)' },
      { kind: 'model', note: '총 깎는 양·높이 제한 초과는 단순화한 높이 제한과 실측 지형으로 계산한 값' },
    ],
    extra: [
      '이 모델에서 오름 절취 여부는 버드스트라이크 기대 충돌 건수를 거의 바꾸지 않지만, 절취량·지형 변화·소음·경관 논의의 핵심입니다.',
      olsClear.length ? `KDI 방식은 10곳을 모두 깎는 것이 아니라, 높이 제한을 넘는 ${olsCut}곳만 깎습니다. ${olsClear.join(', ')}은 멀리 떨어져 단순화한 높이 한계 아래에 있습니다.` : '',
    ].filter(Boolean),
  };
}

export function buildInfoCard(id: string | null, ctx: InfoContext): InfoCardData | null {
  if (!id) return null;
  if (id.startsWith('oreum:')) {
    const oid = id.slice(6);
    const o = OREUMS.find((x) => x.id === oid);
    const st = ctx.scenario.stats.find((s) => s.id === oid);
    return o && st ? oreumCard(o, st, ctx) : null;
  }
  if (id.startsWith('habitat:') || id.startsWith('hotspot:')) return habitatCard(id, ctx);
  if (id === 'airport2') return airportCard(ctx);
  if (id.startsWith('zone:')) return floodZoneCard(id.slice(5), ctx);
  if (id.startsWith('month:')) return monthCard(Number(id.slice(6)), ctx);
  if (id.startsWith('scenario:')) return scenarioCard(id.slice(9), ctx);
  if (id.startsWith('landmark:')) {
    const lid = id.slice(9);
    const lm = LANDMARKS.find((l) => l.id === lid);
    if (!lm) return null;
    const real = lid === 'seongsan';
    const udo = lid === 'udo';
    const jeju = JEJU_ISLAND.sites.find((s) => (udo ? s.id === 'udo' : s.id === 'seongsan'));
    return {
      id,
      category: '주변 지형지물',
      title: lm.name,
      subtitle: `${lm.lat.toFixed(5)}°N, ${lm.lon.toFixed(5)}°E · 모델 해발 ${lm.heightM}m`,
      summary: udo
        ? '성산일출봉 동쪽 바다의 섬 우도입니다. 상세 모드에서는 실측 지형 위에 최고점을 보정해 표현하고, 주변 연안 관측 기록을 새 위험 계산에 반영합니다.'
        : '성산일출봉은 해발 약 182m의 응회구(화산재가 쌓여 만들어진 언덕)로 유네스코 세계자연유산입니다. 상세 모드에서는 예정지 동쪽 지형으로, 전도 모드에서는 실제 좌표 마커로 표시합니다.',
      metrics: [
        { label: '해발', value: `${lm.heightM}m`, note: '공개 해발(우도는 최고점 약 86m)' },
        { label: '예정지와 거리', value: `${Math.hypot(lm.x, lm.z).toFixed(1)}km`, note: '활주로 기준점(추정) 기준' },
        { label: '모델 내 역할', value: udo ? '연안 서식지(모식)' : '지형 표지 · 연안 핫스폿 인근', note: '조류 서식지는 별도 모식 배치' },
      ],
      badges: [
        { kind: 'real', note: '위치(OpenStreetMap)·지형(SRTM DEM)·해발(공개 자료)' },
        { kind: 'schematic', note: '모델의 봉우리 높이 보정·서식지 범위는 모식' },
      ],
      extra: [lm.note, jeju?.desc ?? ''].filter(Boolean),
    };
  }
  return null;
}

// ─────────────────────────── 3단계 해설 드로어 콘텐츠 ───────────────────────────

export const READ_GUIDE = {
  questions: [
    {
      q: '1. 비상도민회의는 무엇을 주장하나? (1순위 — 먼저 읽기)',
      a: '이 앱은 제주제2공항강행저지비상도민회의(비상도민회의)가 공개한 자료를 중심 서사로 먼저 보여 주고, 국토교통부·환경부와 정부 수주 용역기관(KDI, 환경영향평가 용역진, 국립생물자원관 등)의 공식 자료는 확인·대조나 빠진 데이터를 채우는 참고로 뒤에 둡니다. 비상도민회의는 ① 2023년 조류충돌 위험도가 2021년 보완 보고서보다 낮아졌다며 제주공항 최대 20배·무안공항 최대 568배에서 최대 8.3배·229배로 줄었고, 종 미상 212건을 빼고 조류 172종 중 133종을 위험 평가에서 제외했다고 주장합니다(2025-09-22 브리핑, 쟁점 5). ② 2026년 2~3월 우도 조사에서 떼까마귀 군무를 확인했는데 평가서에는 0마리로 적혔다고 주장합니다(2026-05-13). ③ 반경 13km 안에 육상 양식장 149곳(2025-04-29), 반경 3km 안에 감귤 과수원 2,516필지·637만㎡(2025-09-30)가 있다고 밝혔습니다. ④ 주민과 2년 동안 세 차례 조사해 숨골 185곳을 확인했고(2023-04-13), 동서 고도차 최대 40m 때문에 서쪽 최대 20m 절토면·동쪽 최대 20m 성토면이 생겨 지하수 흐름이 막힌다고 주장합니다. ⑤ 수산동굴 인근 신규 동굴이 제2공항 예정지 동굴망과 이어질 수 있다며 정밀조사를 요구했습니다(2026-11-02). 국토부 평가서에는 숨골 153곳(인공 114·자연 39, 보존가치 높음 21곳)으로 적혀 있고, 국토부 2023년 조류충돌 위험도(TPDS)는 4.61~14.32건/년입니다. 두 자료는 주장과 공식 수치를 구분해 읽어야 합니다.',
    },
    {
      q: '2. 공항이 들어오면 환경이 무엇이 달라지나?',
      a: '이 페이지는 비상도민회의가 제기한 문제를 중심에 두고 제2공항이 제주의 자연환경과 안전을 어떻게 바꿀지 보여 주려고 만들었습니다. 비상도민회의는 조류·숨골·동굴·생태 조사가 부실하고 주민 결정권이 보장되지 않았다며 사업 전면 재검토와 백지화를 요구합니다(2026-11-17 논평, 2026-12-19 소식지 제4호). 그 주장을 확인하기 위해 모델에서 ‘KDI 방식’으로 계산하면 오름 9곳의 꼭대기를 깎아 총 약 3.35억㎥(부지 5,224만㎥ + 오름 약 2.83억㎥)의 흙이 움직이고, 모델 부지 안 농지 1.35㎢(135.1ha)가 사라진다고 가정합니다. ‘KDI 방식’은 정부 수주 용역기관인 KDI 예비타당성조사(2016년 12월 완료, 요약보고서 2017년 4월 공개)의 장애물 검토(오름 10곳 절취 거명)를 단순화한 가정 시나리오입니다. 참고로 국토교통부는 2017년 “도면상 단순 검토일 뿐 실제 절취 계획은 없다”고 설명했고, 2024년 기본계획 공식 발표(고시)에서는 제한표면을 침투하는 27개 지형을 모두 존치하기로 밝혔습니다. 새 충돌과 침수 위험은 아래 질문에서 이어서 설명합니다. 이 수치들은 실측 지형·공개 자료·가정을 섞어 계산한 모델값이며, 가정이 바뀌면 달라집니다.',
    },
    {
      q: '3. 새에게 어떤 위험이 생기나?',
      a: '비상도민회의는 정부가 조류충돌 위험을 축소했다고 주장합니다. 2023년 평가서가 2021년 보완 보고서의 제주공항 최대 20배·무안공항 최대 568배를 최대 8.3배·229배로 낮췄고, 종 미상 212건을 빼고 조류 172종 중 133종을 위험성 평가에서 제외했으며, 2022년 조사는 겨울철새가 떠난 4~6월에만 이뤄졌다고 밝혔습니다(2025-09-22 브리핑, 2026-11-17 논평, 쟁점 5). 2026년 2~3월 우도 조사에서는 떼까마귀 군무를 확인했는데 평가서에는 0마리로 적혔다고 주장하고(2026-05-13), 반경 13km 안 육상 양식장 149곳(2025-04-29)과 반경 3km 안 감귤 과수원 2,516필지·637만㎡(2025-09-30)도 조류를 부른다고 지적합니다. 이 주장을 확인하려고 이 모델은 GBIF 위치 기록(2010–2026년, 31,849건)으로 위치별 분포를 만들고, 새가 나는 높이·마릿수·충돌 범위·계절·시간대 활동을 곱해 예상 충돌 수를 계산합니다. 기본 조건(10월 07시·KDI)에서는 이착륙 1만 회당 약 1.9건(추정), 1월에는 약 4.2건까지 올라갑니다. 전체 숫자는 비상도민회의 자료가 다루지 않은 제주공항 보고 비율(2019~2024.8월 119건/92만6,699편 = 0.013%, 1만 회당 약 1.3건; 경향신문 2024-12-29)에 맞췄는데, 보고되지 않은 충돌은 빠져 있어 실제 위험이 이보다 낮다고 단정할 수 없습니다. 참고로 국토교통부 2023년 평가서는 TPDS 4.61~14.32건/년으로 추산했지만 정의가 달라 직접 비교할 수 없고, 관측 기록이 탐조객이 많이 가는 곳에 치우치는 한계도 있습니다.',
    },
    {
      q: '4. 오름을 깎으면 무엇이 달라지나?',
      a: '비상도민회의는 오름 절취를 전제로 한 예타·기본계획 검토와 생태·동굴 조사가 부실하다고 비판하며 사업 전면 재검토·백지화를 요구해 왔습니다(2023-04-13, 2026-05-13, 2026-11-17). 다만 오름별 절취 체적·깊이에 대한 비상도민회의 자체 산정 수치는 이번 조사에서 확인되지 않아, 모델에서는 ‘KDI 방식’ 시나리오로 높이 제한(OLS)을 넘는 오름 9곳의 꼭대기를 깎는다고 가정합니다(은월봉은 그보다 낮아 제외). 참고로 정부 수주 용역기관인 KDI의 예비타당성조사(2016년 12월 완료, 요약보고서 2017년 4월 공개)는 장애물 검토에서 오름 10곳의 절취 필요성을 거명했고, 국토교통부는 2017년 실제 절취 계획이 없다고 설명했으며, 2024년 기본계획에서는 제한표면을 침투하는 27개 지형을 모두 존치하기로 했습니다. 2025-06-19 환경영향평가 협의회에서는 용역진이 대수산봉을 절취하지 않겠다고 답했다고 보도됐습니다. 이 모델에서는 오름을 깎을 때와 덜 깎을 때의 새 충돌 예상 건수 차이가 거의 없지만, 지형은 크게 달라집니다. 오름 9곳이 평평해지고 약 2.83억㎥의 흙이 사라지는 변화 자체가 핵심 쟁점이며, 이는 안전 수치 하나로 줄일 수 없는 환경 영향입니다.',
    },
    {
      q: '5. 숨골이 막히면 정말 물이 고이나?',
      a: '비상도민회의는 성산 지역 주민과 2년 동안 세 차례 현장조사에서 숨골 185곳을 확인했다고 주장합니다(2023-04-13 브리핑, 헤드라인제주). 예정지는 동서 고도차가 최대 40m여서 서쪽 최대 20m 절토면·동쪽 최대 20m 성토면이 생기고, 지하수 흐름이 막혀 서쪽 농지 빗물 역류와 해수 침투 우려가 크다고 밝혔습니다. 또 구멍 크기 20cm 기준과 인공/자연숨골 구분으로 보전가치를 떨어뜨린다고 비판하고, 2026-11-02에는 수산동굴 인근 신규 동굴이 제2공항 예정지 동굴망과 이어질 수 있다며 정밀조사를 요구했습니다. 참고로 국토부 전략환경영향평가서에는 숨골 153곳(인공 114·자연 39, 보존가치가 높다고 본 곳 21곳)으로 적혀 있고, 초안은 8곳이었습니다(2023-03-31 KBS). 이 모델은 숨골이 막힌다고 가정한 단순 계산으로, 강우 100mm에 0.40㎢가 잠기고 최대 3.9m까지 고입니다. 실제 물 흐름·지하수·배수시설을 계산한 예측은 아니지만, 비가 왔을 때 물이 갈 곳이 줄어든다는 우려의 크기를 조건별로 비교해 볼 수 있습니다.',
    },
  ],
  howto: [
    '상단 "분석 주제"에서 오름 절취·버드스트라이크·숨골·침수를 켜고 끕니다. 여러 주제를 동시에 켜면 해당 레이어가 한 지도에 함께 표시되고, 오른쪽 분석 패널은 패널 상단 탭으로 골라 봅니다.',
    '지도를 돌려 보기: 컴퓨터에서는 마우스 왼쪽 버튼을 누른 채 끌면 화면이 돌아갑니다. 휴대폰·태블릿에서는 손가락 한 개로 끌면 됩니다.',
    '확대·축소: 컴퓨터에서는 마우스 휠을 위아래로 굴리고, 휴대폰·태블릿에서는 두 손가락을 벌리거나 오므리면 됩니다. 화면의 +/− 버튼이나 ‘처음 시점으로’ 버튼을 눌러도 됩니다.',
    '오름·서식지·공항 라벨을 클릭(휴대폰은 탭)하면 상세 카드가 열립니다.',
    '하단 타임라인에서 월·시각을 바꾸면 위험도·차트·해설이 함께 갱신됩니다. 숨골·침수 탭에서는 왼쪽 "설정"의 강우량·매몰 가정을 바꿔 보세요.',
    '오른쪽 "해설 · 근거" 버튼(또는 이 창)에서 시나리오 비교·원리·데이터 한계·용어집을 확인할 수 있습니다.',
  ],
};

export const PRINCIPLES: Record<'oreum' | 'birds' | 'flood', { title: string; lead: string; blocks: { heading: string; body: string }[] }> = {
  oreum: {
    title: '오름 깎기 — 높이 제한을 넘는 꼭대기를 깎는다',
    lead: '활주로 주변에 “여기보다 높으면 안 된다”는 높이 한계(OLS)를 단순하게 그려 두고, 그 선을 넘는 오름 꼭대기를 깎아 깎는 깊이·흙의 양·남는 높이를 계산합니다. 지형은 위성 고도(SRTM 30m) 실측이지만 높이 한계·활주로 기준점·일부 오름 위치는 가정입니다. 여기의 ‘KDI 방식’은 2016년 12월 KDI 예비타당성조사(요약보고서 2017년 4월 공개)의 장애물 제한표면 검토를 단순화한 가정 시나리오이며, 현재 사업 계획은 아닙니다.',
    blocks: [
      {
        heading: '비상도민회의 주장 — 오름 절취 전제와 부실한 조사 비판 (핵심)',
        body: '비상도민회의는 오름 절취를 전제로 한 예타·기본계획 검토와 조류·숨골·동굴·과수원 조사가 부실하다고 비판하며 사업 전면 재검토·백지화를 요구해 왔습니다(2023-04-13 브리핑, 2025-09-30·2026-05-13 기자회견, 2026-11-17 논평). 특히 활주로에서 250m 떨어진 거대한 동굴과 육상 양식장·감귤 과수원 조사가 빠졌다고 주장합니다(2026-05-13). 다만 오름별 절취 체적·깊이에 대한 비상도민회의 자체 산정 수치는 이번 조사에서 확인되지 않았습니다.',
      },
      {
        heading: '이 모델이 계산하는 것 (가정)',
        body: '공항 부지(둥근 직사각형)는 설계고도 54m로 고르고, 부지 밖 검토 대상 오름 10곳은 OLS 허용고도(수평표면 99m·반경 4km, 원추·접근표면을 단순화)까지 정상부를 깎습니다. ‘KDI 방식’은 10곳을 모두 검토 대상으로 두지만, 실제로 허용고도를 넘는 9곳만 깎이며 은월봉은 허용고도보다 낮아 영향 없음으로 계산됩니다. 오름 10곳 중 일부(후곡악·유건에오름)는 위치를 확정하지 못해 인근 구릉에 모식 배치했습니다.',
      },
      {
        heading: '참고 — 정부·용역기관은 이렇게 밝혔다 (확인·대조용)',
        body: '정부 수주 용역기관인 KDI의 예비타당성조사(2016년 12월 완료, 요약보고서 2017년 4월 공개) 요약보고서는 장애물 제한표면 검토에서 오름 10곳 절취가 필요하다고 제시했고, 한겨레(2019-03-02)가 절취 깊이 40~100m를 보도했습니다. 국토교통부는 2017년 “예타는 도면상 단순 제한표면 장애물 여부만 검토했을 뿐”이라며 실제 오름 절취 계획은 없다고 설명했고(연합뉴스 2017-04-14), 2024년 기본계획 공식 발표(고시)에서는 제한표면을 침투하는 27개 지형을 모두 존치하기로 밝혔습니다(국토부 2024-09-10 설명). KBS(2024-09-09)는 고시문에서 수평 저촉 오름 13곳·반경 4km 내 저촉 14곳이 확인된다고 보도했고, 2025-06-19 환경영향평가 협의회에서는 용역진이 대수산봉을 절취하지 않겠다고 답했습니다. 이 앱의 절취 체적·깊이는 어디까지나 모델 계산값입니다.',
      },
      {
        heading: '수치를 읽는 법',
        body: '깎는 깊이·흙의 양·제거율·남는 높이는 위성 지형(SRTM)과 단순화한 높이 한계로 계산한 모델값입니다. 실제 공항 설계나 측량값과 차이가 있고, 흙의 양은 한 변 약 92m인 칸을 더한 값이라 정밀하지 않습니다. 정확한 값보다 시나리오끼리 비교하는 데 써 주세요.',
      },
      {
        heading: '시나리오와 연동',
        body: '절취 시나리오를 바꾸면 오름 절취량뿐 아니라 텃새·철새·맹금류의 서식지 반응(가정)을 통해 버드스트라이크 기대 충돌 건수도 함께 다시 계산됩니다. 다만 이 모델에서는 그 차이가 0에 가깝게 나오며, 절취의 핵심 쟁점은 지형·체적·경관입니다. 켜진 다른 분석 주제(버드스트라이크·숨골·침수)의 결과도 같은 시나리오를 입력으로 씁니다.',
      },
    ],
  },
  birds: {
    title: '버드스트라이크 — 왜 제주 동쪽 해안이 문제인가',
    lead: '공항 주변을 나는 새는 엔진에 들어가거나 조종사를 놀라게 해 사고로 이어질 수 있습니다. 이 모델은 “어떤 새가, 언제, 어느 높이에서, 어느 비행 구간에 많은가”를 곱해 충돌 가능성을 추정합니다. 계절과 위치별 분포는 GBIF 실제 관측 기록(계절 31,805건, 위치 31,849건)에서 가져왔고 전체 숫자는 제주공항에 보고된 충돌 비율(0.013%)에 맞췄지만, 새 마릿수·나는 높이·충돌 범위·시간대별 활동은 여전히 가정입니다.',
    blocks: [
      {
        heading: '비상도민회의 주장 — 조류충돌 위험을 축소했다 (핵심)',
        body: '비상도민회의는 2023년 평가서가 조류충돌 위험도를 2021년 보완 보고서보다 낮췄다고 주장합니다. 2021년 재보완서의 제주공항 최대 20배·무안공항 최대 568배가 2023년 본안에서는 최대 8.3배·229배로 줄었고, 종 미상 충돌 212건을 빼고 국내 피해 충돌 238건 중 종이 확인된 26건(11%)만 반영했으며, 2021년 고위험종 다수를 빼고 5종만 남겼다고 밝혔습니다(2025-09-22 브리핑, 2025-09-23 보도, 2026-11-17 논평). 또 조류 172종 중 133종을 위험성 평가에서 제외했고(국내 충돌 3,031건 중 종 확인 364건, 12%), 2022년 반경 13km 격자 조사는 겨울철새가 떠난 4~6월에만 이뤄졌다고 지적합니다(쟁점 5, 2026-11-17 논평). 2026년 2~3월 우도 조사에서는 떼까마귀 군무를 확인했는데 평가서에는 0마리로 적혔다고 주장하고(2026-05-13), 반경 13km 안 육상 양식장 149곳(2025-04-29)과 반경 3km 안 감귤 과수원 2,516필지·637만㎡(2025-09-30)도 조류를 부른다고 지적합니다. 2021년 재보완서의 “기체손실 예상주기 398~1,352년”을 바로잡으면 25~85년이라고도 주장합니다(2026-11-17).',
      },
      {
        heading: '참고 — 정부·용역기관은 이렇게 밝혔다 (확인·대조용)',
        body: '국토교통부의 2023년 전략환경영향평가 최종안(본안)은 예정지 반경 13km 계획지구에서 조류 140여 종·약 5만 6천 마리를 확인했다며 연간 피해 조류충돌(TPDS)을 4.61~14.32건으로 추산했습니다. 이는 제주공항 1.72건의 2.7~8.3배이고, 한국환경연구원은 김포·인천공항보다 최대 5배 많다고 지적했습니다(KBS 2023-03-09). 다만 TPDS는 ‘연간 피해를 준 충돌 건수’라서 이 앱의 ‘이착륙 1만 회당 보고 건수’와 정의가 달라 숫자를 직접 비교할 수 없습니다. 국립생물자원관은 2026-11-11 ‘제주해안 동측’(제주 동쪽 해안 일대)을 전국 겨울철새 서식지 100곳 중 1위(0.798점)로 평가했습니다(한겨레 2026-11-11 보도). 정부 평가는 이 앱의 확률 모델에 직접 입력된 것이 아니라 위 주장을 해석하는 참고 자료입니다.',
      },
      {
        heading: '실제 조류 조사를 보고 만든 모델인가?',
        body: '일부는 실제 자료, 일부는 가정입니다. (1) “언제 많이 보이나”는 GBIF에 올라온 관측 기록(31,805건)을 달별로 세어 평소의 몇 배인지 계산했습니다. (2) “어디에 많이 모이나”는 위치가 있는 GBIF 기록(2010–2026년, 31,849건)을 0.25km 칸에 놓고 주변 1km까지 부드럽게 퍼지게 합산해 구했습니다. 2010–2022년 기록으로 만든 지도가 2023–2026년 기록을 잘 맞히는지 시험했을 때, 기록이 있는 칸의 값이 평균 칸보다 12.3–21.5배 높았습니다. 반면 예전에 가정으로 잡은 위치들은 실제 기록의 29.9–44.1%만 담고 있었습니다. (3) 지형은 실측(SRTM), 하도종달·오조리·우도 위치는 공개 지도 좌표(OSM)입니다. (4) 전체 숫자는 제주공항에 보고된 충돌 비율 0.013%(2019~2024.8월 119건/92만6,699편, 1만 번당 약 1.3건; 경향신문·서울경제 2024-12-29)에 맞췄습니다. 한국공항공사 자료에서는 2022년~2026년 6월 제주공항 충돌이 180건(전국 1,126건의 16%)으로 집계됐습니다(KBS 2026-09-29). (5) 그러나 관측 기록은 새 마릿수가 아니고 사람들이 많이 찾는 곳에 치우칩니다. 비행 고도, 새 마릿수, 몸집에 따른 충돌 범위, 시간대별 활동은 여전히 가정입니다.',
      },
      {
        heading: '왜 하도종달인가',
        body: '하도리~종달리 연안은 제주 동쪽의 대표 철새 서식지로, 제2공항 예정지 북쪽 약 10km에 있습니다. 다만 GBIF 관측 기록을 공간 분포로 반영하면 기록은 하도·종달 연안(예정지 북북서쪽), 하도종달과 성산 사이 농경지(북쪽), 오조천 하구와 성산 연안(동쪽)에 집중됩니다. 이에 따라 기본 조건(10월 07시)에서는 활주로 동쪽·남측 접근·출발 구간과 갈매기류(관측 기록·해안 서식) 비중이 상대적으로 커집니다. 관측 기록이 탐조 노력에 좌우되는 만큼 특정 정답이 아니라 데이터 한계를 함께 봐야 합니다.',
      },
      {
        heading: '사계절 이동 방향 — 봄은 북상, 가을은 남하',
        body: '제주는 동아시아–대양주 철새이동경로(EAAF: 시베리아·중국 북동부 등 번식지 ↔ 동남아·오스트랄라시아 등 월동지)에 놓여 있습니다. 봄(3~5월)에는 남쪽 월동지를 떠난 철새가 남→북으로 북상하며 하도종달·성산을 경유하고, 가을(8~11월)에는 북쪽 번식지를 떠난 철새가 북→남으로 남하합니다. 6~7월은 이동이 적은 번식·체류기, 12~2월은 월동기입니다. 시뮬레이터는 이 방향을 오른쪽 패널의 사계절 이동 추이 카드, 한 줄 해설, 지도 안내 배지에 글로 표시합니다(지도 위 화살표·궤적 강조는 화면이 복잡해져 넣지 않았습니다). 방향은 일반적 경로를 참고한 것이며 실제 개체 이동 경로 추적이 아닙니다.',
      },
      {
        heading: '계절과 시각이 만드는 차이',
        body: '계절 지수는 GBIF 관측 기록의 월별 기록 수를 종류별로 비교하기 쉽게 맞춘 값이라, 이 지역 기록에서는 겨울(1~2월)과 봄(4월)·가을(10~11월)에 높고 여름(7~8월)에 낮게 나타납니다. 갈매기류는 겨울철, 맹금류는 주간, 철새·텃새는 새벽과 해질녘에 활동이 많다는 것은 여전히 문헌 경향을 참고한 [가정]입니다. 그래서 같은 장소라도 1월 07:00와 7월 12:00의 예상 충돌 수(추정)가 크게 달라집니다. 사계절 이동 추이 카드에서 봄 북상·여름 체류·가을 남하·겨울 월동을 한눈에 비교할 수 있습니다.',
      },
      {
        heading: '수치를 읽는 법',
        body: '"이착륙 1만 번당 예상 충돌 건수"는 지금의 관측 기록과 가정을 바탕으로 비행기가 1만 번 뜨고 내릴 때 평균 몇 건의 충돌이 날지 계산한 값입니다. 90% 예상 범위는 “같은 조건을 4만 번 반복했을 때 우연히 달라질 수 있는 폭”일 뿐, 가정이 틀릴 위험은 담지 않습니다. 정확한 사고 예측보다 시나리오·계절·시간대에 따라 값이 어떻게 달라지는지 비교하는 데 써 주세요.',
      },
      {
        heading: '오름 절취와의 관계',
        body: '이 모델에서는 오름 정상부 절취가 텃새·철새 유인을 조금 높이고 맹금류 이용도를 낮추는 효과를 서로 상쇄해, KDI 방식과 최소 절취의 기대 충돌 건수 차이가 거의 0에 가깝게 나옵니다. 절취 여부가 조류 위험에 미치는 영향은 가정에 따라 달라질 수 있습니다.',
      },
    ],
  },
  flood: {
    title: '숨골·침수 — 용암동굴·암반 틈의 구멍이 빗물 배수구다',
    lead: '숨골은 빗물이 주변 지역보다 상대적으로 빠르게 지하로 유입되는 지질구조의 입구입니다(환경부 2023-03-06 정의). 공항 부지를 조성하면 이 통로와 온평천이 막히거나 사라질 수 있다는 우려가 제기됩니다.',
    blocks: [
      {
        heading: '비상도민회의 주장 — 숨골 185곳과 지하수·침수 우려 (핵심)',
        body: `비상도민회의는 성산 지역 주민과 2년 동안 세 차례 현장조사에서 숨골 ${SUMGGOL_FACTS.civicSurvey2023}곳을 확인했다고 주장합니다(2023-04-13 브리핑). 국토부가 초안의 8곳을 본안에서 153곳으로 정정했고, 구멍 크기 20cm 기준과 인공/자연숨골 구분으로 보전가치를 떨어뜨린다고 비판합니다. 예정지는 동서 고도차가 최대 40m여서 서쪽 최대 20m 절토면·동쪽 최대 20m 성토면이 생겨 지하수 흐름이 막히고, 서쪽 농지 빗물 역류와 해수 침투 우려가 크다고 밝혔습니다. 숨골을 모두 메우면 지하에 거대한 지하댐이 생기고, 국토부가 지하수 유역을 축소해 영향을 과소평가했다고 주장합니다. 성산읍은 연평균 약 2,000mm가 내리고 1시간에 100mm 비가 내리기도 한다고 밝혔습니다(쟁점 6). 2026-11-02에는 수산동굴 인근 신규 동굴이 제2공항 예정지 동굴망과 이어질 수 있다며 공사 중단·민관 합동 정밀조사를 요구했습니다. 이 연계 가능성은 아직 확인되지 않은 주장·요구입니다.`,
      },
      {
        heading: '참고 — 정부·용역기관은 이렇게 밝혔다 (확인·대조용)',
        body: `국토교통부 전략환경영향평가 초안(2019)에는 예정지 숨골이 ${SUMGGOL_FACTS.eiaCount}곳으로 적혔고, 2019-08 주민·환경단체가 한 달 동안 조사해 ${SUMGGOL_FACTS.survey2019}곳을 확인했다고 발표했습니다(기존 8곳 외 ${SUMGGOL_FACTS.survey2019Added}곳 추가 — KBS·경향신문 2019-08-20). 2023년 3월 초 공개된 국토부 평가서에는 숨골 ${SUMGGOL_FACTS.official2023}곳(인공 ${SUMGGOL_FACTS.artificial2023}·자연 ${SUMGGOL_FACTS.natural2023}), 보존가치가 높다고 본 곳 ${SUMGGOL_FACTS.highValue2023}곳으로 적혔습니다(KBS 2023-03-31). KBS는 2023년 4월 “숨골 ${SUMGGOL_FACTS.reported2023}여 개와 저류지 ${SUMGGOL_FACTS.reservoirs}곳”, 부지 안 온평천 ${SUMGGOL_FACTS.streamKm}km가 사라질 수 있다고 보도했습니다. 같은 보도에서 전문가 자문의견서는 빗물 흡수 면적 감소로 침수 피해가 커질 것으로 진단했고, 수산리·난산리는 자연재해위험지구이며 2017년 7월 시간당 50mm 폭우로 성산읍이 침수된 사례가 있습니다. 환경부는 2021-07-20 전략환경영향평가를 반려했다가 2023-03-06 조건을 붙인 협의(조건부 협의)를 통보했고, 국토부 평가(2023)는 빗물이 난산리로 집중된다고 분석했습니다. KBS(2023-04-11)는 수산리 등 북쪽을 유역에서 빼 유역 축소 의혹이 제기됐다고 보도했습니다(비상도민회의 공식 발표가 아닌 전문가 의혹).`,
      },
      {
        heading: '평가 절차 — 아직 공개되지 않은 것',
        body: '본 환경영향평가 초안은 2026년 12월 제출 예정이었으나 2026-12-16 국토교통부의 조류충돌 위험 검토 보완 지시로 2027년으로 미뤄질 전망입니다(KBS 2026-12-16, 비상도민회의 소식지 제4호 2026-12-19). 2026-12-25 기준 본 환경영향평가서는 공개되지 않았습니다.',
      },
      {
        heading: '이 시뮬레이터의 계산 방식',
        body: `부지 안 대표 숨골 ${SUMGGOL_POINTS.filter((p) => p.inside).length}곳과 온평천이 사라진다고 가정하면, “내린 비의 양 × (부지 면적 × 땅 위로 흐르는 비율 ${FLOOD_ASSUMPTIONS.footprintRunoff} + 서쪽 높은 땅에서 흘러오는 양을 계산한 면적 ${FLOOD_ASSUMPTIONS.upstreamEffectiveKm2}km²)”만큼의 빗물이 땅 위로 흐른다고 봅니다. 이 물을 온평리·신산리·수산리 남부 저지대 3개 구역에 45/30/25%로 나눠, 구역을 물이 빠져나가지 않는 "그릇"으로 보고 낮은 곳부터 채워 수위·침수 면적·최대 수심을 구합니다. 구역 3곳과 배분 비율은 국토부의 난산리 집중 분석을 재현한 것이 아닌 비교용 모식값입니다.`,
      },
      {
        heading: '수치를 읽는 법',
        body: '여기서 나오는 침수 면적·물 깊이는 실제 물 흐름·지하수·하천 유량·바다 물높이·배수시설을 계산한 예측값이 아니며, 숨골 위치·온평천 모양·구역 경계·땅 위로 흐르는 비율·구역별 배분이 모두 가정입니다. "숨골이 사라지면 빗물이 저지대에 고인다"는 우려의 크기를 조건별로 비교해 보기 위한 모식(개념) 모델로만 사용해야 합니다. 강우량은 시간당 강도가 아닌 총량(mm) 기준입니다.',
      },
    ],
  },
};

export const GLOSSARY: { term: string; desc: string }[] = [
  { term: '절취(깎기) · 성토(메우기)', desc: '절취는 산이나 언덕을 깎아 높이를 낮추는 공사이고, 성토는 낮은 곳을 흙으로 채워 높이는 공사입니다. 이 시뮬레이터에서는 “깎기·메우기”로도 씁니다.' },
  { term: '오름', desc: '제주도의 화산 활동으로 만들어진 작은 화산입니다. 예정지 주변에서 검토한 오름 10곳을 다룹니다.' },
  { term: 'OLS(높이 제한선)', desc: '비행기가 안전하게 뜨고 내리도록 활주로 주변에서 넘으면 안 되는 높이의 한계입니다. 이 모델에서는 “활주로 반경 4km 안은 해발 99m까지”처럼 단순하게 정했습니다.' },
  { term: 'ARP(활주로 기준점)', desc: '공항 위치를 나타내는 기준 좌표입니다. 여기서는 공개 보도와 지명을 바탕으로 추정한 위치를 씁니다.' },
  { term: '버드스트라이크', desc: '비행기와 새가 부딪히는 사고입니다. 새가 엔진에 들어가거나 조종사가 놀라 조작을 놓치면 큰 사고로 이어질 수 있습니다.' },
  { term: '철새도래지', desc: '철새가 계절에 따라 이동하다가 머무는 곳입니다. 하도종달 철새도래지는 제주 동쪽 해안의 대표적인 곳입니다.' },
  { term: '관측 밀집 지대 · 핫스폿', desc: '사람들이 새를 본 기록이 많이 모인 곳입니다. 지도에서는 GBIF 기록을 분석해 찾은 2곳(종달·성산 농경지, 성산 동쪽 연안)에 “관측” 표시를 붙입니다. 실제 새 마릿수나 공식 서식지 경계가 아닙니다.' },
  { term: '동아시아–대양주 철새이동경로(EAAF)', desc: '시베리아·중국 북동부 같은 번식지와 동남아·호주 같은 월동지를 잇는 큰 철새 이동 길입니다. 제주도는 이 길 위의 쉼터 중 하나입니다.' },
  { term: '봄 북상 · 가을 남하', desc: '봄(3~5월)에는 철새가 남쪽에서 북쪽으로, 가을(8~11월)에는 북쪽에서 남쪽으로 이동합니다. 일반적인 이동 방향을 참고한 것입니다.' },
  { term: 'GBIF 관측 기록', desc: '세계생물다양성정보기구(GBIF)에 공개된 “어디서 어떤 새를 봤다”는 기록입니다. 계절별 기록 수(31,805건)와 위치가 있는 기록(31,849건)을 씁니다. 새 마릿수가 아니라 사람이 본 횟수라서, 탐조객이 많이 가는 곳에 더 많이 찍힙니다.' },
  { term: '관측 기록의 편향', desc: '새가 실제로 많은 곳과 별개로, 사람들이 자주 찾는 해안·마을·탐조 명소에 기록이 더 많이 쌓이는 현상입니다. 그래서 이 모델의 위치별 위험은 “관측이 많은 곳일수록 높게” 계산됩니다.' },
  { term: '관측 기록 평활(주변에 부드럽게 퍼뜨리기)', desc: '기록 1건을 0.25km 칸에 놓고 주변 1km까지 부드럽게 퍼지게 더하는 방법입니다(커널 밀도·KDE라고도 함). 점이 뾰족하게 튀지 않고 “이 주변에 기록이 많다”는 식으로 이어지게 합니다.' },
  { term: '공간 분포 · 공기 기둥 밀도', desc: '공간 분포는 위치별로 새가 얼마나 많은지를 나타내는 값입니다. “공기 기둥 밀도”는 1㎦의 공기 속에 새가 몇 마리 있는지를 가정한 값으로, 실제 조사가 아니라 가정입니다.' },
  { term: '고도 분포', desc: '새가 지면에서 몇 m 높이를 가장 많이 나는지 나타내는 가정입니다. 예를 들어 갈매기는 평균 28m, 텃새는 평균 18m 부근에 많이 난다고 두었습니다.' },
  { term: '충돌 단면적(부딪힐 수 있는 면적)', desc: '비행기와 새가 “부딪힐 수 있는 면적”을 단순하게 나타낸 값입니다. 몸집이 크고 무리로 다니는 새일수록 크게 잡았습니다.' },
  { term: '계절 도래 지수', desc: '그 달에 새 관측 기록이 평소(12개월 평균=1)보다 몇 배 많은지를 나타내는 값입니다. 1.5면 평균보다 1.5배 많이 보였다는 뜻이고, 실제 마릿수는 아닙니다.' },
  { term: '비상도민회의(제주제2공항강행저지비상도민회의)', desc: '제주 지역 시민사회단체와 노동·농민단체 등이 모여 제2공항을 반대하고 도민 결정권·백지화를 요구하는 단체입니다. 이 앱은 비상도민회의가 브리핑·성명·논평·웹페이지에서 발표한 주장(숨골 185곳, 조류충돌 위험도 축소 주장 등)을 중심에 두고, 정부·용역기관 자료는 확인·대조와 빠진 데이터를 채우는 참고로 함께 표시합니다. 비상도민회의 주장은 사실로 단정하지 않고 “주장”이라고 씁니다.' },
  { term: '실제 자료 vs 가정', desc: '지형·좌표·관측 기록·제주공항 충돌 보고 비율·토지피복은 공개 데이터이고, 비행 고도·마릿수·충돌 범위·시간대별 활동·숨골 위치·물 높이는 가정입니다. 비상도민회의 주장은 출처와 날짜를 붙여 “주장”으로, 정부·용역기관 수치는 “참고”로 구분합니다. 상세 카드의 배지로도 구분합니다.' },
  { term: 'ESA WorldCover · 사라질 농지', desc: '유럽우주국 위성사진(10m)으로 본 농지 분류를 공항 부지 안에서 계산한 면적이 1.35㎢(부지의 23.8%)입니다. 지도 경계는 실제 고시 경계가 아닌 단순화 경계라 근사치입니다. 한겨레21(2023-07-04)은 예정 부지 165만 평 가운데 31.5%인 52만 평(약 1.72㎢)이 농토라고 보도했는데, 조사 정의와 경계가 달라 앱의 값과 같지 않습니다.' },
  { term: '숨골', desc: '빗물이 주변 지역보다 상대적으로 빠르게 지하로 유입되는 지질구조의 입구입니다(환경부 2023-03-06 정의). 제주에서 빗물이 빠지고 지하수가 모이는 중요한 통로입니다.' },
  { term: '온평천', desc: '부지를 지나 동쪽 바다로 흐르는 하천입니다. 위치와 모양은 실제 측량이 아닌 가정이며, 공항을 지으면 사라진다고 가정합니다.' },
  { term: '모식도 · 모식 위치', desc: '실제로 잰 것이 아니라 설명을 위해 “이쯤”이라고 정한 위치·범위입니다. 지도에서는 점선 배지로 구분합니다.' },
  { term: '그릇 모델', desc: '구역을 물이 빠져나가지 않는 그릇처럼 보고, 낮은 곳부터 물을 채워 물 높이와 잠긴 면적을 구하는 단순 계산입니다.' },
  { term: '90% 예상 범위(포아송 구간)', desc: '같은 조건으로 4만 번 반복했을 때 결과가 들어갈 법한 90% 범위입니다. “우연히 이 정도는 달라질 수 있다”는 뜻이며, 가정이 틀릴 위험은 담지 않습니다.' },
  { term: '이착륙 1만 번당 예상 충돌', desc: '비행기가 1만 번 뜨고 내릴 때 평균 몇 건의 충돌이 날지 계산한 값입니다. 제주공항 실제 보고 비율은 0.013%(1만 번당 약 1.3건)이고, 이 비율에 맞춰 전체 숫자를 조정했습니다.' },
  { term: '실측 · 계획 · 모식 · 추정', desc: '실측·공개자료는 지형·좌표·관측 기록, 계획안은 활주로 제원 같은 계획값, 모식은 설명을 위해 정한 위치, 시뮬레이션 추정은 모델로 계산한 값입니다. 시민사회(비상도민회의) 주장과 정부·공공 자료는 문장에서 출처와 함께 구분해 표시합니다.' },
  { term: '유출계수 · 유역', desc: '유출계수는 비 온 양 가운데 땅 위로 흘러나가는 비율입니다(나머지는 땅속으로 스며든다고 가정). 유역은 빗물이 모여서 어느 한 방향으로 흘러가는 범위입니다.' },
  { term: '고시 · 조건부 협의', desc: '고시는 정부가 계획을 공식 문서로 확정해 알리는 일입니다. 조건부 협의는 환경부가 “이런 대책을 갖추는 것을 조건으로” 찬성 의견을 보내는 것입니다.' },
  { term: '전략환경영향평가 · 환경영향평가', desc: '전략환경영향평가는 사업 계획을 확정하기 전에 환경부와 미리 협의하는 절차이고(2021-07-20 반려 → 2023-03-06 조건부 협의), 환경영향평가는 제주도와 협의하는 본 평가입니다. 2026-12-25 기준 본 환경영향평가 초안은 공개되지 않았습니다.' },
  { term: 'TPDS(연간 피해 조류충돌 건수)', desc: '국토교통부 2023년 전략환경영향평가 본안이 제2공항에 대해 4.61~14.32건으로 추산한 값입니다. 연간 피해 충돌 건수라서 이 앱의 “이착륙 1만 회당 보고 건수”와는 정의가 달라 직접 비교할 수 없습니다.' },
];

export const DATA_LIMITS: { heading: string; items: string[] }[] = [
  {
    heading: '1순위 — 비상도민회의 주장 (시뮬레이션의 중심)',
    items: CIVIC_CLAIMS.map((c) => {
      const src = claimSources(c);
      const srcText = src.map((s) => `${s.publisher}, ${s.date}, ${s.url}`).join(' / ');
      return `${c.claim} — ${c.detail} (비상도민회의 주장 · 근거: ${srcText})${c.comparison ? ` [참고 — ${c.comparison}]` : ''}`;
    }),
  },
  {
    heading: '시뮬레이션 추정 (사용자가 조작하는 모델값 — 가정)',
    items: [
      '기본 조건(10월 07시·KDI) 이착륙 1만 회당 약 1.9건(90% 예상 범위 0.9–3.1), 1월 약 4.2건, 7월 약 0.3건은 관측 기록과 가정을 곱해 계산한 모델값입니다. 비상도민회의 주장을 확인하기 위한 비교 도구이며, 정확한 사고 예측이 아닙니다.',
      '절취: 오름 9곳(은월봉 제외)을 허용고도까지 깎는 가정에서 총 3.35억㎥(부지 5,224만 + 오름 2.83억), 메우는 흙 1,711만㎥로 계산됩니다. 사라질 농지 1.35㎢(135.1ha)는 ESA WorldCover 2021 위성 분류를 모델 부지에 적용한 값입니다. 모두 모델 계산값이며 공식 토공량이 아닙니다.',
      '침수(100mm·매몰 가정): 부지 안 대표 숨골 10곳과 온평천이 사라진다고 가정하면 0.40㎢가 잠기고 최대 3.9m까지 고입니다(온평리 0.20·신산리 0.12·수산리 남부 0.09㎢). 비상도민회의 주장을 단순화한 모식 계산입니다.',
      '버드스트라이크: 일중 활동, 고도분포(Gamma), 종별 개체수(공기 기둥 밀도), 충돌 단면적, 절취·부지 유인 반응은 합성 가정입니다. 계절 지수·공간 분포(GBIF 관측 기록)와 절대 규모 보정 기준(제주공항 보고 발생률 0.013% ≈ 1.3건/만기)은 비상도민회의 자료가 다루지 않은 부분을 채운 공공 자료입니다. 보고 건수는 미보고 누락이 있고 관측 기록 수는 개체수가 아닙니다.',
      '철새 이동: 봄 남→북(북상)·가을 북→남(남하) 방향과 사계절 구분은 동아시아–대양주 철새이동경로(EAAF)의 일반적 방향을 참고했을 뿐, 실제 개체 이동 추적이 아닙니다. 사계절 경계(3–5월 봄, 6–7월 여름, 8–11월 가을, 12–2월 겨울)는 일반적 구분입니다.',
      '토지피복·농지: ESA WorldCover 2021은 2021년 위성 분류(10m)로 실제 지적·작물·휴경과 다를 수 있고, 부지 경계는 모델의 단순화 경계(실제 고시 도면 아님)이므로 사라질 농지 1.35㎢는 근사치입니다. OSM landuse에는 부지 내부 농지 매핑이 거의 없었습니다(0㎢). 한겨레21(2023-07-04)이 보도한 “부지 165만 평 중 31.5%, 52만 평”과는 조사 정의·경계가 다릅니다.',
      '숨골 침수: 부지 유출계수 0.7, 서쪽 고지 유효 유출 면적 1.2km², 구역 배분 45/30/25%, 지하수·하천 유량·조위·배수시설 미반영. 숨골 14곳은 실제 위치가 아닌 대표 지점입니다.',
    ],
  },
  {
    heading: '비상도민회의 자료가 다루지 않은 부분을 채운 공공 데이터 (보완)',
    items: [
      '지형 고도: SRTM 30m DEM (상세 24×24km 0.003°, 전도 96×96km 0.01°) — NASA/USGS, OpenTopoData 경유',
      '지명·해안 위치: OpenStreetMap 좌표(오름 7곳 natural=peak, 마을, 혼인지, 성산일출봉, 우도, 공항 등)',
      '조류 계절 분포: GBIF.org 관측 기록(조류 Aves, 성산읍 일대 31,805건, 2026-12-22 조회, eBird 약 70%)의 월별 기록 수를 종류별로 비교하기 쉽게 맞춘 상대 지수 — 새 마릿수가 아닌 관측 기록 수이며 사람들이 많이 찾는 곳·계절에 치우침',
      '조류 위치 분포: GBIF.org 위치 포함 기록(조류 Aves, 2010–2026, 24×24km, 32,432건 중 위치 오차 5km 초과·분류 불가 제외 31,849건, 2026-12-23 조회)을 0.25km 칸에 놓고 주변 1km까지 부드럽게 퍼지게 합산 — “본 기록이 많이 모인 곳일수록 위험” 계산(사람들이 많이 찾는 곳에 치우침). 2010–2022년 기록으로 만든 지도에서 2023–2026년 기록 위치 값이 평균 칸의 12.3–21.5배(과거→미래 검증)',
      '토지피복·마을: ESA WorldCover 2021 v200(10m, CC BY 4.0) 경작지(class 40) — 계획 부지(모델 경계) 안 농지 1.35㎢(부지의 23.8%), 리별 배분은 OpenStreetMap 리 경계(ODbL) 기준 근사치',
      '제주공항 조류충돌 보고 비율: 2019~2024.8월 119건/92만6,699편 = 0.013%(1만 회당 약 1.3건, 경향신문·서울경제 2024-12-29 인용 한국공항공사 자료). 2022~2026.6월 180건(전국 1,126건의 16%, KBS 2026-09-29)',
      '기본계획 제원: 부지 551만㎡·활주로 3,200m×45m·사업비 5조 4,500억 원(국토교통부 2024-09-05). 표고 54m·활주로 01/19 표기와 활주로 기준점 위치는 계획안(보도·기본계획 자료)이며 확정 설계 도면이 아닙니다.',
    ],
  },
  {
    heading: '참고 — 정부·용역기관 공개 자료 (확인·대조용)',
    items: [
      '숨골 수: 전략환경영향평가 초안 8곳 → 2019-08 주민·환경단체 한 달 조사 69곳(8곳 외 61곳 추가) → 2023년 국토부 평가서 153곳(인공 114·자연 39, 보존가치가 높다고 본 곳 21곳) → KBS 2023-04 “150여 곳”. 저류지 5곳·온평천 2km(KBS 2023-04-12)',
      '오름 절취: KDI 예타 요약보고서(2016-12 완료, 2017-04 공개)에 오름 10곳 절취 필요가 거명, 한겨레(2019-03-02)가 절취 깊이 40~100m 보도. 국토부는 2017-04-14 “도면상 단순 검토, 실제 절취 계획 없음” 해명, 2024-09-10 “제한표면을 침투하는 27개 지형 모두 존치” 설명. KBS(2024-09-09) 수평 저촉 오름 13곳·반경 4km 내 14곳. 2025-06-19 협의회에서 용역진이 대수산봉을 절취하지 않겠다고 답했다고 보도',
      '새 충돌: 국토부 2023년 전략환경영향평가 최종안(본안) TPDS 4.61~14.32건/년(제주공항 1.72건의 2.7~8.3배, KBS 2023-03-09). 국립생물자원관 2026-11-11 ‘제주해안 동측’ 겨울철새 서식지 100곳 중 1위(0.798점, 한겨레 2026-11-11)',
      '평가 절차: 환경부 2021-07-20 전략환경영향평가 반려 → 2023-03-06 조건부 협의. 본 환경영향평가 초안은 2026-12-16 국토부 보완 지시로 제출 연기(2027년 전망, KBS 2026-12-16). 2026-12-25 기준 본 평가서 미공개',
    ],
  },
  {
    heading: '모식도 · 개념 위치 (약속한 것)',
    items: [
      '활주로 기준점(ARP 33.415°N, 126.8785°E)은 보도·지명으로 역산한 추정 위치입니다.',
      '후곡악·유건에오름 위치, 숨골 14개 대표 지점(비상도민회의 주장 185곳·국토부 평가서 153곳을 14개로 축약), 온평천 선형, 침수 구역 3곳(온평리·신산리·수산리 남부)과 배분 비율 45/30/25%, 서식지·핫스폿 라벨 위치와 파형 범위(공간 위험 분포 자체는 GBIF 좌표 기록 기반)',
      'OLS(수평표면 99m·반경 4km, 원추·접근표면)와 비행경로는 실제 설계·절차가 아닌 단순화 모델입니다.',
      '국토부 전략환경영향평가(2023)는 빗물이 난산리 쪽으로 집중된다고 분석했고, KBS(2023-04-11)는 수산리 등 북쪽을 물이 모여 흐르는 범위(유역)에서 빼 유역 축소 의혹이 제기됐다고 보도했습니다(비상도민회의 공식 발표가 아닌 전문가 의혹). 앱의 3개 구역·배분 비율에는 난산리 방향 집중이 반영되지 않았습니다.',
    ],
  },
  {
    heading: '해석 시 주의점',
    items: [
      '모든 모델 수치는 정확한 예측이 아니라 비상도민회의 주장을 확인하고 시나리오·계절·시간대에 따른 차이를 비교하는 용도입니다.',
      '비상도민회의 주장은 확인된 출처가 있는 것만 실었고, 사실로 단정하지 않고 “주장”이라고 표시했습니다. 정부·용역기관 자료는 확인·대조 또는 빠진 데이터를 채우는 참고로만 씁니다.',
      '지도 위 점선 배지(모식)가 붙은 라벨, 원형 파형, 붉은 새 강조와 그 주위에 퍼지는 빨간 원(현재 항공기와 수평 0.3km·수직 60m 이내), 핫스폿 경계는 모식·연출이며 실제 조사·충돌 확률이 아닙니다.',
      '정책적 결론을 내리기 전에 원문 자료와 평가서를 함께 확인하세요. 이 도구는 특정 입장을 지지하지 않으며, 비상도민회의 주장을 중심에 두되 그 성격을 드러내어 보여 줍니다.',
    ],
  },
];

// ─────────────────────────── 핵심 포인트 투어 (4단계) ───────────────────────────

export interface TourStep {
  /** 이 단계에서 적용할 화면 상태 */
  mode: 'island' | 'detail';
  /** 켤 분석 주제 (복수 가능) */
  topics?: ('oreum' | 'birds' | 'flood')[];
  view?: string;
  islandFocus?: string;
  /** 데스크톱에서 함께 열어 둘 패널 — 모바일에서는 닫힌 시트로 두고 아래 버튼으로 연다 */
  panel?: 'left' | 'right' | 'none';
  /** 짧은 질문 하나 */
  title: string;
  /** 지도에서 볼 곳 하나 */
  look: string;
  /** 해볼 조작 하나 */
  action: string;
}

export const TOUR_STEPS: TourStep[] = [
  {
    mode: 'detail',
    topics: ['birds'],
    view: 'birds',
    panel: 'none',
    title: '활주로 예정지와 철새도래지, 얼마나 가까울까요?',
    look: '화면 가운데 활주로 예정지와 위쪽 해안의 하도종달·오조리 철새도래지를 찾아보세요.',
    action: '지도를 돌려 보려면 마우스 왼쪽 버튼을 누른 채 끌거나, 휴대폰에서는 손가락 한 개로 끌어 보세요. 확대·축소는 마우스 휠, 두 손가락 벌리기·오므리기, 화면의 +/− 버튼으로 할 수 있어요. 궁금한 이름표를 누르면 자세히 볼 수 있고, ‘처음 시점으로’ 버튼을 누르면 처음 화면으로 돌아가요. 제주 전체 모습은 위쪽 ‘제주 전도’ 탭에 있어요.',
  },
  {
    mode: 'detail',
    topics: ['birds'],
    view: 'birds',
    panel: 'right',
    title: '새와 비행기가 어디에서 마주칠 수 있을까요?',
    look: '하늘색·주황색 비행 경로와 붉은 빛무리(위험이 높게 계산된 공기층), 빨갛게 표시된 새를 찾아보세요.',
    action: '아래 타임라인에서 1월과 7월을 번갈아 눌러 보세요. 선택한 달·시간에 따라 예상 충돌 수(추정)가 어떻게 달라지는지 볼 수 있어요.',
  },
  {
    mode: 'detail',
    topics: ['oreum'],
    view: 'oreums',
    panel: 'left',
    title: '오름을 깎으면 지형이 어떻게 달라질까요?',
    look: '빨간색은 깎이는 오름, 파란색은 흙을 메우는 곳, 보라색 반투명은 공사 전 원래 지형이에요.',
    action: '왼쪽 설정(휴대폰은 아래 ‘설정’ 버튼)에서 ‘최소 절취’와 ‘KDI 방식’을 번갈아 눌러 지형과 깎는 양을 비교해 보세요.',
  },
  {
    mode: 'detail',
    topics: ['flood'],
    view: 'flood',
    panel: 'left',
    title: '숨골이 막히면 빗물은 어디로 갈까요?',
    look: '파란색으로 표시된 낮은 땅(온평리·신산리·수산리 남부)과 부지 안 숨골(붉은 고리)을 찾아보세요.',
    action: '왼쪽 설정(휴대폰은 ‘설정’ 버튼)에서 강우량을 바꾸거나 ‘숨골·온평천 유지’와 ‘공항 건설(매몰)’을 비교해 보세요.',
  },
];

