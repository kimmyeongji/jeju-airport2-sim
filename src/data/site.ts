/**
 * 사이트·오름·공항 기본 데이터 (v0.2 — 실제 지형·좌표 기반).
 *
 * 값의 성격을 구분해서 표기한다.
 *  - [실측] SRTM 30m 지형(OpenTopoData 경유)과 OpenStreetMap 좌표(Nominatim 조회)
 *  - [보도] 언론 보도로 확인된 값 (KBS 2024-09-09, 한겨레 2019, 헤드라인제주 2015)
 *  - [계획] 기본계획·공개 자료에서 알려진 값 (활주로 01/19, 3,200m×45m, 해발 54m, 부지 약 5.5㎢)
 *  - [추정] 시뮬레이션을 위한 모델 가정(활주로 기준점 위치, 일부 오름 위치·해발, OLS 등)
 *
 * 지형은 SRTM 실측 고도를 상세 24km×24km(0.003° 격자, src/data/dem.ts)와 제주 전도 96km×96km
 * (0.01° 격자, src/data/jejuDem.ts)로 재샘플링한 것이고, 오름 7곳·마을·혼인지·성산일출봉·우도는 OSM 좌표를 사용한다.
 * 다만 활주로 기준점(ARP)은 공개 보도와 지명 위치로 역산한 [추정] 좌표이며,
 * 일부 오름(후곡악·유건에오름)은 위치를 확정하지 못해 인근 실재 구릉에 모식 배치했다.
 */

export type ScenarioKey = 'none' | 'ols' | 'custom';
export type PresetKey = 'none' | 'ols';

/** 월드 좌표계: ARP(추정)를 원점으로 1 unit = 1 km, x = 동쪽 +, z = 남쪽 + */
export const GEO = {
  lat: 33.415, // [추정] 활주로 기준점(ARP) 위도 — 보도·OSM 지명으로 역산
  lon: 126.8785, // [추정] ARP 경도
  kmPerDegLat: 110.57,
  kmPerDegLon: 92.85,
  worldExtentKm: 12, // 상세 월드 반폭: 24km × 24km (성산일출봉·우도·하도종달 철새도래지 포함)
  approxLatLon: '33.415°N, 126.8785°E 부근 (추정)',
} as const;

export function toXZ(lat: number, lon: number): { x: number; z: number } {
  return { x: (lon - GEO.lon) * GEO.kmPerDegLon, z: -(lat - GEO.lat) * GEO.kmPerDegLat };
}

export function toLatLon(x: number, z: number): { lat: number; lon: number } {
  return { lat: GEO.lat - z / GEO.kmPerDegLat, lon: GEO.lon + x / GEO.kmPerDegLon };
}

export type LocationBasis = 'osm' | 'dem' | 'estimated';

export interface OreumDef {
  id: string;
  name: string;
  lat: number;
  lon: number;
  x: number; // km, 동쪽 + (활주로 중심선 기준)
  z: number; // km, 남쪽 +
  locationBasis: LocationBasis; // OSM 좌표 / DEM 봉우리에서 추정 / 위치 미확인·모식 배치
  radius: number; // km, [가정] 오름 기저 반경
  /** [보도] KDI 예비타당성조사·한겨레 보도에서 제시된 절취 필요 깊이(m) */
  reportedCut: number;
  /** [보도] 해발고도가 보도된 경우 */
  reportedPeak?: number;
  /** 모델 정상부 목표 해발고도(m). 실측 DEM이 더 높으면 실측값이 우선한다. */
  peak: number;
  crater: number;
  twist: number;
  seed: number;
  note: string;
}

const oreum = (
  d: Omit<OreumDef, 'x' | 'z'>,
): OreumDef => ({ ...d, ...toXZ(d.lat, d.lon) });

