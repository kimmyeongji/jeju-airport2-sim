import { observedSeasonIndex } from './birdObservations';
import { PLACES } from './site';
import { OBSERVED_CLUSTERS } from './birdSpatial';

/**
 * 조류(버드스트라이크) 모델 데이터.
 * - 종별 '계절 도래 지수(season)'는 2026-12-22 조회한 GBIF 실제 관측 기록(성산읍 일대, class Aves)의
 *   월별 기록 수를 종군별로 정규화한 상대 지수다(src/data/birdObservations.ts 참고 — 관측 노력 편향 포함).
 * - 반면 핫스폿 위치·범위·강도, 개체수(공기 기둥 밀도), 충돌 단면적, 일중 활동 곡선은
 *   실제 조사 자료가 아니라 공개 문헌의 일반적 패턴을 참고해 합성한 [가정] 값이다.
 */

export type BirdId = 'gull' | 'migrant' | 'resident' | 'raptor';

export interface Hotspot {
  x: number;
  z: number;
  sx: number;
  sz: number;
  amp: number;
  /** 지도 라벨(주요 핫스폿만). '(모식)' 같은 반복 문구는 붙이지 않고 라벨 배지로 구분한다. */
  label?: string;
  /** 클릭 시 상세 카드(InfoDrawer)를 여는 id — content/explain.ts의 HABITAT_INFO 키와 연결 */
  infoId?: string;
}

export interface BirdSpecies {
  id: BirdId;
  name: string;
  examples: string;
  color: string;
  massKg: number;
  flockSize: number;
  /** 유효 충돌 단면적(m²). 군집 규모와 회피 실패를 뭉뚱그린 값 */
  sigmaM2: number;
  /** 연직 공기 기둥의 상대 개체수(birds/km²). K 보정으로 절대 규모를 맞춘다 */
  columnDensity: number;
  /** 고도 분포: Gamma(shape=2, scale=mu) (단위 m). 평균 고도 = 2*mu */
  altitudeMu: number;
  altitudeMaxM: number;
  /** 월별 도래 지수 (1월~12월) — GBIF 실제 관측 기록 기반 상대 지수(관측 노력 영향 포함) */
  season: number[];
  /** 일중 활동: 아침·저녁 피크 진폭, 주간 상승, 야간 기저 */
  diurnal: { dawn: number; dusk: number; day: number; night: number };
  /** 체중 기준 피해 등급(예시) */
  severity: '경미' | '중대' | '심각';
  severityNote: string;
  seasonNote: string;
}

export const BIRD_SPECIES: BirdSpecies[] = [
  {
    id: 'gull',
    name: '갈매기류',
    examples: '괭이갈매기·재갈매기 등',
    color: '#fbbf24',
    massKg: 0.45,
    flockSize: 12,
    sigmaM2: 180,
    columnDensity: 22,
    altitudeMu: 14,
    altitudeMaxM: 320,
    season: observedSeasonIndex('gull'),
    diurnal: { dawn: 0.55, dusk: 0.65, day: 0.15, night: 0.65 },
    severity: '중대',
    severityNote: '0.4~0.5kg급. 무리로 접근하면 엔진 흡입 위험이 커진다.',
    seasonNote: '겨울철(12~2월) 연안·항포구에 집중 — GBIF 월별 기록에서도 1~2월 최다',
  },
  {
    id: 'migrant',
    name: '철새(도요·물떼새·오리류)',
    examples: '도요·물떼새, 월동 오리류, 저어새·노랑부리백로 등 보호종',
    color: '#38bdf8',
    massKg: 0.35,
    flockSize: 25,
    sigmaM2: 140,
    columnDensity: 16,
    altitudeMu: 38,
    altitudeMaxM: 420,
    season: observedSeasonIndex('migrant'),
    diurnal: { dawn: 0.9, dusk: 0.75, day: 0.1, night: 0.8 },
    severity: '중대',
    severityNote: '대형 무리가 저고도로 이동. 보호종이 포함될 수 있어 사회적 민감도가 높다.',
    seasonNote: '겨울 월동 오리류·봄(4월)·가을(10~11월) 이동 시기에 증가 — GBIF 월별 기록 기반',
  },
  {
    id: 'resident',
    name: '텃새·초지성 조류',
    examples: '까치·비둘기·참새·뻐꾸기류 등',
    color: '#a3e635',
    massKg: 0.09,
    flockSize: 3,
    sigmaM2: 45,
    columnDensity: 20,
    altitudeMu: 9,
    altitudeMaxM: 200,
    season: observedSeasonIndex('resident'),
    diurnal: { dawn: 0.5, dusk: 0.45, day: 0.2, night: 0.85 },
    severity: '경미',
    severityNote: '소형 텃새. 단독 충돌은 대체로 경미하지만 개체 수가 많다.',
    seasonNote: '텃새·여름새 포함 — GBIF 기록은 봄·가을에 많고 여름(7~8월)에 적음',
  },
  {
    id: 'raptor',
    name: '맹금류',
    examples: '매·말똥가리·황조롱이 등',
    color: '#f472b6',
    massKg: 0.7,
    flockSize: 1,
    sigmaM2: 260,
    columnDensity: 0.35,
    altitudeMu: 30,
    altitudeMaxM: 380,
    season: observedSeasonIndex('raptor'),
    diurnal: { dawn: 0.25, dusk: 0.35, day: 0.7, night: 0.9 },
    severity: '심각',
    severityNote: '개체 수는 적지만 체중이 커 충돌 시 피해 등급이 높다. 오름 능선·정상부를 주로 이용.',
    seasonNote: '겨울~이른 봄과 가을에 기록이 많음 — 오름 정상부와 능선을 따라 활동(가정)',
  },
];

