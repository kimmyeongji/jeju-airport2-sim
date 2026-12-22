/**
 * 버드스트라이크 위험 모델(프로토타입).
 *
 *  기대 충돌 수 λ(비행 1회) = ∫ ρ(종, x, z, 고도, 월, 시각) · σ_eff · ds
 *  ρ = 공간밀도(종별 핫스폿 + 서식지 반응) × 연직분포(Gamma) × 계절지수 × 일중지수 × H(종별 공기 기둥 개체수)
 *
 *  - 절대 규모는 "연평균 만기 10,000회당 4.0건"(가정)에 맞춰 K로 보정한다.
 *  - 몬테카를로(포아송)로 90% 구간을 제시한다.
 *  - 계절 도래 지수(season)는 GBIF 실제 관측 기록(성산읍 일대, src/data/birdObservations.ts)의 월별 기록 수를
 *    종군별로 정규화한 상대 지수다(관측 노력 편향 포함).
 *  - 공간밀도(핫스폿)·개체수·일중 활동·충돌 단면적은 실제 조사 자료가 아닌 합성 [가정]이다.
 */
import {
  BIRD_BASE,
  BIRD_BY_ID,
  BIRD_HOTSPOTS,
  BIRD_SPECIES,
  BirdId,
  CALIBRATION_TARGET_PER_10K,
} from '../data/birds';
import { OREUMS, SITE } from '../data/site';
import { clamp, mulberry32, smoothstep } from './noise';
import { EXTENT, World, coastDistKm, footprintSDF, sampleHeight } from './terrain';

export const BGRID = 96;
const BDX = (EXTENT * 2) / BGRID;

export type BirdFields = Record<BirdId, Float32Array>;
export type OpId = 'arr19' | 'dep01' | 'arr01' | 'dep19';

export const OPS: { id: OpId; label: string; side: 'north' | 'south'; kind: 'arr' | 'dep' }[] = [
  { id: 'arr19', label: '북측 접근 · 활주로 19 착륙', side: 'north', kind: 'arr' },
  { id: 'dep01', label: '북측 출발 · 활주로 01 이륙', side: 'north', kind: 'dep' },
  { id: 'arr01', label: '남측 접근 · 활주로 01 착륙', side: 'south', kind: 'arr' },
  { id: 'dep19', label: '남측 출발 · 활주로 19 이륙', side: 'south', kind: 'dep' },
];

export const RISK_DS = 0.025; // km

const fieldsCache = new Map<string, BirdFields>();

function gauss(dx: number, dz: number, sx: number, sz: number): number {
  return Math.exp(-0.5 * ((dx / sx) * (dx / sx) + (dz / sz) * (dz / sz)));
}