export const SITE = {
  title: '제주 제2공항',
  location: '제주특별자치도 서귀포시 성산읍 온평리·신산리·난산리·수산리·고성리 일원',
  approxLatLon: GEO.approxLatLon,
  runway: {
    designator: '01/19',
    lengthM: 3200,
    widthM: 45,
    // [추정] 활주로 중심선은 화면에서 남북(z축)과 나란하게 두었다. 실제 도면 좌표가 아님.
    halfLengthKm: 1.6,
  },
  aerodromeElevationM: 54, // [계획]
  siteAreaKm2: 5.51, // [계획] 약 551만㎡
  footprint: {
    xMin: -0.7,
    xMax: 0.65,
    zMin: -2.15,
    zMax: 2.15,
    cornerR: 0.35,
  },
  /** [가정] 단순화한 장애물 제한표면(OLS) 모델 */
  ols: {
    horizontalRadiusKm: 4.0,
    horizontalHeightM: 45, // 활주로 표고 + 45m = 99m
    conicalSlope: 0.05,
    conicalEndKm: 6.0,
    approachSlope: 0.02,
    approachLengthKm: 3.6,
    approachHalfWidthStartKm: 0.15,
    approachSpread: 0.15,
  },
  /** [가정] 비행경로(접근·출발) 모델 파라미터 */
  flight: {
    corridorKm: 4.4,
    thresholdHeightM: 15,
    glideSlope: 0.0524, // 3° 글라이드슬롭
    climbGradient: 0.08, // 8% 초기 상승 구배
  },
} as const;

export const HORIZONTAL_SURFACE_M = SITE.aerodromeElevationM + SITE.ols.horizontalHeightM; // 99m

/**
 * KDI 용역에서 절취가 거론된 오름 10곳.
 * 좌표: 7곳은 OpenStreetMap(natural=peak) 노드(ODbL), 낭끼오름·통오름·독자봉은 SRTM DEM에서 확인한 봉우리,
 * 후곡악·유건에오름은 위치를 확정하지 못해 인근 실재 구릉에 모식 배치([추정]).
 */
