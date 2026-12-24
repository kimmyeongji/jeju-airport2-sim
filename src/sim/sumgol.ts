/**
 * 숨골·침수 모식 모델 (v0.3).
 *
 *  - 'preserve'(숨골·온평천 유지): 빗물이 숨골과 온평천으로 지하·바다로 빠져 지표 침수가 없다고 가정.
 *  - 'buried'(공항 건설로 부지 안 숨골 10곳 + 온평천 구간이 사라짐):
 *      유출량 V = 강우량(mm)/1000 × (부지 면적 × 유출계수 0.7 + 서쪽 고지 유효 유출 면적 1.2km²)
 *      → 이 물이 저지대 구역(온평리·신산리·수산리 남부)에 45/30/25%로 배분되어 bathtub 모델로 고인다고 가정.
 *      각 구역에서 물이 고이는 수위 h는 Σ max(0, h − 지형) × 셀면적 = 배분 유출량을 만족하는 값.
 *
 *  실제 수문·배수 분구·지하수위·하천 유량 자료가 아닌 [가정] 기반의 교육·소통용 모식 모델이다.
 *  국토부 전략환경영향평가(2023)는 빗물이 난산리 쪽으로 집중된다고 분석했고, 시민사회는 유역이
 *  축소됐다는 의혹을 제기했다(KBS 2023-04-11). 아래 3개 구역·배분 비율은 그 분석을 재현한 것이
 *  아니라 비교용으로 정한 모식값이므로, 난산리 방향 집중은 수치에 반영되어 있지 않다.
 */
import { FLOOD_ASSUMPTIONS, FLOOD_ZONES, SUMGGOL_POINTS, type FloodZoneDef } from '../data/sumgol';
import { CELL_AREA_M2, CELL_KM, EXTENT, GRID, World, footprintSDF, inFootprint } from './terrain';
import type { ScenarioResult } from './scenario';

export type HiddenDrainMode = 'preserve' | 'buried';

export interface FloodZoneResult {
  id: string;
  name: string;
  x: number;
  z: number;
  radiusKm: number;
  weight: number;
  /** 물이 고인 수위(해발 m). 침수가 없으면 null */
  levelM: number | null;
  /** 구역 내 최저 지형 해발(m) */
  minM: number;
  maxDepthM: number;
  floodedAreaKm2: number;
  volumeM3: number;
}

export interface SumgolResult {
  mode: HiddenDrainMode;
  rainfallMm: number;
  buriedCount: number;
  activeCount: number;
  runoffM3: number;
  zones: FloodZoneResult[];
  floodedAreaKm2: number;
  maxDepthM: number;
  storedM3: number;
  streamLost: boolean;
  note: string;
}

/** 셀 중심 좌표 */
function cellXZ(ix: number, iz: number): [number, number] {
  return [-EXTENT + (ix + 0.5) * CELL_KM, -EXTENT + (iz + 0.5) * CELL_KM];
}

function footprintAreaKm2(): number {
  let n = 0;
  for (let iz = 0; iz < GRID; iz++) {
    const z = -EXTENT + (iz + 0.5) * CELL_KM;
    for (let ix = 0; ix < GRID; ix++) {
      const x = -EXTENT + (ix + 0.5) * CELL_KM;
      if (inFootprint(x, z)) n++;
    }
  }
  return n * CELL_KM * CELL_KM;
}

let cachedFootprintArea: number | null = null;