export const BIRD_BY_ID: Record<BirdId, BirdSpecies> = Object.fromEntries(
  BIRD_SPECIES.map((s) => [s.id, s]),
) as Record<BirdId, BirdSpecies>;

/**
 * 종별 공간 핫스폿 [가정] — 실제 조사 좌표가 아니라 모식도 배치다.
 * v0.2의 실제 해안선(동쪽 약 x=+2.5~3.5km, 남동쪽은 바다)에 맞춰 대략적인 위치만 잡았다.
 */
export const BIRD_HOTSPOTS: Record<BirdId, Hotspot[]> = {
  gull: [
    { x: 3.25, z: -1.9, sx: 0.5, sz: 0.9, amp: 1.0, label: '연안 갈매기 취식지', infoId: 'hotspot:gull-coast' },
    { x: 3.0, z: 1.1, sx: 0.5, sz: 1.2, amp: 0.8 },
    { x: 3.9, z: 4.0, sx: 0.9, sz: 1.0, amp: 0.5 },
    { x: 4.7, z: -3.2, sx: 0.8, sz: 1.1, amp: 0.45 },
    // 동부 해안: 하도·종달 연안과 우도 주변
    { x: 3.3, z: -10.1, sx: 0.5, sz: 0.8, amp: 0.75 },
    { x: 5.1, z: -5.8, sx: 0.45, sz: 0.6, amp: 0.55 },
    { x: 7.6, z: -9.7, sx: 0.5, sz: 0.7, amp: 0.6 },
  ],
  migrant: [
    { x: 0.55, z: 2.75, sx: 0.65, sz: 0.65, amp: 0.85, label: '하천·농경지 저습지', infoId: 'hotspot:wetland' },
    { x: 1.55, z: 2.35, sx: 0.5, sz: 0.55, amp: 0.55 },
    { x: 0.1, z: -2.95, sx: 0.7, sz: 0.75, amp: 0.65 },
    { x: 2.2, z: 0.6, sx: 0.45, sz: 1.2, amp: 0.5 },
    { x: -2.4, z: 3.6, sx: 0.9, sz: 0.7, amp: 0.35 },
    // 동부 해안 철새 서식지: 하도종달 철새도래지, 성산 연안, 우도 연안
    // 하도종달 철새도래지는 PLACES의 서식지 라벨(단일 라벨)과 같은 지점이므로 여기서는 라벨을 붙이지 않는다
    { x: 2.646, z: -9.728, sx: 0.55, sz: 0.75, amp: 1.15, infoId: 'habitat:hado' },
    { x: 2.45, z: -7.85, sx: 0.5, sz: 0.6, amp: 0.7, label: '종달·성산 연안 농경지', infoId: 'hotspot:farm' },
    { x: 4.95, z: -5.5, sx: 0.45, sz: 0.6, amp: 0.55 },
    { x: 6.85, z: -10.05, sx: 0.7, sz: 0.65, amp: 0.65, infoId: 'habitat:udo' },
  ],
  resident: [
    { x: 0.3, z: 0.2, sx: 1.1, sz: 1.6, amp: 0.45 },
    { x: 1.7, z: 0.6, sx: 0.6, sz: 0.8, amp: 0.45 },
    { x: -1.3, z: 3.2, sx: 0.9, sz: 0.8, amp: 0.4 },
    { x: -1.2, z: -3.1, sx: 0.8, sz: 0.7, amp: 0.35 },
    { x: 0.8, z: -3.6, sx: 1.0, sz: 0.8, amp: 0.35 },
    { x: 2.4, z: -9.2, sx: 0.7, sz: 1.0, amp: 0.4 },
    { x: 6.9, z: -10.2, sx: 0.6, sz: 0.6, amp: 0.3 },
  ],
  raptor: [],
};