/** 오름 절취 집합에 따른 종별 공간 밀도장(상대값) 생성 */
export function buildBirdFields(cutIds: string[]): BirdFields {
  const cutSet = new Set(cutIds);
  const fields = {} as BirdFields;
  for (const s of BIRD_SPECIES) fields[s.id] = new Float32Array(BGRID * BGRID);

  for (let iz = 0; iz < BGRID; iz++) {
    const z = -EXTENT + (iz + 0.5) * BDX;
    for (let ix = 0; ix < BGRID; ix++) {
      const x = -EXTENT + (ix + 0.5) * BDX;
      const idx = ix + iz * BGRID;
      const d = coastDistKm(x, z); // 해안선까지 부호 있는 거리(km): 육지 +, 바다 −
      const land = smoothstep(-0.08, 0.35, d);
      const sdf = footprintSDF(x, z);
      const inFrac = 1 - smoothstep(-0.08, 0.04, sdf); // 부지 내부일수록 1
      const coastProx = Math.exp(-Math.pow(d / 1.9, 2));

      for (const sp of BIRD_SPECIES) {
        let v = BIRD_BASE[sp.id];
        for (const h of BIRD_HOTSPOTS[sp.id]) {
          v += h.amp * gauss(x - h.x, z - h.z, h.sx, h.sz);
        }

        if (sp.id === 'resident') {
          // 공항 초지 유인: 부지 경계 바로 밖 고리에서 높고, 부지 안은 통제로 50% 감소
          v += 0.62 * Math.exp(-Math.pow(Math.max(sdf, 0) / 0.45, 2));
          // 절취된 오름 정상부(평탄해진 초지) 유인
          OREUMS.forEach((o) => {
            if (!cutSet.has(o.id)) return;
            v += 0.55 * gauss(x - o.x, z - o.z, 0.55 * o.radius, 0.55 * o.radius);
          });
          v *= land * (1 - 0.5 * inFrac);
        } else if (sp.id === 'migrant') {
          // 절취 오름 초지도 이동성 조류의 휴식지로 일부 이용
          OREUMS.forEach((o) => {
            if (!cutSet.has(o.id)) return;
            v += 0.2 * gauss(x - o.x, z - o.z, 0.5 * o.radius, 0.5 * o.radius);
          });
          v *= land * (1 - 0.5 * inFrac);
        } else if (sp.id === 'gull') {
          v *= coastProx * (1 - 0.4 * inFrac);
        } else {
          // 맹금류: 절취되지 않은 오름 정상부·능선을 이용, 절취되면 이용도 급감
          OREUMS.forEach((o) => {
            const f = gauss(x - o.x, z - o.z, 0.55 * o.radius, 0.55 * o.radius);
            v += (cutSet.has(o.id) ? 0.12 : 1.0) * f;
          });
        }
        fields[sp.id][idx] = clamp(v, 0, 1.6);
      }
    }
  }
  return fields;
}

export function getBirdFields(cutIds: string[]): BirdFields {
  const key = [...cutIds].sort().join('|');
  let f = fieldsCache.get(key);
  if (!f) {
    f = buildBirdFields(cutIds);
    fieldsCache.set(key, f);
  }
  return f;
}

export function sampleField(field: Float32Array, x: number, z: number): number {
  const fx = clamp((x + EXTENT) / BDX - 0.5, 0, BGRID - 1 - 1e-6);
  const fz = clamp((z + EXTENT) / BDX - 0.5, 0, BGRID - 1 - 1e-6);
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const tx = fx - ix;
  const tz = fz - iz;
  const i = ix + iz * BGRID;
  const a = field[i];
  const b = field[i + 1];
  const c = field[i + BGRID];
  const d = field[i + BGRID + 1];
  return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
}

/** Gamma(shape=2, scale=mu) 연직분포, 1/m 단위로 정규화 */
export function altPdf(id: BirdId, aglM: number): number {
  const sp = BIRD_BY_ID[id];
  const mu = sp.altitudeMu;
  const a = clamp(aglM, 0, sp.altitudeMaxM);
  const raw = (a / (mu * mu)) * Math.exp(-a / mu);
  const x = sp.altitudeMaxM / mu;
  const norm = 1 - Math.exp(-x) * (1 + x);
  return raw / norm;
}

const diurnalTable: Record<BirdId, number[]> = {} as Record<BirdId, number[]>;
for (const sp of BIRD_SPECIES) {
  const raw: number[] = [];
  for (let h = 0; h < 24; h++) {
    const daylight = smoothstep(5, 8, h) * (1 - smoothstep(17, 20, h));
    const base = sp.diurnal.night + (sp.diurnal.day - sp.diurnal.night) * daylight;
    const dawn = sp.diurnal.dawn * Math.exp(-Math.pow((h - 6.6) / 1.7, 2));
    const dusk = sp.diurnal.dusk * Math.exp(-Math.pow((h - 18.0) / 1.9, 2));
    raw.push(base + dawn + dusk);
  }
  const mean = raw.reduce((a, b) => a + b, 0) / 24;
  diurnalTable[sp.id] = raw.map((v) => v / mean);
}

/** 일중 활동 지수(24시간 평균 = 1) */
export function diurnalFactor(id: BirdId, hour: number): number {
  const table = diurnalTable[id];
  const h = ((hour % 24) + 24) % 24;
  const i0 = Math.floor(h);
  const t = h - i0;
  return table[i0] * (1 - t) + table[(i0 + 1) % 24] * t;
}

