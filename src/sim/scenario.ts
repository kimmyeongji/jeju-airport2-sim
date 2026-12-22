/**
 * 절취 시나리오 계산 (v0.2).
 *
 *  - 공항 부지(둥근 직사각형)는 설계고도 54m로 정지: cut = max(orig−54, 0), fill = max(54−orig, 0)
 *  - 부지 밖의 '명명된 오름 권역'(정상부에서 연결된 OLS 초과 지형, 형제 오름과는 최근접 기준으로 분할)은
 *    절취 대상으로 선택되면 OLS 허용고도까지 정상부를 깎는다.
 *  - 명명된 10개 오름 권역에 속하지 않는 실측 지형(서쪽 고지 등)이 OLS를 넘는 면적은
 *    '기타 지형'으로 따로 집계하며 깎지 않는다.
 */
import { OREUMS, SITE } from '../data/site';
import { CELL_AREA_M2, CELL_KM, VERTS, World, gx, gz, inFootprint, olsAllowedM } from './terrain';

export type OreumStatus = 'cut' | 'obstacle' | 'clear';

export interface OreumStat {
  id: string;
  name: string;
  cut: boolean;
  cutDepthM: number; // 모델 계산 절취 깊이(권역 내 최대)
  reportedCutM: number; // 보도된 절취 필요 깊이
  reportedPeakM?: number;
  modelPeakM: number; // 절취 전 모델 정상 해발(실측 DEM + 보정)
  finalPeakM: number; // 절취 후(또는 미절취 시) 권역 내 최고 해발
  cutVolumeM3: number;
  potentialAboveOlsM3: number; // 권역에서 OLS까지 제거 가능한 체적
  removedPct: number; // 정상부 제거율 = 절취 깊이 / 원 정상 해발 × 100
  remainingObstacleM: number; // 남아 있는 OLS 초과 높이
  obstacleXZ: [number, number] | null;
  status: OreumStatus;
}

export interface ScenarioResult {
  cutKey: string;
  cutCount: number;
  cutIds: string[];
  finalH: Float32Array; // m, 시나리오 후 지형
  cutH: Float32Array; // m, 절취 깊이
  fillH: Float32Array; // m, 성토 깊이
  totalCutM3: number;
  totalFillM3: number;
  footprintCutM3: number;
  footprintFillM3: number;
  oreumCutM3: number;
  stats: OreumStat[];
  obstacleCount: number; // OLS를 넘고 있는 '명명된 오름' 수
  maxRemainingObstacleM: number;
  violationAreaKm2: number; // OLS를 넘는 비(非)부지 면적 전체(명명 오름 + 기타 지형)
  otherViolationAreaKm2: number; // 그중 명명된 오름 권역에 속하지 않는 기타 지형 면적
}

const cache = new Map<string, ScenarioResult>();

export function cutKeyOf(cutIds: string[]): string {
  return [...cutIds].sort().join('|');
}

