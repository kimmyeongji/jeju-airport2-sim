/**
 * 지형 생성 + 장애물 제한표면(OLS) 단순화 모델 (v0.3).
 *
 * 기반 지형은 SRTM 30m 실측 고도(src/data/dem.ts, 0.003° 격자)를 24km×24km(EXTENT=12km)·
 * 260×260(약 92m) 격자로 쌍선형 보간해 만들고, 미세 기복만 소량의 노이즈로 더한다.
 * (24km 격자 바깥의 제주도 전체 지형은 SimulationScene이 src/data/jejuDem.ts로 따로 그린다.)
 * 오름 10곳과 성산일출봉은 실제 좌표에 원추를 '보정'로 얹어, 실측 DEM이 과소평가한
 * 봉우리 높이를 보도·공개 해발에 맞춘다(실측이 더 높으면 실측을 그대로 둔다).
 * 활주로 기준점(ARP)과 OLS·비행경로는 [추정/가정] 모델이다.
 */
import { DEM } from '../data/dem';
import { GEO, HORIZONTAL_SURFACE_M, LANDMARKS, OREUMS, SITE, toLatLon, toXZ } from '../data/site';
import { clamp, clamp01, fbm2 } from './noise';

export const GRID = 260; // 셀 수 (한 변)
export const VERTS = GRID + 1;
export const EXTENT = GEO.worldExtentKm; // km, 세계 반폭 (12km × 2 = 24km × 24km)
export const CELL_KM = (EXTENT * 2) / GRID; // 약 0.092 km = 92m
export const CELL_AREA_M2 = Math.pow(CELL_KM * 1000, 2);

export function gx(ix: number): number {
  return -EXTENT + ix * CELL_KM;
}
export function gz(iz: number): number {
  return -EXTENT + iz * CELL_KM;
}

/** SRTM 격자(상세 0.003°)의 생 고도(m). 바다는 0. */
function demRaw(x: number, z: number): number {
  const { lat, lon } = toLatLon(x, z);
  const fi = clamp((lat - DEM.lat0) / DEM.dLat, 0, DEM.nLat - 1 - 1e-6);
  const fj = clamp((lon - DEM.lon0) / DEM.dLon, 0, DEM.nLon - 1 - 1e-6);
  const i = Math.floor(fi);
  const j = Math.floor(fj);
  const ti = fi - i;
  const tj = fj - j;
  const k = i * DEM.nLon + j;
  const a = DEM.elev[k];
  const b = DEM.elev[k + 1];
  const c = DEM.elev[k + DEM.nLon];
  const d = DEM.elev[k + DEM.nLon + 1];
  return a + (b - a) * tj + (c - a) * ti + (a - b - c + d) * ti * tj;
}

/** 실측 DEM 기반 지형 높이(m). 바다는 -5m(수면 아래)로 둔다. (상세 24km 격자용) */
export function realElevationAt(x: number, z: number): number {
  const raw = demRaw(x, z);
  if (raw <= 0.6) return -5;
  const landness = smooth01((raw - 1.5) / 12);
  const detail = fbm2(x * 1.9 + 11, z * 1.9 + 5, 91, 3) * 1.6 + fbm2(x * 5.5 + 3, z * 5.5 + 9, 37, 2) * 0.6;
  return raw + detail * landness;
}

