/**
 * 실제 조류 관측 기록 기반 계절 지수 (v1.0 — 2026-12-22 조회)
 *
 * 출처: GBIF.org Occurrence API — class Aves(212) 및 종군별 분류군의 월별 기록 수
 * 공간 범위: 제주 서귀포시 성산읍 일대 (33.36–33.51°N, 126.84–126.98°E), 좌표 포함 기록
 * 전체 31,805건 (eBird Observation Dataset 등이 포함되며, eBird가 약 70%).
 *
 * 한계(중요):
 *  - 여기 값은 '관측 기록 수'(체크리스트·개체 기록)이지 실제 개체수가 아니다. 조사 노력(계절별 탐조 빈도,
 *    겨울철 수조류 동시센서스 등)의 영향을 크게 받는다.
 *  - 그래서 각 종군의 월별 기록 수를 12개월 평균 = 1이 되도록 정규화해 '상대 계절 지수'로만 사용한다.
 *  - 공간 분포(핫스폿 위치·범위·강도)와 개체수(공기 기둥 밀도), 충돌 단면적은 여전히 모식·합성 가정이다.
 *  - 이동 방향(봄 남→북 북상, 가을 북→남 남하)은 동아시아–대양주 철새이동경로(EAAF)의 일반적 방향을 참고했다.
 *
 * 종군 분류(GBIF 분류키):
 *  - 갈매기류: Laridae
 *  - 철새(도요·물떼새·오리류·백로류 등): Charadriiformes, Anseriformes, Pelecaniformes, Ciconiiformes,
 *    Gruiformes, Podicipediformes, Suliformes, Gaviiformes
 *  - 텃새·초지성: Passeriformes, Columbiformes, Galliformes, Apodiformes, Coraciiformes, Piciformes, Cuculiformes
 *  - 맹금류: Accipitriformes, Falconiformes, Strigiformes
 */
export type ObservedGroup = 'gull' | 'migrant' | 'resident' | 'raptor';

export interface GbifGroupSeries {
  /** 월별 관측 기록 수 [1월 … 12월] */
  months: number[];
  /** 12개월 합계 기록 수 */
  records: number;
  /** 월별 기록 수를 12개월 평균=1로 정규화한 상대 계절 지수 [1월 … 12월] */
  index: number[];
}

export const GBIF_OBS = {
  retrieved: '2026-12-22',
  sourceName: 'GBIF.org Occurrence API (class Aves)',
  bbox: '33.36–33.51°N, 126.84–126.98°E',
  totalRecords: 31805,
  overall: {
    records: 31805,
    months: [4603, 4047, 1679, 2632, 2413, 1253, 511, 1184, 1605, 2097, 2461, 2772],
    index: [2.03, 1.78, 0.74, 1.16, 1.06, 0.55, 0.22, 0.52, 0.71, 0.92, 1.08, 1.22],
  },
  groups: {
    gull: {"months": [378, 366, 145, 133, 71, 10, 9, 52, 54, 153, 174, 236], "records": 1781, "index": [2.55, 2.47, 0.98, 0.9, 0.48, 0.07, 0.06, 0.35, 0.36, 1.03, 1.17, 1.59]},
    migrant: {"months": [2908, 2872, 1056, 1572, 1157, 531, 214, 702, 929, 1145, 1660, 1911], "records": 16657, "index": [2.09, 2.07, 0.76, 1.13, 0.83, 0.38, 0.15, 0.51, 0.67, 0.82, 1.2, 1.38]},
    resident: {"months": [1421, 991, 565, 961, 1129, 666, 274, 441, 596, 830, 673, 727], "records": 9274, "index": [1.84, 1.28, 0.73, 1.24, 1.46, 0.86, 0.35, 0.57, 0.77, 1.07, 0.87, 0.94]},
    raptor: {"months": [271, 183, 56, 99, 92, 50, 20, 39, 75, 119, 127, 134], "records": 1265, "index": [2.57, 1.74, 0.53, 0.94, 0.87, 0.47, 0.19, 0.37, 0.71, 1.13, 1.2, 1.27]},
  } as Record<ObservedGroup, GbifGroupSeries>,
  /** 기록 수 상위 종(참고) — GBIF speciesKey 상위 8종 */
  topSpecies: [
    { sci: 'Hypsipetes amaurotis', records: 1165 },
    { sci: 'Passer montanus', records: 1040 },
    { sci: 'Ardea cinerea Linnaeus, 1758', records: 960 },
    { sci: 'Anas zonorhyncha Swinhoe, 1866', records: 884 },
    { sci: 'Streptopelia orientalis', records: 805 },
    { sci: 'Chloris sinica', records: 756 },
    { sci: 'Egretta garzetta', records: 727 },
    { sci: 'Hirundo rustica Linnaeus, 1758', records: 726 },
  ],
};

/** 종군별 실제 관측 기반 상대 계절 지수(12개월 평균 = 1) */
export function observedSeasonIndex(id: ObservedGroup): number[] {
  return GBIF_OBS.groups[id].index;
}