export function getScenario(world: World, cutIds: string[]): ScenarioResult {
  const key = cutKeyOf(cutIds);
  const hit = cache.get(key);
  if (hit) return hit;

  const cutSet = new Set(cutIds);
  const cutMaskByOreum = OREUMS.map((o) => cutSet.has(o.id));
  const n = VERTS * VERTS;
  const finalH = new Float32Array(n);
  const cutH = new Float32Array(n);
  const fillH = new Float32Array(n);

  const oreumCutVol = new Float64Array(OREUMS.length);
  const oreumPotential = new Float64Array(OREUMS.length);
  const oreumObstacle = new Float64Array(OREUMS.length);
  const oreumObstacleIdx = new Int32Array(OREUMS.length).fill(-1);

  let fpCut = 0;
  let fpFill = 0;
  let oreumCutTotal = 0;
  let violationCells = 0;
  let otherViolationCells = 0;

  const ae = SITE.aerodromeElevationM;
  const dom = world.oreumDomains;

  for (let iz = 0; iz < VERTS; iz++) {
    const z = gz(iz);
    for (let ix = 0; ix < VERTS; ix++) {
      const i = ix + iz * VERTS;
      const x = gx(ix);
      const orig = world.origH[i];
      let f = orig;
      let cut = 0;
      let fill = 0;
      const inFp = inFootprint(x, z);
      const allow = olsAllowedM(x, z);
      const bits = dom[i];

      if (inFp) {
        if (orig > ae) {
          cut = orig - ae;
          f = ae;
          fpCut += cut * CELL_AREA_M2;
        } else if (orig < ae) {
          fill = ae - orig;
          f = ae;
          fpFill += fill * CELL_AREA_M2;
        }
      } else {
        let oi = -1;
        if (bits !== 0) {
          oi = 0;
          while (!(bits & (1 << oi))) oi++;
          if (orig > allow) {
            oreumPotential[oi] += (orig - allow) * CELL_AREA_M2;
            if (cutMaskByOreum[oi]) {
              cut = orig - allow;
              f = allow;
            }
          }
        }
        if (f > allow + 1.0) {
          violationCells++;
          if (bits === 0) otherViolationCells++;
        }
        if (oi >= 0) {
          oreumCutVol[oi] += cut * CELL_AREA_M2;
          const obs = f - allow;
          if (obs > oreumObstacle[oi]) {
            oreumObstacle[oi] = obs;
            oreumObstacleIdx[oi] = i;
          }
        }
      }

      finalH[i] = f;
      cutH[i] = cut;
      fillH[i] = fill;
    }
  }

  for (let oi = 0; oi < OREUMS.length; oi++) oreumCutTotal += oreumCutVol[oi];

  const stats: OreumStat[] = OREUMS.map((o, oi) => {
    const modelPeak = world.oreumPeakOrig[oi];
    // '절취 후 정상 해발'은 원래 최고점 정점의 절취 후 높이로 정의한다(정상부가 얼마나 내려앉았는지).
    const finalPeak = finalH[world.oreumPeakVertex[oi]];
    const cutDepth = cutMaskByOreum[oi] ? Math.max(0, modelPeak - finalPeak) : 0;
    const remaining = Math.max(0, oreumObstacle[oi]);
    const status: OreumStatus = cutDepth > 1 ? 'cut' : remaining > 1 ? 'obstacle' : 'clear';
    const idx = oreumObstacleIdx[oi];
    return {
      id: o.id,
      name: o.name,
      cut: cutSet.has(o.id),
      cutDepthM: cutDepth,
      reportedCutM: o.reportedCut,
      reportedPeakM: o.reportedPeak,
      modelPeakM: modelPeak,
      finalPeakM: finalPeak,
      cutVolumeM3: oreumCutVol[oi],
      potentialAboveOlsM3: oreumPotential[oi],
      removedPct: (cutDepth / Math.max(1, modelPeak)) * 100,
      remainingObstacleM: remaining,
      obstacleXZ: idx >= 0 ? [gx(idx % VERTS), gz(Math.floor(idx / VERTS))] : null,
      status,
    };
  });

  const obstacles = stats.filter((s) => s.status === 'obstacle');
  const maxRemaining = obstacles.reduce((m, s) => Math.max(m, s.remainingObstacleM), 0);

  const res: ScenarioResult = {
    cutKey: key,
    cutCount: cutIds.length,
    cutIds: [...cutIds],
    finalH,
    cutH,
    fillH,
    totalCutM3: fpCut + oreumCutTotal,
    totalFillM3: fpFill,
    footprintCutM3: fpCut,
    footprintFillM3: fpFill,
    oreumCutM3: oreumCutTotal,
    stats,
    obstacleCount: obstacles.length,
    maxRemainingObstacleM: maxRemaining,
    violationAreaKm2: violationCells * CELL_KM * CELL_KM,
    otherViolationAreaKm2: otherViolationCells * CELL_KM * CELL_KM,
  };

  cache.set(key, res);
  return res;
}

export function formatVolume(m3: number): string {
  if (m3 >= 1e8) return `${(m3 / 1e8).toFixed(2)}억 ㎥`;
  if (m3 >= 1e4) return `${(m3 / 1e4).toFixed(0)}만 ㎥`;
  return `${m3.toFixed(0)} ㎥`;
}