export const OREUMS: OreumDef[] = [
  oreum({
    id: 'eunwol',
    name: '은월봉',
    lat: 33.46912,
    lon: 126.8556,
    locationBasis: 'osm',
    radius: 0.5,
    reportedCut: 40,
    peak: HORIZONTAL_SURFACE_M + 40,
    crater: 0.1,
    twist: 0.4,
    seed: 11,
    note: 'OSM 좌표(33.4691, 126.8556). KDI 용역에서 절취 40m가 제시됐다. 활주로 기준점에서 약 6.3km 떨어져 있어 단순화한 OLS 모델(수평 4km·원추 6km) 권역 밖이므로 이 모델에서는 영향 없음으로 계산된다. 정상부 해발은 보도되지 않아 목표값을 99m+40m로 두었다.',
  }),
  oreum({
    id: 'daewang',
    name: '대왕산',
    lat: 33.45646,
    lon: 126.87267,
    locationBasis: 'osm',
    radius: 0.6,
    reportedCut: 55,
    peak: HORIZONTAL_SURFACE_M + 55,
    crater: 0.12,
    twist: 1.7,
    seed: 23,
    note: 'OSM 좌표(33.4565, 126.8727). 절취 55m 제시. 활주로 기준점에서 약 4.6km 북쪽으로 원추표면 권역에 걸친다. 정상부 해발은 보도되지 않아 목표값을 99m+55m로 두었다.',
  }),
  oreum({
    id: 'nangkki',
    name: '낭끼오름',
    lat: 33.4134,
    lon: 126.8476,
    locationBasis: 'dem',
    radius: 0.58,
    reportedCut: 90,
    reportedPeak: 185,
    peak: 185,
    crater: 0.16,
    twist: 2.6,
    seed: 37,
    note: '해발 185m로 보도된 큰 오름. SRTM 실측 지형에서도 이 일대에서 가장 높은 봉우리(약 180m)로 확인되어 이 위치를 낭끼오름으로 보았다. 정상부 약 절반(90m)을 깎아야 한다고 보도됐다.',
  }),
  oreum({
    id: 'hugok',
    name: '후곡악',
    lat: 33.405,
    lon: 126.846,
    locationBasis: 'estimated',
    radius: 0.42,
    reportedCut: 50,
    peak: HORIZONTAL_SURFACE_M + 50,
    crater: 0.14,
    twist: 0.9,
    seed: 41,
    note: '절취 50m 제시. 공개 지도에서 위치를 확인하지 못해, 항공사진·DEM에서 확인되는 인근 실재 구릉(약 129m)에 모식적으로 배치했다. 해발도 99m+50m로 가정한 값이다.',
  }),
  oreum({
    id: 'yugeon',
    name: '유건에오름',
    lat: 33.4046,
    lon: 126.8556,
    locationBasis: 'estimated',
    radius: 0.5,
    reportedCut: 95,
    peak: HORIZONTAL_SURFACE_M + 95,
    crater: 0.13,
    twist: 3.3,
    seed: 53,
    note: '절취 95m 제시. 공개 지도에서 위치를 확인하지 못해, DEM에서 확인되는 인근 실재 구릉(약 115m)에 모식적으로 배치했다. 해발은 99m+95m로 가정한 값이다.',
  }),
  oreum({
    id: 'nasiri',
    name: '나시리오름',
    lat: 33.41458,
    lon: 126.83397,
    locationBasis: 'osm',
    radius: 0.45,
    reportedCut: 45,
    peak: HORIZONTAL_SURFACE_M + 45,
    crater: 0.15,
    twist: 4.1,
    seed: 61,
    note: 'OSM 좌표(33.4146, 126.8340). 절취 45m 제시. 활주로 기준점에서 약 4.1km 서쪽으로 원추표면 권역에 걸친다. 실측 DEM 봉우리(약 152m)가 목표값(144m)보다 높아, 모델에서는 실측 지형을 그대로 둔다.',
  }),
  oreum({
    id: 'moguri',
    name: '모구리오름',
    lat: 33.40903,
    lon: 126.82866,
    locationBasis: 'osm',
    radius: 0.55,
    reportedCut: 100,
    peak: HORIZONTAL_SURFACE_M + 100,
    crater: 0.17,
    twist: 5.0,
    seed: 71,
    note: 'OSM 좌표(33.4090, 126.8287). 절취 100m 제시(10곳 중 최대). 활주로 기준점에서 약 4.7km 서쪽으로 원추표면 권역에 걸친다. 정상부 해발은 보도되지 않아 목표값을 99m+100m로 두었다.',
  }),
  oreum({
    id: 'tong',
    name: '통오름',
    lat: 33.3934,
    lon: 126.856,
    locationBasis: 'dem',
    radius: 0.46,
    reportedCut: 45,
    peak: HORIZONTAL_SURFACE_M + 45,
    crater: 0.14,
    twist: 5.7,
    seed: 83,
    note: 'OSM 통오름 노드(33.3922, 126.8531) 인근에서 SRTM DEM 봉우리(약 137m)가 확인되어 그 위치를 사용했다. 절취 45m 제시. 해발은 99m+45m로 가정한 값이다.',
  }),
  oreum({
    id: 'daesusan',
    name: '대수산봉',
    lat: 33.4395,
    lon: 126.9015,
    locationBasis: 'osm',
    radius: 0.46,
    reportedCut: 40,
    reportedPeak: 137,
    peak: 137,
    crater: 0.15,
    twist: 1.1,
    seed: 97,
    note: 'OSM 좌표(33.4395, 126.9015)로, 수산리 동쪽 해안 가까이에 있다. 해발 137m 보도. 정상부 약 1/3(40m) 절취가 제시됐고, 2025년 환경영향평가 협의회에서 용역진이 "절취하지 않겠다"고 답한 것으로 보도되기도 했다.',
  }),
  oreum({
    id: 'dokja',
    name: '독자봉',
    lat: 33.3878,
    lon: 126.8536,
    locationBasis: 'dem',
    radius: 0.42,
    reportedCut: 60,
    peak: HORIZONTAL_SURFACE_M + 60,
    crater: 0.14,
    twist: 2.0,
    seed: 103,
    note: 'OSM 독자봉 노드(33.3880, 126.8536)와 일치하는 SRTM DEM 봉우리(약 148m) 위치를 사용했다. 절취 60m 제시. 해발은 99m+60m로 가정한 값이다.',
  }),
];