export function simulateSumgol(
  world: World,
  scenario: ScenarioResult,
  mode: HiddenDrainMode,
  rainfallMm: number,
): SumgolResult {
  void world;
  if (cachedFootprintArea == null) cachedFootprintArea = footprintAreaKm2();
  const footprintKm2 = cachedFootprintArea;
  const effAreaKm2 = footprintKm2 * FLOOD_ASSUMPTIONS.footprintRunoff + FLOOD_ASSUMPTIONS.upstreamEffectiveKm2;
  const runoffM3 = (rainfallMm / 1000) * effAreaKm2 * 1e6;

  const buried = SUMGGOL_POINTS.filter((p) => p.inside);
  const zones: FloodZoneResult[] = [];
  let floodedAreaKm2 = 0;
  let maxDepthM = 0;
  let storedM3 = 0;
  const finalH = scenario.finalH;

  for (const def of FLOOD_ZONES) {
    const base = bathymetry(def, finalH);
    const res: FloodZoneResult = {
      id: def.id,
      name: def.name,
      x: def.x,
      z: def.z,
      radiusKm: def.radiusKm,
      weight: def.weight,
      levelM: null,
      minM: base.minH,
      maxDepthM: 0,
      floodedAreaKm2: 0,
      volumeM3: 0,
    };
    if (mode === 'buried' && base.count > 0) {
      const target = runoffM3 * def.weight;
      // 지형이 낮은 셀부터 물을 채운다
      let cum = 0;
      let level = base.minH;
      let wetCells = 0;
      for (let i = 0; i < base.count; i++) {
        const h = base.heights[i];
        const add = (h - level) * wetCells * CELL_AREA_M2; // 다음 셀 높이까지 수위를 올리는 데 필요한 양
        if (cum + add >= target) {
          const remain = target - cum;
          level = wetCells > 0 ? level + remain / (wetCells * CELL_AREA_M2) : h;
          cum = target;
          break;
        }
        cum += add;
        level = h;
        wetCells++;
        if (wetCells > base.count) break;
      }
      // 수위보다 낮은 셀 수를 다시 세어 침수 면적 산출
      let wet = 0;
      for (let i = 0; i < base.count; i++) if (base.heights[i] < level) wet++;
      res.levelM = level;
      res.maxDepthM = Math.max(0, level - base.minH);
      res.floodedAreaKm2 = wet * CELL_KM * CELL_KM;
      res.volumeM3 = cum;
      floodedAreaKm2 += res.floodedAreaKm2;
      maxDepthM = Math.max(maxDepthM, res.maxDepthM);
      storedM3 += cum;
    }
    zones.push(res);
  }

  return {
    mode,
    rainfallMm,
    buriedCount: buried.length,
    activeCount: SUMGGOL_POINTS.length - buried.length,
    runoffM3,
    zones,
    floodedAreaKm2,
    maxDepthM,
    storedM3,
    streamLost: mode === 'buried',
    note:
      mode === 'preserve'
        ? '숨골과 온평천이 빗물을 지하·바다로 배수한다고 가정 → 지표 침수 없음(모식).'
        : `부지 안 숨골 ${buried.length}곳과 온평천 구간이 사라져, 빗물 ${(runoffM3 / 1e4).toFixed(0)}만 ㎥가 저지대에 고인다고 가정.`,
  };
}

/** 구역 안 육지 셀(부지 밖)의 지형 높이를 오름차순으로 정리 */
function bathymetry(def: FloodZoneDef, finalH: Float32Array): { heights: Float32Array; count: number; minH: number } {
  const x0 = Math.max(0, Math.floor((def.x - def.radiusKm + EXTENT) / CELL_KM));
  const x1 = Math.min(GRID - 1, Math.ceil((def.x + def.radiusKm + EXTENT) / CELL_KM));
  const z0 = Math.max(0, Math.floor((def.z - def.radiusKm + EXTENT) / CELL_KM));
  const z1 = Math.min(GRID - 1, Math.ceil((def.z + def.radiusKm + EXTENT) / CELL_KM));
  const VERTS = GRID + 1;
  const hs: number[] = [];
  for (let iz = z0; iz <= z1; iz++) {
    for (let ix = x0; ix <= x1; ix++) {
      const [cx, cz] = cellXZ(ix, iz);
      const dx = cx - def.x;
      const dz = cz - def.z;
      if (dx * dx + dz * dz > def.radiusKm * def.radiusKm) continue;
      if (inFootprint(cx, cz) || footprintSDF(cx, cz) < 0.05) continue;
      const i = ix + iz * VERTS;
      const h = (finalH[i] + finalH[i + 1] + finalH[i + VERTS] + finalH[i + VERTS + 1]) / 4;
      if (h < 12) continue; // 바다·해안 저지대(12m 미만)는 바다로 빠진다고 보고 침수 구역에서 제외
      hs.push(h);
    }
  }
  hs.sort((a, b) => a - b);
  return { heights: Float32Array.from(hs), count: hs.length, minH: hs.length ? hs[0] : 0 };
}
