/**
 * 숨골(빗물이 용암동굴로 스며드는 지하 배수구) · 침수 모식 모델 데이터.
 *
 * [보도] 예정지 일대에서 주민·환경단체 조사로 숨골 69곳(2019, 전략환경영향평가 초안은 8곳),
 *        이후 KBS(2023)는 "예정지에서 발견된 숨골 150여 개와 저류지 5곳"이 사라질 수 있다고 보도.
 *        온평천(약 2km)이 예정부지 안에 있어 침수 때 배수로 역할을 한다는 보도.
 * [모식] 아래 숨골 14곳의 위치, 온평천 선형, 침수 구역(저지대)·유출 계수는 실제 측량·수문 조사가 아닌
 *        시뮬레이션용 가정이다. 실제 숨골 분포(150여 곳)를 14개 대표점으로 축약했다.
 */

export interface SumgolPoint {
  id: string;
  x: number;
  z: number;
  /** 공항 사업부지(둘레) 안에 있어 공항 건설 시 매몰되는 위치인지 */
  inside: boolean;
  note: string;
  /** 지도에 라벨을 표시할 대표 숨골만 */
  label?: string;
}

export const SUMGGOL_POINTS: SumgolPoint[] = [
  // 부지 안 — 공항 건설 시 매몰(10곳)
  { id: 's01', x: 0.35, z: -1.55, inside: true, note: '활주로 북측 시설 예정지 (모식)' },
  { id: 's02', x: -0.25, z: -1.25, inside: true, note: '활주로 북측 끝 부지 (모식)' },
  { id: 's03', x: 0.45, z: -0.65, inside: true, note: '활주로 동측 부지 (모식)' },
  { id: 's04', x: -0.45, z: -0.3, inside: true, note: '활주로 서측 부지 (모식)', label: '숨골(부지 내)' },
  { id: 's05', x: 0.1, z: 0.15, inside: true, note: '활주로·계류장 사이 부지 (모식)' },
  { id: 's06', x: 0.42, z: 0.7, inside: true, note: '여객청사 남측 부지 (모식)' },
  { id: 's07', x: -0.35, z: 0.95, inside: true, note: '부지 남서쪽 (모식)' },
  { id: 's08', x: 0.25, z: 1.35, inside: true, note: '활주로 남측 부지 (모식)' },
  { id: 's09', x: -0.2, z: 1.8, inside: true, note: '부지 남단 (모식)' },
  { id: 's10', x: 0.4, z: 1.95, inside: true, note: '부지 남단 동측 (모식)' },
  // 부지 밖 — 유지(4곳)
  { id: 's11', x: 1.25, z: -0.1, inside: false, note: '혼인지(신방굴) 인근 약 100m — 보도된 위치를 참고한 모식 배치', label: '숨골(혼인지 인근)' },
  { id: 's12', x: 0.95, z: 0.95, inside: false, note: '부지 동측 밭 (모식)' },
  { id: 's13', x: 0.9, z: 2.65, inside: false, note: '부지 남동쪽 저지대 (모식)' },
  { id: 's14', x: -1.05, z: 0.45, inside: false, note: '부지 서측 (모식)' },
];

/** [모식] 온평천 선형: 부지 안을 지나 동쪽 바다로 흐르는 것으로 그린 배수로 (실제 하천 선형 아님) */
export const ONPYEONG_STREAM: [number, number][] = [
  [0.75, -2.9],
  [0.6, -2.15],
  [0.35, -1.25],
  [0.25, -0.35],
  [0.55, 0.25],
  [1.25, 0.6],
  [2.1, 0.78],
  [2.95, 0.92],
];

/** [가정] 침수 물이 고이는 저지대(그릇) 구역 — 실제 배수 분구가 아닌 모식 구역 */
export interface FloodZoneDef {
  id: string;
  name: string;
  x: number;
  z: number;
  radiusKm: number;
  /** 전체 유출량 중 이 구역에 고이는 비율 */
  weight: number;
}

export const FLOOD_ZONES: FloodZoneDef[] = [
  { id: 'onpyeong', name: '온평리 일대', x: 1.6, z: 0.45, radiusKm: 1.15, weight: 0.45 },
  { id: 'sinsan', name: '신산리 일대', x: -0.45, z: 3.0, radiusKm: 1.1, weight: 0.3 },
  { id: 'susan', name: '수산리 남부', x: 0.85, z: -2.45, radiusKm: 0.95, weight: 0.25 },
];

export const FLOOD_ASSUMPTIONS = {
  /** 부지 포장·정지 면의 유출계수 (0~1) */
  footprintRunoff: 0.7,
  /** [가정] 서쪽 고지·오름에서 부지 쪽 저지대로 모인다고 보는 유효 유출 면적(km²) */
  upstreamEffectiveKm2: 1.2,
  /** 침수 구역 경계 밖으로는 물이 빠지지 않는다고 보는 '그릇' 가정 */
  note: '부지와 서쪽 고지에 내린 빗물이 온평리·신산리·수산리 남부 저지대에 고인다고 가정한 bathtub(그릇) 모델입니다.',
} as const;

export const SUMGGOL_FACTS = {
  eiaCount: 8,
  survey2019: 69,
  reported2023: 150,
  reservoirs: 5,
  streamKm: 2,
} as const;
