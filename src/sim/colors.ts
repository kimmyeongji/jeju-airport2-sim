import { clamp, clamp01, mixHex, rampHex, srgbToLinear } from './noise';

/** 해발(m)에 따른 자연 지형 색상 팔레트 */
const ELEV_STOPS: [number, string][] = [
  [0, '#d2c39b'],
  [10, '#a9b487'],
  [28, '#83a56c'],
  [50, '#6c9864'],
  [80, '#6f9263'],
  [115, '#8a9470'],
  [155, '#978d78'],
  [200, '#a39a8c'],
];

export function naturalRgb(elevM: number): [number, number, number] {
  if (elevM <= ELEV_STOPS[0][0]) return hexToRgb(ELEV_STOPS[0][1]);
  for (let i = 0; i < ELEV_STOPS.length - 1; i++) {
    const [e0, c0] = ELEV_STOPS[i];
    const [e1, c1] = ELEV_STOPS[i + 1];
    if (elevM <= e1) return mixHex(c0, c1, (elevM - e0) / (e1 - e0));
  }
  return hexToRgb(ELEV_STOPS[ELEV_STOPS.length - 1][1]);
}

function hexToRgb(hex: string): [number, number, number] {
  const p = parseInt(hex.slice(1), 16);
  return [((p >> 16) & 255) / 255, ((p >> 8) & 255) / 255, (p & 255) / 255];
}

const CUT_RAMP = ['#ffd27a', '#ffa14f', '#ff5a3c', '#ff2d55'];
const FILL_COLOR = '#38bdf8';

/**
 * 지형 정점 색상.
 * @param elevM 최종 해발고도(m)
 * @param cutM 절취 깊이(m)
 * @param fillM 성토 깊이(m)
 * @param showCut 절취/성토 색상 표시 여부
 */
export function terrainVertexColor(
  elevM: number,
  cutM: number,
  fillM: number,
  showCut: boolean,
  olsExcessM = 0,
): [number, number, number] {
  let rgb = naturalRgb(elevM);
  if (showCut) {
    if (cutM > 0.3) {
      // 얕은 부지 정지(수 m)는 옅게, 오름 정상부 절취(수십 m)는 진하게
      const a = clamp01((cutM - 0.3) / 9) * 0.92;
      const depthT = clamp01(Math.sqrt(Math.max(0, cutM) / 70));
      const cc = rampHex(CUT_RAMP, depthT);
      rgb = [rgb[0] + (cc[0] - rgb[0]) * a, rgb[1] + (cc[1] - rgb[1]) * a, rgb[2] + (cc[2] - rgb[2]) * a];
    } else if (fillM > 0.3) {
      const a = clamp01((fillM - 0.3) / 6) * 0.78;
      const fc = hexToRgb(FILL_COLOR);
      rgb = [rgb[0] + (fc[0] - rgb[0]) * a, rgb[1] + (fc[1] - rgb[1]) * a, rgb[2] + (fc[2] - rgb[2]) * a];
    } else if (olsExcessM > 1) {
      // 깎지 않고 남아 있는 OLS 초과 지형(미절취 오름·기타 지형)은 호박색으로
      const a = clamp01((olsExcessM - 1) / 25) * 0.3;
      const oc = hexToRgb('#f59e0b');
      rgb = [rgb[0] + (oc[0] - rgb[0]) * a, rgb[1] + (oc[1] - rgb[1]) * a, rgb[2] + (oc[2] - rgb[2]) * a];
    }
  }
  // 정점 색상은 선형 공간으로 넘긴다
  return [srgbToLinear(rgb[0]), srgbToLinear(rgb[1]), srgbToLinear(rgb[2])];
}

/** 위험 히트 색상(0..1) */
const HEAT_RAMP = ['#22d3ee', '#a3e635', '#fde047', '#fb923c', '#ef4444', '#ff2d7a'];
export function heatRgb(t: number): [number, number, number] {
  return rampHex(HEAT_RAMP, clamp(t, 0, 1));
}

/** 위험 히트 hex 문자열 */
export function heatHex(t: number): string {
  const [r, g, b] = heatRgb(t);
  return `rgb(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)})`;
}

/** 오름 상태별 색상 */
export const STATUS_COLOR = {
  cut: '#ff4d6d',
  obstacle: '#f59e0b',
  clear: '#34d399',
} as const;