export interface CorridorPoint {
  x: number;
  z: number;
  altM: number; // 해발 고도(m)
}

/** 활주로 연장선 밖 s(km) 지점의 항공기 위치 — 단순화한 접근·출발 궤적 */
export function corridorPoint(op: OpId, s: number): CorridorPoint {
  const half = SITE.runway.halfLengthKm;
  const north = op === 'arr19' || op === 'dep01';
  const dep = op === 'dep01' || op === 'dep19';
  const z = north ? -half - s : half + s;
  const x = dep ? (north ? -0.1 : 0.1) * Math.max(0, s - 1.5) : 0.55 * smoothstep(1.0, 4.4, s);
  const climb = SITE.flight.climbGradient * 1000;
  const glide = SITE.flight.glideSlope * 1000;
  const altM = SITE.aerodromeElevationM + SITE.flight.thresholdHeightM + (dep ? climb : glide) * s;
  return { x, z, altM };
}

export function riskSampleCount(): number {
  return Math.floor(SITE.flight.corridorKm / RISK_DS) + 1;
}

const NS = riskSampleCount();

/** 보정 전 종별·운항별 기대 충돌 수(비행 1회당) */
function rawLambda(fields: BirdFields, finalH: Float32Array, monthIdx: number, hour: number) {
  const perOp: Record<OpId, { total: number; bySpecies: Record<BirdId, number> }> = {} as never;
  const speciesTotal: Record<BirdId, number> = { gull: 0, migrant: 0, resident: 0, raptor: 0 };
  let sumOps = 0;

  for (const op of OPS) {
    const bySpecies: Record<BirdId, number> = { gull: 0, migrant: 0, resident: 0, raptor: 0 };
    let total = 0;
    for (let k = 0; k < NS; k++) {
      const s = k * RISK_DS;
      const p = corridorPoint(op.id, s);
      const ground = sampleHeight(finalH, p.x, p.z);
      const agl = Math.max(5, p.altM - ground);
      for (const sp of BIRD_SPECIES) {
        const field = sampleField(fields[sp.id], p.x, p.z);
        if (field < 1e-4) continue;
        const pdfPerKm = altPdf(sp.id, agl) * 1000;
        const season = sp.season[monthIdx];
        const diur = diurnalFactor(sp.id, hour);
        const vol = field * sp.columnDensity * pdfPerKm * season * diur; // birds/km³
        const lam = vol * 1e-6 * sp.sigmaM2 * RISK_DS;
        bySpecies[sp.id] += lam;
        total += lam;
      }
    }
    perOp[op.id] = { total, bySpecies };
    for (const sp of BIRD_SPECIES) speciesTotal[sp.id] += bySpecies[sp.id] / OPS.length;
    sumOps += total;
  }
  return { perOp, mean: sumOps / OPS.length, bySpecies: speciesTotal };
}

/** 보정 계수 K: 연평균(12개월 × 24시간 × 4개 운항) 기대 충돌률을 기준값에 맞춘다 */
function meanRawLambda(fields: BirdFields, finalH: Float32Array): number {
  let sum = 0;
  let n = 0;
  for (let m = 0; m < 12; m++) {
    for (let h = 0; h < 24; h++) {
      sum += rawLambda(fields, finalH, m, h).mean;
      n++;
    }
  }
  return sum / n;
}

export function computeCalibrationK(world: World, fieldsOls: BirdFields, finalHOls: Float32Array): number {
  void world;
  const mean = meanRawLambda(fieldsOls, finalHOls);
  return CALIBRATION_TARGET_PER_10K / 1e4 / mean;
}

export interface HeatPoint {
  x: number;
  z: number;
  altM: number;
  value: number; // 0..1 (현재 분석 내 최대값 기준)
}

export interface RiskResult {
  expectedPer10k: number;
  lowPer10k: number;
  highPer10k: number;
  bySpecies: { id: BirdId; name: string; color: string; share: number; rate: number }[];
  byOp: { id: OpId; label: string; share: number; rate: number }[];
  heat: HeatPoint[];
}

