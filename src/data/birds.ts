/**
 * 조류(버드스트라이크) 모델 데이터.
 * 종·계절·시간대·열량 등은 실제 조사 자료가 아니라, 공개 문헌의 일반적 패턴을 참고해
 * 시뮬레이션용으로 합성한 [가정] 값이다.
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
  /** 월별 도래 지수 (1월~12월) */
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
    season: [1.0, 0.95, 0.8, 0.6, 0.5, 0.4, 0.4, 0.45, 0.55, 0.7, 0.85, 1.0],
    diurnal: { dawn: 0.55, dusk: 0.65, day: 0.15, night: 0.65 },
    severity: '중대',
    severityNote: '0.4~0.5kg급. 무리로 접근하면 엔진 흡입 위험이 커진다.',
    seasonNote: '겨울철(11~3월) 연안·항포구에 집중',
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
    season: [0.45, 0.4, 0.7, 1.0, 0.8, 0.3, 0.25, 0.45, 0.9, 1.0, 0.65, 0.5],
    diurnal: { dawn: 0.9, dusk: 0.75, day: 0.1, night: 0.8 },
    severity: '중대',
    severityNote: '대형 무리가 저고도로 이동. 보호종이 포함될 수 있어 사회적 민감도가 높다.',
    seasonNote: '봄(3~5월)·가을(9~11월) 이동 시기와 겨울철에 증가',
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
    season: [0.5, 0.5, 0.55, 0.65, 0.8, 0.95, 1.0, 1.0, 0.92, 0.75, 0.6, 0.52],
    diurnal: { dawn: 0.5, dusk: 0.45, day: 0.2, night: 0.85 },
    severity: '경미',
    severityNote: '소형 텃새. 단독 충돌은 대체로 경미하지만 개체 수가 많다.',
    seasonNote: '여름 번식기(6~9월)에 증가. 공항 초지·농경지에 적응',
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
    season: [0.8, 0.75, 0.8, 0.95, 0.85, 0.6, 0.55, 0.6, 0.85, 1.0, 0.9, 0.82],
    diurnal: { dawn: 0.25, dusk: 0.35, day: 0.7, night: 0.9 },
    severity: '심각',
    severityNote: '개체 수는 적지만 체중이 커 충돌 시 피해 등급이 높다. 오름 능선·정상부를 주로 이용.',
    seasonNote: '가을~겨울 이동 시기에 증가, 오름 정상부와 능선을 따라 활동',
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
    { x: 2.45, z: -7.85, sx: 0.5, sz: 0.6, amp: 0.7, infoId: 'hotspot:farm' },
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

export const BIRD_BASE: Record<BirdId, number> = {
  gull: 0.12,
  migrant: 0.1,
  resident: 0.3,
  raptor: 0.05,
};

/** 연평균 기대 충돌률을 맞추는 기준값: 만기 10,000회당 4.0건 [가정] */
export const CALIBRATION_TARGET_PER_10K = 4.0;

/** ICAO Doc 9137 권고: 공항 반경 13km 조류 위험 관리 권역, 대부분 500ft 이하 */
export const ICAO_NOTES = {
  managementRadiusKm: 13,
  mostStrikesBelowFt: 500,
} as const;