/**
 * 지도에 이름을 붙이는 서식지·관측 밀집 지대 전체 목록(단일 출처).
 * - PLACES의 실제 지명 위치(하도종달·오조리·우도 연안, OSM 좌표)와
 *   GBIF 관측 기록의 커널 밀도 봉우리에서 뽑은 관측 밀집 지대 2곳으로 구성한다.
 * - 지도 라벨·범례 목록·파형이 같은 목록을 쓴다.
 */
export interface HabitatSite {
  infoId: string;
  name: string;
  sub?: string;
  x: number;
  z: number;
  /** OSM 등 공개 좌표 기반 위치인지, GBIF 관측 기록 밀집 지대인지 */
  basis: 'place' | 'observed';
  /** 관측 밀집 지대의 반경 2.5km 내 GBIF 기록 수 */
  records?: number;
  /** 표시용 영향권 반경(km) */
  radiusKm?: number;
}

export const HABITAT_SITES: HabitatSite[] = [
  ...PLACES.filter((p) => p.kind === 'habitat').map((p) => ({
    infoId: `habitat:${p.id === 'udo-coast' ? 'udo' : p.id}`,
    name: p.name,
    sub: p.sub,
    x: p.x,
    z: p.z,
    basis: 'place' as const,
  })),
  ...OBSERVED_CLUSTERS.map((c) => ({
    infoId: c.infoId,
    name: c.name,
    x: c.x,
    z: c.z,
    basis: 'observed' as const,
    records: c.records,
    radiusKm: c.radiusKm,
  })),
];

export const BIRD_BASE: Record<BirdId, number> = {
  gull: 0.12,
  migrant: 0.1,
  resident: 0.3,
  raptor: 0.05,
};

/**
 * 연평균 기대 충돌률을 맞추는 기준값: 만기 10,000회당 1.3건.
 * 근거: 한국공항공사 자료(서울경제 2024-12-29 보도) 제주공항 조류충돌 발생률 0.013%(운항 편당) ≈ 만기 1만 회당 1.3건.
 *      제주일보 2026-09-29 보도(2022–2026.6 제주공항 180건)도 연 약 40건 수준으로 같은 자릿수.
 * 한계: 공항에 '보고된' 건수라 미보고 누락 가능성이 있고, 기존 제주국제공항(통제·퇴치 운영 중)의 발생률이다.
 *      신설 제2공항의 예측값이 아니라 모델의 절대 규모를 현실 자릿수에 맞추는 보정 기준으로만 사용한다.
 */
export const CALIBRATION_TARGET_PER_10K = 1.3;

/** ICAO Doc 9137 권고: 공항 반경 13km 조류 위험 관리 권역, 대부분 500ft 이하 */
export const ICAO_NOTES = {
  managementRadiusKm: 13,
  mostStrikesBelowFt: 500,
} as const;

// ─────────────────────────── 철새 이동 방향 · 사계절 구분 ───────────────────────────
/**
 * 이동 방향의 근거와 한계
 * - 방향(봄 남→북 북상, 가을 북→남 남하)은 동아시아–대양주 철새이동경로(EAAF: 시베리아·중국 북동부 등
 *   번식지 ↔ 동남아·오스트랄라시아 등 월동지)의 일반적인 이동 방향을 참고한 것이다.
 * - 제주 동쪽 해안(하도종달·성산·우도)은 이 경로의 경유·월동지 중 하나로 알려져 있다.
 * - 그러나 아래 월별 세부 문구·시기 구분과 종별 도래 지수(BIRD_SPECIES.season)는
 *   실제 조사 자료가 아니라 일반적 경향을 참고한 [가정]이다. 개체수·분포를 관측한 값이 아니다.
 * - dirZ: -1 = 북상(월드 -z, 북쪽), +1 = 남하(월드 +z, 남쪽), 0 = 뚜렷한 이동 없음(체류)
 */
export type MigrationSeasonId = 'spring' | 'summer' | 'autumn' | 'winter';
export type MigrationDirZ = -1 | 0 | 1;