export function deterministicRate(K: number, fields: BirdFields, finalH: Float32Array, monthIdx: number, hour: number): number {
  return rawLambda(fields, finalH, monthIdx, hour).mean * K * 1e4;
}

/**
 * 포아송 90% 구간(Wilson–Hilferty 근사). 비행 N=40,000회 기준 기대 충돌 수 mu에 대한 구간.
 * 표본 변동만 반영하며, 모델(가정) 불확실성은 포함하지 않는다.
 */
function poisson90(mu: number): { low: number; high: number } {
  if (mu <= 1e-9) return { low: 0, high: 0 };
  const z = 1.6449;
  const a = 1 - 1 / (9 * mu);
  const b = z / (3 * Math.sqrt(mu));
  return { low: mu * Math.pow(Math.max(0, a - b), 3), high: mu * Math.pow(a + b, 3) };
}

const SIM_FLIGHTS = 40000;

export function analyzeRisk(
  K: number,
  fields: BirdFields,
  finalH: Float32Array,
  monthIdx: number,
  hour: number,
): RiskResult {
  const raw = rawLambda(fields, finalH, monthIdx, hour);
  const expectedPer10k = raw.mean * K * 1e4;
  const mu = (expectedPer10k / 1e4) * SIM_FLIGHTS;
  const ci = poisson90(mu);

  const totalBySpecies = BIRD_SPECIES.reduce((a, sp) => a + raw.bySpecies[sp.id], 0) || 1;

  // 위험 히트 클라우드: 경로를 따라 항공기 고도 및 그 55% 고도에서의 국소 기대 충돌 밀도
  const rawHeat: HeatPoint[] = [];
  let maxVal = 0;
  const dsHeat = RISK_DS * 3;
  const step = 3;
  for (const op of OPS) {
    for (let k = 0; k < NS; k += step) {
      const s = k * RISK_DS;
      const p = corridorPoint(op.id, s);
      const ground = sampleHeight(finalH, p.x, p.z);
      for (const frac of [1.0, 0.55]) {
        const altM = ground + (p.altM - ground) * frac;
        const agl = Math.max(5, altM - ground);
        let val = 0;
        for (const sp of BIRD_SPECIES) {
          const field = sampleField(fields[sp.id], p.x, p.z);
          if (field < 1e-4) continue;
          const pdfPerKm = altPdf(sp.id, agl) * 1000;
          const vol = field * sp.columnDensity * pdfPerKm * sp.season[monthIdx] * diurnalFactor(sp.id, hour);
          val += vol * 1e-6 * sp.sigmaM2 * dsHeat;
        }
        val *= K;
        if (val > maxVal) maxVal = val;
        rawHeat.push({ x: p.x, z: p.z, altM, value: val });
      }
    }
  }
  const norm = maxVal > 0 ? maxVal : 1;
  const heat = rawHeat.map((h) => ({ ...h, value: Math.sqrt(clamp(h.value / norm, 0, 1)) })); // sqrt: 약한 신호도 보이게

  return {
    expectedPer10k,
    lowPer10k: (ci.low / SIM_FLIGHTS) * 1e4,
    highPer10k: (ci.high / SIM_FLIGHTS) * 1e4,
    bySpecies: BIRD_SPECIES.map((sp) => ({
      id: sp.id,
      name: sp.name,
      color: sp.color,
      share: raw.bySpecies[sp.id] / totalBySpecies,
      rate: (raw.bySpecies[sp.id] / totalBySpecies) * raw.mean * K * 1e4,
    })).sort((a, b) => b.share - a.share),
    byOp: OPS.map((op) => ({
      id: op.id,
      label: op.label,
      share: raw.perOp[op.id].total / (raw.mean * OPS.length),
      rate: (raw.perOp[op.id].total / OPS.length) * K * 1e4,
    })).sort((a, b) => b.rate - a.rate),
    heat,
  };
}

export { OREUMS };