/** 풍경용 랜드마크: 성산일출봉 (실제 OSM 좌표, 높이는 보도·공개자료 기준으로 DEM 봉우리를 보정) */
export const LANDMARKS = [
  {
    id: 'seongsan',
    name: '성산일출봉',
    lat: 33.45889,
    lon: 126.94082,
    ...toXZ(33.45889, 126.94082),
    radius: 0.42,
    heightM: 182,
    crater: 0.2,
    twist: 0.6,
    seed: 201,
    note: 'OSM 좌표(33.4589, 126.9408). SRTM 격자에서는 봉우리가 과소 평가되어, 공개된 해발(약 182m)에 맞춰 원추를 보정했다.',
  },
  {
    id: 'udo',
    name: '우도',
    lat: 33.4985,
    lon: 126.96,
    ...toXZ(33.4985, 126.96),
    radius: 0.85,
    heightM: 86, // 우도 최고점(약 86m) — 공개 지형정보 기준
    crater: 0.06,
    twist: 1.4,
    seed: 211,
    note: '성산일출봉 동쪽 바다의 섬. OSM 우도 중심 좌표(33.5073, 126.9550)는 해안 가장자리라, SRTM DEM에서 섬으로 확인되는 중심(약 33.4985, 126.960)에 위치를 잡고 최고점(약 86m)을 보정했다.',
  },
] as const;

/** 라벨로 표시할 실제 장소 (OSM 좌표). kind: habitat = 철새 서식지 라벨 */
export const PLACES: { id: string; name: string; sub?: string; kind: 'place' | 'habitat'; lat: number; lon: number; x: number; z: number }[] = [
  { id: 'honinji', name: '혼인지', kind: 'place', lat: 33.4155, lon: 126.89427, ...toXZ(33.4155, 126.89427) },
  {
    id: 'hado',
    name: '하도종달 철새도래지',
    sub: '철새 서식지 · 예정지 북쪽 약 10km',
    kind: 'habitat',
    lat: 33.503,
    lon: 126.907,
    ...toXZ(33.503, 126.907),
  },
  {
    id: 'ojo',
    name: '오조리 철새도래지',
    sub: '철새 서식지 · 성산일출봉 서쪽 오조천 하구',
    kind: 'habitat',
    lat: 33.4678,
    lon: 126.9258,
    ...toXZ(33.4678, 126.9258),
  },
  {
    id: 'udo-coast',
    name: '우도 연안 서식지',
    sub: '철새·갈매기 서식지',
    kind: 'habitat',
    lat: 33.5005,
    lon: 126.948,
    ...toXZ(33.5005, 126.948),
  },
];

/**
 * 제주 전도(개요) 모드용 실제 지명 좌표 (OSM/Nominatim, 2026-12-22 조회)
 * lat/lon은 실측, 전도 3D 모형의 x/z는 별도 투영으로 계산한다.
 */