export interface MigrationSeason {
  id: MigrationSeasonId;
  label: string;
  /** 1월=0 기준 월 인덱스 */
  months: number[];
  monthText: string;
  /** 이동 방향 화살표(화면 표시용) */
  arrow: string;
  dirZ: MigrationDirZ;
  dirText: string;
  desc: string;
  color: string;
}

export const MIGRATION_SEASONS: MigrationSeason[] = [
  {
    id: 'spring',
    label: '봄 북상',
    months: [2, 3, 4],
    monthText: '3–5월',
    arrow: '↑',
    dirZ: -1,
    dirText: '남→북',
    desc: '남쪽 월동지에서 북쪽 번식지로 북상하는 시기',
    color: '#5eead4',
  },
  {
    id: 'summer',
    label: '여름 체류',
    months: [5, 6],
    monthText: '6–7월',
    arrow: '●',
    dirZ: 0,
    dirText: '체류',
    desc: '이동 철새는 적고 텃새·여름새가 번식·체류하는 시기',
    color: '#a3e635',
  },
  {
    id: 'autumn',
    label: '가을 남하',
    months: [7, 8, 9, 10],
    monthText: '8–11월',
    arrow: '↓',
    dirZ: 1,
    dirText: '북→남',
    desc: '북쪽 번식지에서 남쪽 월동지로 남하하는 시기',
    color: '#fbbf24',
  },
  {
    id: 'winter',
    label: '겨울 월동',
    months: [11, 0, 1],
    monthText: '12–2월',
    arrow: '●',
    dirZ: 0,
    dirText: '체류',
    desc: '월동 갈매기·오리류가 연안과 항포구에 머무는 시기',
    color: '#93c5fd',
  },
];

export interface MigrationMonth {
  seasonId: MigrationSeasonId;
  seasonLabel: string;
  /** 예: "10월 가을 남하 정점" */
  monthLabel: string;
  dirZ: MigrationDirZ;
  dirText: string;
  note: string;
  color: string;
}

const MIGRATION_NOTES: { label: string; note: string }[] = [
  { label: '겨울 월동', note: '월동 갈매기·오리류가 연안과 항포구에 머무는 시기' },
  { label: '겨울 월동 말', note: '월동 조류가 머물다가 봄 이동을 준비하는 시기' },
  { label: '봄 북상 시작', note: '남쪽 월동지에서 북쪽 번식지로 북상하는 철새가 하도종달·성산에 들르기 시작하는 시기' },
  { label: '봄 북상 정점', note: '도요·물떼새가 남→북으로 북상하며 하도종달·성산 연안에 일시에 크게 늘어나는 시기' },
  { label: '봄 북상 후반', note: '늦게 북상하는 철새가 남아 있는 시기' },
  { label: '여름 번식·체류', note: '이동 철새는 줄고 텃새·여름새가 번식하는 시기' },
  { label: '여름 번식·체류', note: '여름새·텃새가 번식지 주변에서 활동하는 시기' },
  { label: '가을 남하 시작', note: '번식지를 떠난 철새가 북→남으로 남하하기 시작하는 시기' },
  { label: '가을 남하 정점', note: '남하하는 도요·물떼새가 하도종달·성산 연안에 크게 모이는 시기' },
  { label: '가을 남하 정점', note: '남하 철새와 월동 오리류가 겹치며 연안·저습지가 붐비는 시기' },
  { label: '가을 남하 마무리', note: '남하가 마무리되고 월동 조류가 합류하는 시기' },
  { label: '겨울 월동', note: '월동 갈매기·오리류가 연안과 항포구에 머무는 시기' },
];

export const MIGRATION_MONTHS: MigrationMonth[] = MIGRATION_NOTES.map((n, m) => {
  const season = MIGRATION_SEASONS.find((s) => s.months.includes(m))!;
  return {
    seasonId: season.id,
    seasonLabel: season.label,
    monthLabel: `${m + 1}월 ${n.label}`,
    dirZ: season.dirZ,
    dirText: season.dirText,
    note: n.note,
    color: season.color,
  };
});

export function migrationOf(monthIdx: number): MigrationMonth {
  return MIGRATION_MONTHS[((monthIdx % 12) + 12) % 12];
}

export function migrationSeasonOf(monthIdx: number): MigrationSeason {
  const m = ((monthIdx % 12) + 12) % 12;
  return MIGRATION_SEASONS.find((s) => s.months.includes(m)) ?? MIGRATION_SEASONS[0];
}