function smooth01(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

// ─────────────────────────── 해안 거리(조류 모델용) ───────────────────────────

const COAST_N = 65; // 0.2km 간격 격자
const COAST_DX = (EXTENT * 2) / (COAST_N - 1);
let coastTable: Float32Array | null = null;

function buildCoastTable(): Float32Array {
  const sea: [number, number][] = [];
  const land: [number, number][] = [];
  for (let i = 0; i < DEM.nLat; i++) {
    for (let j = 0; j < DEM.nLon; j++) {
      const lat = DEM.lat0 + i * DEM.dLat;
      const lon = DEM.lon0 + j * DEM.dLon;
      const p = toXZ(lat, lon);
      if (Math.abs(p.x) > EXTENT + 0.3 || Math.abs(p.z) > EXTENT + 0.3) continue;
      if (DEM.elev[i * DEM.nLon + j] <= 0.6) sea.push([p.x, p.z]);
      else land.push([p.x, p.z]);
    }
  }
  const table = new Float32Array(COAST_N * COAST_N);
  for (let iz = 0; iz < COAST_N; iz++) {
    const z = -EXTENT + iz * COAST_DX;
    for (let ix = 0; ix < COAST_N; ix++) {
      const x = -EXTENT + ix * COAST_DX;
      const isLand = demRaw(x, z) > 0.6;
      const pts = isLand ? sea : land;
      let best = 1e9;
      for (let k = 0; k < pts.length; k++) {
        const dx = pts[k][0] - x;
        const dz = pts[k][1] - z;
        const d = dx * dx + dz * dz;
        if (d < best) best = d;
      }
      const d = Math.sqrt(best);
      table[ix + iz * COAST_N] = isLand ? d : -d;
    }
  }
  return table;
}

/** 해안선까지의 부호 있는 거리(km). 육지에서 +, 바다에서 −. */
export function coastDistKm(x: number, z: number): number {
  if (!coastTable) coastTable = buildCoastTable();
  const fx = clamp((x + EXTENT) / COAST_DX, 0, COAST_N - 1 - 1e-6);
  const fz = clamp((z + EXTENT) / COAST_DX, 0, COAST_N - 1 - 1e-6);
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const tx = fx - ix;
  const tz = fz - iz;
  const i = ix + iz * COAST_N;
  const t = coastTable;
  const a = t[i];
  const b = t[i + 1];
  const c = t[i + COAST_N];
  const d = t[i + COAST_N + 1];
  return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
}

export function isLandAt(x: number, z: number): boolean {
  return demRaw(x, z) > 0.6;
}

// ─────────────────────────── 공항 부지·OLS ───────────────────────────

/** 공항 사업부지(둥근 직사각형) 내부 여부 */
export function inFootprint(x: number, z: number): boolean {
  return footprintSDF(x, z) <= 0;
}

/** 공항 사업부지까지의 부호 있는 거리(km). 음수 = 부지 내부 */
export function footprintSDF(x: number, z: number): number {
  const f = SITE.footprint;
  const cx = (f.xMin + f.xMax) / 2;
  const cz = (f.zMin + f.zMax) / 2;
  const hw = (f.xMax - f.xMin) / 2;
  const hl = (f.zMax - f.zMin) / 2;
  const r = f.cornerR;
  const qx = Math.abs(x - cx) - hw + r;
  const qz = Math.abs(z - cz) - hl + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r;
}

/**
 * 단순화한 장애물 제한표면(OLS) 허용고도(m).
 *  - 수평표면: 활주로 중심 반경 4km, 활주로 표고 + 45m = 99m
 *  - 원추표면: 4~6km, 5% 상승 (6km 밖은 1%로 완만히 연장)
 *  - 접근표면: 활주로 양 끝에서 2% 상승, 폭 15% 확장 (단순화)
 * ICAO Annex 14 개념을 참고한 모델이며, 실제 공항의 OLS와 동일하지 않다.
 */
export function olsAllowedM(x: number, z: number): number {
  const ols = SITE.ols;
  const r = Math.hypot(x, z);
  let allowed = HORIZONTAL_SURFACE_M;
  if (r > ols.horizontalRadiusKm) {
    const rr = Math.min(r, ols.conicalEndKm);
    allowed = HORIZONTAL_SURFACE_M + ols.conicalSlope * (rr - ols.horizontalRadiusKm) * 1000;
    if (r > ols.conicalEndKm) {
      allowed += 0.01 * (r - ols.conicalEndKm) * 1000;
    }
  }
  const half = SITE.runway.halfLengthKm;
  for (const s of [-z - half, z - half]) {
    if (s > 0 && s <= ols.approachLengthKm) {
      const halfW = ols.approachHalfWidthStartKm + ols.approachSpread * s;
      if (Math.abs(x) <= halfW) {
        const h = SITE.aerodromeElevationM + ols.approachSlope * s * 1000;
        allowed = Math.min(allowed, h);
      }
    }
  }
  return allowed;
}

// ─────────────────────────── 오름 형상 ───────────────────────────

/** 오름 형태 함수(정규화 전). 중심에서 바깥으로 갈수록 0으로 떨어지는 분화구 있는 원추. */
function coneField(dx: number, dz: number, R: number, crater: number, twist: number, seed: number): number {
  const r = Math.hypot(dx, dz) / R;
  if (r >= 1.02) return 0;
  const th = Math.atan2(dz, dx);
  const mod =
    1 +
    0.1 * Math.sin(2 * th + twist) +
    0.06 * Math.sin(3 * th + twist * 2.1 + 0.7) +
    0.035 * Math.sin(5 * th + twist * 0.7);
  const rr = r / mod;
  if (rr >= 1) return 0;
  const cone = Math.pow(1 - rr * rr, 2);
  const craterTerm = crater * Math.exp(-Math.pow(rr / 0.3, 2));
  const bumps = 1 + 0.06 * fbm2(dx * 11 + seed * 0.37, dz * 11 - seed * 0.21, seed, 2);
  return Math.max(0, cone * bumps - craterTerm);
}

export interface World {
  origH: Float32Array; // m, 공항 조성 전(실측 DEM + 오름 보정) 지형
  flatH: Float32Array; // m, 오름 보정 전 실측 기반 지형(바다 포함)
  owner: Int8Array; // 이 정점이 속한 오름 권역 인덱스(-1 = 없음)
  ownerRelief: Float32Array; // m, 보정 원추가 더한 높이
  oreumReliefVolumeM3: number[]; // 오름별 보정 원추의 체적
  oreumDomains: Uint16Array; // 정점별 소속 오름 비트마스크(권역은 서로 겹치지 않음)
  oreumPeakOrig: number[]; // 오름별 원래 정상 해발(모델)
  oreumPeakXZ: [number, number][]; // 오름별 최고점 위치
  oreumPeakVertex: number[]; // 오름별 최고점 정점 인덱스
}

/**
 * 원추형 보정 지형을 target에 더한다. value는 함수 최대값이 되도록 정규화된다.
 * 반환값: 정점별 더한 높이 배열.
 */
function addCone(
  target: Float32Array,
  cx: number,
  cz: number,
  R: number,
  crater: number,
  twist: number,
  seed: number,
  value: number,
): Float32Array {
  const added = new Float32Array(VERTS * VERTS);
  if (value <= 0.01) return added;
  const Rmax = R * 1.1;
  const ix0 = Math.max(0, Math.floor((cx - Rmax + EXTENT) / CELL_KM));
  const ix1 = Math.min(GRID, Math.ceil((cx + Rmax + EXTENT) / CELL_KM));
  const iz0 = Math.max(0, Math.floor((cz - Rmax + EXTENT) / CELL_KM));
  const iz1 = Math.min(GRID, Math.ceil((cz + Rmax + EXTENT) / CELL_KM));
  let maxF = 0;
  for (let iz = iz0; iz <= iz1; iz++) {
    for (let ix = ix0; ix <= ix1; ix++) {
      const f = coneField(gx(ix) - cx, gz(iz) - cz, R, crater, twist, seed);
      if (f > maxF) maxF = f;
    }
  }
  if (maxF <= 0) return added;
  const scale = value / maxF;
  for (let iz = iz0; iz <= iz1; iz++) {
    for (let ix = ix0; ix <= ix1; ix++) {
      const i = ix + iz * VERTS;
      const f = coneField(gx(ix) - cx, gz(iz) - cz, R, crater, twist, seed);
      if (f <= 0) continue;
      added[i] = f * scale;
      target[i] += added[i];
    }
  }
  return added;
}

/** 가장 가까운 오름(정규화 없이 유클리드 거리) — 권역을 서로 겹치지 않게 나누기 위한 것 */
function nearestOreum(x: number, z: number): number {
  let best = -1;
  let bd = Infinity;
  for (let k = 0; k < OREUMS.length; k++) {
    const dx = x - OREUMS[k].x;
    const dz = z - OREUMS[k].z;
    const d = dx * dx + dz * dz;
    if (d < bd) {
      bd = d;
      best = k;
    }
  }
  return best;
}

export function buildWorld(): World {
  const n = VERTS * VERTS;
  const flatH = new Float32Array(n);
  const origH = new Float32Array(n);
  const owner = new Int8Array(n).fill(-1);
  const ownerRelief = new Float32Array(n);
  const oreumDomains = new Uint16Array(n);

  // 1) 실측 DEM 기반 지형
  for (let iz = 0; iz < VERTS; iz++) {
    const z = gz(iz);
    for (let ix = 0; ix < VERTS; ix++) {
      flatH[ix + iz * VERTS] = realElevationAt(gx(ix), z);
    }
  }
  origH.set(flatH);

  // 2) 절취 대상 오름 10곳: 실제 좌표에 보정 원추를 얹는다
  const oreumReliefVolumeM3: number[] = [];
  const peakVertices: number[] = [];

  OREUMS.forEach((o, oi) => {
    const b0 = sampleHeight(flatH, o.x, o.z);
    const relief = Math.max(0, o.peak - b0);
    const added = addCone(origH, o.x, o.z, o.radius, o.crater, o.twist, o.seed, relief);
    const R = o.radius * 1.1;
    const ix0 = Math.max(0, Math.floor((o.x - R + EXTENT) / CELL_KM));
    const ix1 = Math.min(GRID, Math.ceil((o.x + R + EXTENT) / CELL_KM));
    const iz0 = Math.max(0, Math.floor((o.z - R + EXTENT) / CELL_KM));
    const iz1 = Math.min(GRID, Math.ceil((o.z + R + EXTENT) / CELL_KM));

    // (a) 실측 지형이 목표 해발보다 낮으면 보정 원추를 비례 확대해 목표 해발에 맞춘다
    let maxAdded = 0;
    let peakH = -Infinity;
    let peakIdx = 0;
    for (let iz = iz0; iz <= iz1; iz++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const i = ix + iz * VERTS;
        if (added[i] > maxAdded) maxAdded = added[i];
        if (origH[i] > peakH) {
          peakH = origH[i];
          peakIdx = i;
        }
      }
    }
    const delta = o.peak - peakH;
    if (delta > 1e-3 && maxAdded > 1e-6) {
      for (let iz = iz0; iz <= iz1; iz++) {
        for (let ix = ix0; ix <= ix1; ix++) {
          const i = ix + iz * VERTS;
          if (added[i] <= 0) continue;
          const extra = (added[i] / maxAdded) * delta;
          added[i] += extra;
          origH[i] += extra;
        }
      }
    }

    // (b) 보정 원추 체적과 소유권(형태 함수 기준)
    let vol = 0;
    for (let iz = iz0; iz <= iz1; iz++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const i = ix + iz * VERTS;
        if (added[i] > 0) vol += added[i] * CELL_AREA_M2;
        const infl = coneField(gx(ix) - o.x, gz(iz) - o.z, o.radius, o.crater, o.twist, o.seed);
        if (infl > 0.02 && added[i] > ownerRelief[i]) ownerRelief[i] = added[i];
      }
    }
    oreumReliefVolumeM3.push(vol);
    peakVertices.push(peakIdx);
  });

  // 3) 랜드마크: 성산일출봉 (실측 DEM 봉우리를 공개 해발에 맞춰 보정)
  for (const lm of LANDMARKS) {
    const cur = sampleHeight(origH, lm.x, lm.z);
    addCone(origH, lm.x, lm.z, lm.radius, lm.crater, lm.twist, lm.seed, Math.max(0, lm.heightM - cur));
  }

  // 4) 각 오름의 'OLS 초과 지형 권역': 정상부에서 연결된, 허용고도를 넘는 지형을
  //    가장 가까운 오름 기준으로 분할해 BFS로 묶는다(오름 반경의 2.3배 이내, 서로 겹치지 않음).
  OREUMS.forEach((o, oi) => {
    const bit = 1 << oi;
    const maxR = Math.max(0.85, 2.3 * o.radius); // 오름 자체의 정상부 권역만 포함(서쪽 고지 전체를 먹지 않도록)
    const seed = peakVertices[oi];
    const seedX = gx(seed % VERTS);
    const seedZ = gz(Math.floor(seed / VERTS));
    const stack: number[] = [];
    const tryClaim = (i: number, x: number, z: number): void => {
      if (oreumDomains[i] & bit) return;
      if (oreumDomains[i] !== 0) return; // 이미 다른 오름 권역
      if (inFootprint(x, z)) return;
      if (Math.hypot(x - o.x, z - o.z) > maxR) return;
      if (origH[i] <= olsAllowedM(x, z) + 0.25) return;
      if (nearestOreum(x, z) !== oi) return;
      oreumDomains[i] |= bit;
      stack.push(i);
    };
    tryClaim(seed, seedX, seedZ);
    // 정상 정점이 이미 다른 권역이거나 부지 안이면, 오름 중심에서 가장 가까운 정점을 씨앗으로
    if (stack.length === 0) {
      const ix = Math.round((o.x + EXTENT) / CELL_KM);
      const iz = Math.round((o.z + EXTENT) / CELL_KM);
      tryClaim(ix + iz * VERTS, gx(ix), gz(iz));
    }
    while (stack.length) {
      const i = stack.pop()!;
      const ix = i % VERTS;
      const iz = Math.floor(i / VERTS);
      if (ix > 0) tryClaim(i - 1, gx(ix - 1), gz(iz));
      if (ix < GRID) tryClaim(i + 1, gx(ix + 1), gz(iz));
      if (iz > 0) tryClaim(i - VERTS, gx(ix), gz(iz - 1));
      if (iz < GRID) tryClaim(i + VERTS, gx(ix), gz(iz + 1));
    }
  });

  // 5) 권역 기준 소유권 부여. 정상 해발·최고점은 보정 원추를 포함한 오름 반경 내 최고 정점(peakVertices) 기준.
  for (let i = 0; i < n; i++) {
    const bits = oreumDomains[i];
    if (!bits) continue;
    let k = 0;
    while (!(bits & (1 << k))) k++;
    owner[i] = k;
  }
  const oreumPeakOrig: number[] = peakVertices.map((v) => origH[v]);
  const oreumPeakVertex: number[] = peakVertices.slice();
  const oreumPeakXZ: [number, number][] = oreumPeakVertex.map((v) => [gx(v % VERTS), gz(Math.floor(v / VERTS))]);

  return {
    origH,
    flatH,
    owner,
    ownerRelief,
    oreumReliefVolumeM3,
    oreumDomains,
    oreumPeakOrig,
    oreumPeakXZ,
    oreumPeakVertex,
  };
}

/** 격자 배열을 임의의 (x,z)에서 쌍선형 보간 */
export function sampleHeight(grid: Float32Array, x: number, z: number): number {
  const fx = clamp((x + EXTENT) / CELL_KM, 0, GRID - 1 - 1e-6);
  const fz = clamp((z + EXTENT) / CELL_KM, 0, GRID - 1 - 1e-6);
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const tx = fx - ix;
  const tz = fz - iz;
  const i = ix + iz * VERTS;
  const a = grid[i];
  const b = grid[i + 1];
  const c = grid[i + VERTS];
  const d = grid[i + VERTS + 1];
  return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
}

export { clamp };