export const JEJU_ISLAND = {
  center: { lat: 33.38, lon: 126.55 },
  kmPerDegLat: 110.6,
  kmPerDegLon: 92.96,
  sites: [
    {
      id: 'jeju-airport',
      name: '제주국제공항',
      sub: '기존 공항 · 제주시',
      lat: 33.50707,
      lon: 126.49164,
      color: '#38bdf8',
      desc: '제주시 도심 서쪽의 기존 공항. 활주로 07/25·13/31. 제2공항 예정지에서 서쪽으로 직선 약 37km 떨어져 있다.',
    },
    {
      id: 'airport2',
      name: '제2공항 예정지',
      sub: '성산읍 온평리·신산리 일원',
      lat: 33.415,
      lon: 126.8785,
      color: '#fb7185',
      desc: '성산읍 온평리·신산리·난산리·수산리·고성리 일원. 활주로 01/19 3,200m, 표고 54m 계획. 오른쪽 아래 버튼으로 상세 시뮬레이션을 열 수 있다.',
      detail: true,
    },
    {
      id: 'seongsan',
      name: '성산일출봉',
      sub: '해발 약 182m · 세계자연유산',
      lat: 33.45889,
      lon: 126.94082,
      color: '#fbbf24',
      desc: '약 5,000년 전 수중 분화로 형성된 응회구. 예정지에서 북동쪽으로 약 7.5km. 우도는 그 동쪽 바다에 있다.',
    },
    {
      id: 'udo',
      name: '우도',
      sub: '성산 동쪽 바다의 섬',
      lat: 33.4985,
      lon: 126.96,
      color: '#a3e635',
      desc: '성산일출봉 동쪽 약 3.8km의 섬. 최고점은 약 86m. 겨울철 갈매기·철새가 연안을 이용한다.',
    },
    {
      id: 'hado',
      name: '하도종달 철새도래지',
      sub: '구좌읍 하도리~종달리 연안',
      lat: 33.506,
      lon: 126.917,
      color: '#5eead4',
      desc: '제2공항 예정지 북쪽 해안 약 10km. 도요·물떼새와 월동 오리류 등 철새가 머무는 연안 습지·농경지대다. 상세 모드에서 이곳과 주변 서식지에 머무는 새들을 볼 수 있다.',
    },
    {
      id: 'ojo',
      name: '오조리 철새도래지',
      sub: '성산읍 오조리 · 오조천 하구',
      lat: 33.4678,
      lon: 126.9258,
      color: '#2dd4bf',
      desc: '성산읍 오조리 오조천 하구(한도교 일대)의 철새 도래지. 하도리·성산과 함께 제주 동부 해안의 월동·경유 철새 서식지로 알려져 있다. 좌표는 오조천 하구 부근의 대표 지점이며 공식 보호구역 경계는 아니다.',
    },
    {
      id: 'hallasan',
      name: '한라산',
      sub: '해발 1,947m',
      lat: 33.36143,
      lon: 126.52942,
      color: '#c4b5fd',
      desc: '제주도 중앙의 화산. 제2공항 예정지는 한라산 동쪽 사면 끝, 성산 쪽 해안 가까이에 있다.',
    },
    {
      id: 'jeju-city',
      name: '제주시',
      sub: '제주도 북부 도심',
      lat: 33.49983,
      lon: 126.53139,
      color: '#94a3b8',
      desc: '제주도 북부의 도심. 기존 제주국제공항이 바로 서쪽에 있다.',
    },
    {
      id: 'seogwipo',
      name: '서귀포시',
      sub: '제주도 남부 도심',
      lat: 33.25285,
      lon: 126.56103,
      color: '#94a3b8',
      desc: '제주도 남부의 도심. 한라산 남쪽에 있다.',
    },
  ],
} as const;

export type JejuSite = (typeof JEJU_ISLAND.sites)[number];

/** 마을 중심 좌표 (OSM/Nominatim, 참고용) */
export const VILLAGES = [
  { name: '온평리', lat: 33.41012, lon: 126.89731, ...toXZ(33.41012, 126.89731) },
  { name: '신산리', lat: 33.38453, lon: 126.87316, ...toXZ(33.38453, 126.87316) },
  { name: '난산리', lat: 33.40468, lon: 126.86119, ...toXZ(33.40468, 126.86119) },
  { name: '수산리', lat: 33.44305, lon: 126.86478, ...toXZ(33.44305, 126.86478) },
  { name: '고성리', lat: 33.44933, lon: 126.90831, ...toXZ(33.44933, 126.90831) },
] as const;

export const SOURCES = [
  {
    label: 'OpenTopoData — SRTM 30m (NASA/USGS, OpenTopoData 경유)',
    note: '상세 24km×24km 영역(33.300–33.530°N, 126.740–127.016°E)을 0.003° 격자(7,254점)로, 제주 전도 96km×96km(33.04–33.60°N, 126.1–127.0°E)를 0.01° 격자(5,187점)로 조회해 지형 고도로 사용. 2026-12-22 조회.',
    url: 'https://www.opentopodata.org/datasets/srtm/',
  },
  {
    label: 'OpenStreetMap / Nominatim (ODbL 1.0)',
    note: '오름 7곳(은월봉·대왕산·대수산봉·모구리오름·나시리오름·독자봉·통오름) natural=peak 좌표, 마을 중심, 혼인지·온평초·성산일출봉 좌표. 낭끼오름·통오름·독자봉은 SRTM DEM 봉우리로 보정.',
    url: 'https://www.openstreetmap.org/',
  },
  {
    label: 'KBS 뉴스 (2024-09-09) «2공항 기본계획안 보니…사유지 76%·오름 등 27곳 저촉»',
    note: '기본계획 고시 기준. 수평 저촉 오름 13곳(대수산봉·독자봉·통오름 등), 반경 4km 내 저촉 14곳(모구리오름·나시리오름 등). KDI 용역에서는 오름 10개, 40~100m 절취가 제시됐다고 보도. 국토부는 "비행경로를 지정하지 않으면 절취하지 않아도 된다"고 설명.',
    url: 'https://news.kbs.co.kr/news/view.do?ncd=8055187',
  },
  {
    label: '한겨레 (2019) «[심층르포] 제주 역사상 최대 토목공사가 오고 있다»',
    note: '은월봉 40m, 대왕산 55m, 낭끼오름 90m, 후곡악 50m, 유건에오름 95m, 나시리오름 45m, 모구리오름 100m, 통오름 45m, 대수산봉 40m, 독자봉 60m. 대수산봉 해발 137m, 낭끼오름 해발 185m.',
    url: 'https://www.hani.co.kr/arti/society/society_general/884226.html',
  },
  {
    label: '헤드라인제주 (2015-11-13) «제주 제2공항 속도전…활주로 위치는? 출입로는 어디?»',
    note: '활주로가 공항 부지 서쪽 끝에 남북으로 놓이고, 북쪽 끝은 수산리, 남쪽 끝은 난산리·신산리에 닿으며, 출입로는 혼인지와 온평초 사잇길로 예상된다는 보도. ARP 추정의 근거로 사용.',
    url: 'https://www.headlinejeju.co.kr/news/articleView.html?idxno=257319',
  },
  {
    label: 'KBS 뉴스 (2025-06-19) «제2공항 환경영향평가협의회 재개…철새 도래지 등 현장 확인»',
    note: '환경영향평가 협의회에서 대수산봉 절취 여부 질문에 용역진이 절취하지 않겠다고 답했다는 보도.',
    url: 'https://news.kbs.co.kr/news/view.do?ncd=8282899',
  },
  {
    label: 'KBS 뉴스 (2019-08-20) «<2공항 속보> 예정지에서 숨골 69곳 발견…전략환경영향평가 부실 입증»',
    note: '주민·환경단체가 한 달 동안 직접 조사한 결과 예정지 일대에서 숨골 69곳(전략환경영향평가 초안은 8곳)과 동굴 입구 추정지 5곳을 확인했다는 보도. 숨골은 "용암동굴 천장에 구멍이 생기면서 빗물이 지하로 흘러드는 입구"이며, 혼인지(신방굴)와 100여 m 거리의 숨골도 언급됨.',
    url: 'https://news.kbs.co.kr/news/view.do?ncd=4266219',
  },
  {
    label: 'KBS 뉴스 (2023-04-12) «“침수피해 가중…저감대책 철저히”»',
    note: '전략환경영향평가 전문가 자문의견서: 성산읍은 제주에서 강우량이 가장 많고, 공항 개발로 빗물 흡수 면적이 사라져 태풍·집중호우 때 넘치는 물이 크게 증가할 것으로 진단. 2017년 7월 시간당 50mm 폭우로 침수, 수산리·난산리 자연재해위험지구 지정, 예정부지 내 2km 길이 온평천이 사라질 수 있음, 예정부지에서 발견된 숨골 150여 개와 저류지 5곳이 사라질 것을 고려해야 한다는 보도.',
    url: 'https://news.kbs.co.kr/news/view.do?ncd=7649784',
  },
  {
    label: '나무위키 «제주 제2공항» (교차 확인용)',
    note: '활주로 01/19 3,200m×45m, 해발 54m, 부지 약 551만㎡, KDI 용역의 오름 10곳 절취 언급, 조류 충돌 논란.',
    url: 'https://namu.wiki/w/제주%20제2%EA%B3%B5%ED%95%AD',
  },
  {
    label: 'ICAO Doc 9137 (Airport Services Manual, Part 3 — Bird Control) · ICAO Annex 14',
    note: '공항 반경 13km 조류 위험 관리 권역 권고, 조류충돌 대부분이 지표 500ft 이하에서 발생. 장애물 제한표면(OLS)은 ICAO Annex 14 개념을 단순화.',
  },
  {
    label: 'GBIF.org Occurrence API — class Aves 관측 기록 (계절 v0.10 · 공간 v0.12)',
    note: '계절: 성산읍 일대(33.36–33.51°N, 126.84–126.98°E) 좌표 포함 조류 기록 31,805건(2026-12-22 조회, eBird 약 70%)의 월별 기록 수를 12개월 평균=1로 정규화. 공간: 상세 24×24km 권역(33.306–33.525°N, 126.748–127.009°E) 2010–2026년 좌표 기록 32,432건 중 불확실도 5km 초과·종군 미분류를 뺀 31,849건(2026-12-23 조회)을 0.25km 격자 가우시안 커널(σ=1km)로 합산해 육지 평균=1 상대 밀도로 사용. 2010–2022년 격자에서 2023–2026년 기록 위치 밀도가 격자 평균의 12.3–21.5배(시간 분할 검증). 개체수가 아닌 관측 기록 수이므로 탐조 노력 편향이 있음.',
    url: 'https://www.gbif.org/',
  },
  {
    label: '한국공항공사 조류충돌 발생률 자료 (보도 인용, v0.14)',
    note: '서울경제 2024-12-29(한국공항공사→이연희 의원실 자료): 제주공항 조류충돌 발생률 0.013%(2019–2024.8 운항 편당) ≈ 만기 1만 회당 1.3건. 제주일보 2026-09-29: 2022–2026.6 제주공항 180건. 공항에 보고된 건수 기준이라 미보고 누락 가능성이 있고 기존 제주국제공항(통제·퇴치 운영)의 값. 버드스트라이크 절대 규모 보정 K값의 기준으로만 사용.',
    url: 'https://www.sedaily.com/article/14001166',
  },
  {
    label: 'ESA WorldCover 2021 v200 (10m) — 경작지(class 40) · CC BY 4.0 (v0.10)',
    note: 'AWS 공개 COG 타일 ESA_WorldCover_10m_2021_v200_N33E126_Map 에서 상세 월드(24×24km) 영역을 읽어 100m 격자로 집계. 모델 부지 경계(5.68㎢, 단순화 경계) 안의 경작지 1.35㎢(23.8%)를 "사라질 농지"로 표시하고 OSM 리 경계로 배분. 2021년 위성 분류이며 실제 지적·작물·휴경과 다를 수 있음.',
    url: 'https://esa-worldcover.org/',
  },
  {
    label: 'OpenStreetMap / Nominatim — 성산읍 11개 리 행정경계 (ODbL 1.0, v0.10)',
    note: '온평리·신산리·난산리·수산리·고성리·오조리·성산리·삼달리·신천리·신풍리·시흥리의 리 중심 좌표와 행정경계(relation)를 Nominatim polygon_geojson으로 조회해 리별 농지 배분과 지도 라벨에 사용. OSM landuse에는 부지 내부 농지 매핑이 거의 없었음(0㎢).',
    url: 'https://www.openstreetmap.org/',
  },
] as const;
