/**
 * Three.js 시뮬레이션 씬.
 * React는 상태만 넘기고, 실제 지형·공항·오름·비행경로·조류·위험 히트맵 렌더링은 이 클래스가 맡는다.
 * 월드 좌표: 1 unit = 1 km (x 동쪽 +, z 남쪽 +), y는 고도(m) × 0.001 × 수직과장(exag).
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { BIRD_SPECIES, BIRD_BY_ID, HABITAT_SITES, type BirdId } from '../data/birds';
import { LANDUSE_GRID, SEONGSAN_VILLAGES } from '../data/landuse';
import { JEJU_DEM } from '../data/jejuDem';
import { JEJU_ISLAND, LANDMARKS, OREUMS, PLACES, SITE, toLatLon, toXZ } from '../data/site';
import { ONPYEONG_STREAM, SUMGGOL_POINTS } from '../data/sumgol';
import { BGRID, type BirdFields, type HeatPoint, type RiskResult } from '../sim/birds';
import type { SumgolResult } from '../sim/sumgol';
import { heatRgb, terrainVertexColor } from '../sim/colors';
import { clamp, clamp01, fbm2, mulberry32, smoothstep, srgbToLinear } from '../sim/noise';
import type { ScenarioResult } from '../sim/scenario';
import {
  CELL_KM,
  EXTENT,
  GRID,
  VERTS,
  type World,
  footprintSDF,
  gx,
  gz,
  inFootprint,
  olsAllowedM,
  realElevationAt,
  sampleHeight,
} from '../sim/terrain';

const BASE_EXAG = 3;
const BIRD_MAX = 1700;

/** 상세 모드 바깥의 제주도 전체(96km×96km) 외곽 지형 — JEJU_DEM(0.01° 격자) 사용 */
const OUTER_HALF = 48; // km
const OUTER_N = 240; // cells (0.4km) — 전도 시점에서 해안선·산지가 거칠어 보이지 않도록 촘촘히

/** 자주 다시 만드는 그룹(숨골·경보 링)에서 공유하는 지오메트리 — 매번 새로 만들지 않는다 */
const SHARED = { userData: { shared: true } };
const HAZARD_RING_GEO = Object.assign(new THREE.RingGeometry(0.9, 1.0, 40), SHARED);
const HAZARD_CORE_GEO = Object.assign(new THREE.TorusGeometry(0.1, 0.032, 8, 20), SHARED);
const SUMGOL_RING_GEO = Object.assign(new THREE.TorusGeometry(0.05, 0.013, 6, 22), SHARED);
const SUMGOL_CORE_GEO = Object.assign(new THREE.CylinderGeometry(0.02, 0.028, 0.05, 10, 1, true), SHARED);
const FLOOD_RING_GEO = Object.assign(new THREE.RingGeometry(0.93, 1.0, 48), SHARED);
/** 접촉 가능 새 주위에 퍼지는 빨간 경고 원 (v0.19) */
const BIRD_ALERT_RING_GEO = Object.assign(new THREE.RingGeometry(0.62, 1.0, 36), SHARED);
const waterGeoCache = new Map<number, THREE.CircleGeometry>();
function getWaterGeo(radiusKm: number): THREE.CircleGeometry {
  const key = Math.round(radiusKm * 1000);
  let g = waterGeoCache.get(key);
  if (!g) {
    g = Object.assign(new THREE.CircleGeometry(radiusKm * 0.97, 56), SHARED);
    waterGeoCache.set(key, g);
  }
  return g;
}

/** 그룹을 비우면서 공유하지 않은 지오메트리와 모든 머티리얼을 해제한다(장기 실행 시 누수·끊김 방지) */
function clearGroupDispose(group: THREE.Group) {
  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (!mat) return;
    if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
    else mat.dispose();
    const geo = mesh.geometry as THREE.BufferGeometry | undefined;
    if (geo && !geo.userData.shared) geo.dispose();
  });
  group.clear();
}
const ISLAND_CENTER_XZ = toXZ(JEJU_ISLAND.center.lat, JEJU_ISLAND.center.lon);
const ISLAND_MID_LIFT = 9.2; // 전도 라벨·거리 표시를 띄우는 높이(km)

/** JEJU_DEM(0.01°) 쌍선형 보간 고도(m). 범위 밖은 0. */
function jejuElevAt(x: number, z: number): number {
  const { lat, lon } = toLatLon(x, z);
  const fi = (lat - JEJU_DEM.lat0) / JEJU_DEM.dLat;
  const fj = (lon - JEJU_DEM.lon0) / JEJU_DEM.dLon;
  if (fi < 0 || fj < 0 || fi > JEJU_DEM.nLat - 1 - 1e-6 || fj > JEJU_DEM.nLon - 1 - 1e-6) return 0;
  const i = Math.floor(fi);
  const j = Math.floor(fj);
  const ti = fi - i;
  const tj = fj - j;
  const k = i * JEJU_DEM.nLon + j;
  const a = JEJU_DEM.elev[k];
  const b = JEJU_DEM.elev[k + 1];
  const c = JEJU_DEM.elev[k + JEJU_DEM.nLon];
  const d = JEJU_DEM.elev[k + JEJU_DEM.nLon + 1];
  return a + (b - a) * tj + (c - a) * ti + (a - b - c + d) * ti * tj;
}

/** 외곽 지형 격자에 원추 보정(한라산)을 더한다. IslandScene의 addConeField와 같은 방식 */
function addConeToGrid(
  grid: Float32Array,
  n: number,
  x0: number,
  z0: number,
  step: number,
  cx: number,
  cz: number,
  R: number,
  targetM: number,
  crater: number,
) {
  const ix0 = Math.max(0, Math.floor((cx - R - x0) / step));
  const ix1 = Math.min(n, Math.ceil((cx + R - x0) / step));
  const iz0 = Math.max(0, Math.floor((cz - R - z0) / step));
  const iz1 = Math.min(n, Math.ceil((cz + R - z0) / step));
  let peak = 0;
  for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) peak = Math.max(peak, grid[ix + iz * (n + 1)]);
  const relief = targetM - peak;
  if (relief <= 0.5) return;
  const f = (dx: number, dz: number) => {
    const r = Math.hypot(dx, dz) / R;
    if (r >= 1) return 0;
    const cone = Math.pow(1 - r * r, 2);
    const cr = crater * Math.exp(-Math.pow(r / 0.28, 2));
    return Math.max(0, cone - cr);
  };
  let maxF = 0;
  for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) maxF = Math.max(maxF, f(x0 + ix * step - cx, z0 + iz * step - cz));
  if (maxF <= 0) return;
  for (let iz = iz0; iz <= iz1; iz++) {
    for (let ix = ix0; ix <= ix1; ix++) {
      const v = f(x0 + ix * step - cx, z0 + iz * step - cz);
      if (v > 0) grid[ix + iz * (n + 1)] += (v / maxF) * relief;
    }
  }
}

export interface LayerState {
  cutColors: boolean;
  ghost: boolean;
  labels: boolean;
  ols: boolean;
  paths: boolean;
  heatmap: boolean;
  birds: boolean;
  hotspots: boolean;
  sumgol: boolean;
  /** 농지(WorldCover 경작지) + 계획 부지 안 '사라질 농지' + 성산읍 리 라벨 */
  landuse: boolean;
}

export interface SceneState {
  scenario: ScenarioResult;
  fields: BirdFields;
  risk: RiskResult;
  monthIdx: number;
  hour: number;
  exag: number;
  layers: LayerState;
  selectedOreum: string | null;
  hiddenDrain: SumgolResult;
  /** 침수 상승 애니메이션을 처음부터 다시 재생하기 위한 키(값이 바뀌면 재시작) */
  floodAnimKey: number;
  /** 범례 호버 시 해당 레이어만 강조 (birds: heat|hazards|birds|hotspots, flood: water|ripple|buried|keep|stream) */
  emphasize?: string | null;
  /** 오름 절취 주제가 켜져 있는지 — 꺼져 있으면 오름 라벨·장애물 마커를 표시하지 않는다 */
  showOreum: boolean;
  /** 첫 방문 시작 안내 카드가 지도 위에 떠 있는지 — 모바일에서 라벨이 카드 아래로 겹치지 않게 한다 */
  showWelcome?: boolean;
}

export type ViewPreset = 'island' | 'overview' | 'birds' | 'runway' | 'east' | 'flood' | 'oreums' | 'top' | 'north' | 'south';

interface SceneCallbacks {
  onSelectOreum: (id: string | null) => void;
  onHoverOreum: (id: string | null) => void;
  /** 라벨 클릭 → 해설 상세 카드(오름·서식지·공항·침수구역) */
  onSelectInfo?: (infoId: string) => void;
  /** 사용자가 처음으로 지도를 드래그·줌했을 때(안내 배지 자동 숨김용) */
  onUserInteract?: () => void;
}

interface LabelDef {
  id: string;
  kind: string;
  title: string;
  sub?: string;
  x: number;
  y: number;
  z: number;
  oreumId?: string;
  /** 클릭 시 상세 카드 id (없고 oreumId가 있으면 `oreum:<id>`) */
  infoId?: string;
  /** 점선 배지 — 라벨 제목에 '(모식)'을 반복하지 않고 배지로 구분 */
  badge?: string;
  /** LOD 우선순위: 0=핵심(항상), 1=오름 등 중간, 2=확대 시에만 표시 */
  prio: 0 | 1 | 2;
}

interface Agent {
  species: BirdId;
  hx: number;
  hz: number;
  radius: number;
  speed: number;
  altBase: number;
  phase: number;
  phase2: number;
  scale: number;
}

/** '항공기와 접촉 가능' 판정 반경: 수평 0.3km · 수직 60m 이내 (모델 표시용) */
const BIRD_CONTACT_KM = 0.3;
const BIRD_CONTACT_ALT_M = 60;

interface BirdMeshGroup {
  mesh: THREE.InstancedMesh;
  /** 접촉 가능 새(붉은 새)만 감싸 퍼지는 반투명 빨간 원 */
  ringMesh: THREE.InstancedMesh;
  agents: Agent[];
  phases: Float32Array;
}

const VIEWS: Record<ViewPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  // 상세 모드에서 제주도 전체를 내려다보는 시점 (IslandScene.overview와 같은 구도)
  island: {
    pos: [ISLAND_CENTER_XZ.x + 86.0, 61.0, ISLAND_CENTER_XZ.z + 86.0],
    target: [ISLAND_CENTER_XZ.x + 11.4, 0.5, ISLAND_CENTER_XZ.z + 3.5],
  },
  overview: { pos: [21.0, 16.2, 25.2], target: [0.6, 0.0, -0.8] },
  // 버드스트라이크 조망: 활주로·북측 접근 구간·하도종달 철새도래지·동부 해안이 한 화면에
  birds: { pos: [-9.9, 12.6, 11.0], target: [1.2, 0.35, -4.2] },
  runway: { pos: [2.9, 1.5, 3.5], target: [-0.05, 0.16, 0.15] },
  east: { pos: [-1.6, 4.4, -1.4], target: [4.7, 0.12, -8.0] },
  flood: { pos: [4.2, 2.7, 5.6], target: [0.65, 0.05, 1.1] },
  oreums: { pos: [-10.8, 8.6, 8.8], target: [-2.6, 0.15, 0.1] },
  top: { pos: [0.01, 27.0, 1.2], target: [0.5, 0, -0.6] },
  north: { pos: [2.2, 2.0, -10.6], target: [0, 0.25, -2.2] },
  south: { pos: [2.2, 2.0, 10.6], target: [0, 0.25, 2.2] },
};

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function yb(aboveGroundM: number): number {
  return aboveGroundM * 0.001 * BASE_EXAG;
}

export class SimulationScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private world: World;
  private cb: SceneCallbacks;

  private labelLayer: HTMLDivElement;
  private labelEls = new Map<string, HTMLDivElement>();
  private labels: LabelDef[] = [];
  private hoverLabelId: string | null = null;

  private terrain!: THREE.Mesh;
  private terrainPos!: Float32Array;
  private terrainCol!: Float32Array;
  private outer: THREE.Mesh | null = null;
  private outerPos!: Float32Array;
  private outerYM!: Float32Array; // m, 외곽 지형 높이(바다는 음수)
  private outerLand!: Uint8Array;
  private detailAreaLine: THREE.Line | null = null;
  private detailAreaBase: { x: number; z: number }[] = [];
  private ghost: THREE.Mesh | null = null;
  private water!: THREE.Mesh;
  private olsGroup = new THREE.Group();
  private obstacleGroup = new THREE.Group();
  private airportGroup = new THREE.Group();
  private airportBase = new THREE.Group();
  private pathGroup = new THREE.Group();
  private sumgolGroup = new THREE.Group();
  private hazardGroup = new THREE.Group();
  private sumgolMarkers = new THREE.Group();
  private sumgolStream: THREE.Line | null = null;
  /** 범례 호버 강조 상태(applyEmphasis에서 갱신) */
  private empKey: string | null = null;
  private hazardRings: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number; base: number }[] = [];
  private heatPoints: THREE.Points | null = null;
  private floodSurfaces: {
    zoneId: string;
    group: THREE.Group;
    water: THREE.Mesh;
    mat: THREE.MeshStandardMaterial;
    rings: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }[];
    fromM: number;
    toM: number;
    radiusKm: number;
    phase: number;
  }[] = [];
  private floodAnimStart = 0;
  private floodAnimKey = -1;
  private floodWaterTex: THREE.Texture | null = null;
  private sumgolPulses: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }[] = [];
  private rain: THREE.LineSegments | null = null;
  private rainSeeds: Float32Array | null = null;
  private birdGroups = {} as Record<BirdId, BirdMeshGroup>;
  /** 현재 프레임의 항공기 위치(접촉 판정용) */
  private aircraftPoses: { x: number; z: number; altM: number }[] = [];
  /** 농지·마을 레이어 (WorldCover 경작지 격자 + 부지 안 강조) */
  private landuseGroup = new THREE.Group();
  private landuseMesh: THREE.Mesh | null = null;
  private landuseTex: THREE.DataTexture | null = null;
  private birdUniforms: { value: number } | null = null;
  private agents: Agent[] = [];
  private tmpObj = new THREE.Object3D();
  private tmpRingObj = new THREE.Object3D();
  private tmpVec = new THREE.Vector3();
  private tmpVec2 = new THREE.Vector3();
  private viewW = 1;
  private viewH = 1;
  private lastCamKey = '';


  private pickGroup = new THREE.Group();
  private pickMeshes: THREE.Mesh[] = [];

  private aircraft: { group: THREE.Group; op: 'arr19' | 'dep01' | 'arr01' | 'dep19'; offset: number; period: number }[] = [];

  private state: SceneState | null = null;
  private prevCutKey = '';
  private prevExag = -1;
  private prevMonth = -1;
  private prevLayersKey = '';
  private time = 0;
  private lastT = 0;
  private raf = 0;
  private disposed = false;

  private camAnim: {
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
    start: number;
    dur: number;
  } | null = null;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private downPos = { x: 0, y: 0 };
  private resizeObs: ResizeObserver;

  constructor(container: HTMLElement, world: World, cb: SceneCallbacks) {
    this.container = container;
    this.world = world;
    this.cb = cb;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    // 화면 해상도는 고정(레티나 최대 2배). 움직일 때 해상도를 바꾸면 지도가 자글자글해 보이므로 동적으로 낮추지 않는다.
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.viewW = container.clientWidth;
    this.viewH = container.clientHeight;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#070b14');
    this.scene.fog = new THREE.FogExp2('#070b14', 0.0105);

    // 원거리(제주 전도~200km)에서 수면과 해안 저지대가 겹쳐 반짝이지 않도록 near를 조금 멀게(0.2km) 둔다
    this.camera = new THREE.PerspectiveCamera(38, container.clientWidth / Math.max(1, container.clientHeight), 0.2, 1900);
    const v = VIEWS.overview;
    this.camera.position.set(...v.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...v.target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 0.9;
    this.controls.maxDistance = 480;
    this.controls.maxPolarAngle = 1.46;
    this.controls.autoRotateSpeed = 0.55;
    this.controls.update();
    // 사용자가 직접 드래그·휠 줌을 시작하면 안내 배지를 자동으로 숨기도록 알린다
    this.controls.addEventListener('start', () => {
      if (this.camAnim) this.camAnim = null; // 사용자 조작이 카메라 애니메이션보다 우선
      this.cb.onUserInteract?.();
    });

    this.labelLayer = document.createElement('div');
    this.labelLayer.className = 'label-layer';
    container.appendChild(this.labelLayer);

    this.buildLights();
    this.buildWater();
    this.buildTerrain();
    this.buildOuterTerrain();
    this.buildOls();
    this.buildAirport();
    this.buildPickers();
    this.buildBirds();
    this.scene.add(this.landuseGroup);
    this.buildRain();
    this.scene.add(
      this.obstacleGroup,
      this.pathGroup,
      this.olsGroup,
      this.airportGroup,
      this.pickGroup,
      this.sumgolGroup,
      this.hazardGroup,
    );

    this.resizeObs = new ResizeObserver(() => this.onResize());
    this.resizeObs.observe(container);

    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.addEventListener('pointermove', this.onPointerMove);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUp);

    this.lastT = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  // ────────────────────────────── 기본 구성 ──────────────────────────────

  private buildLights() {
    const hemi = new THREE.HemisphereLight('#bcd6ff', '#1b2333', 1.0);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight('#ffe8cd', 2.15);
    sun.position.set(-7, 9, 6);
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight('#6ea8ff', 0.6);
    fill.position.set(8, 5, -7);
    this.scene.add(fill);
  }

  private buildWater() {
    const geo = new THREE.PlaneGeometry(1400, 1400);
    const mat = new THREE.MeshStandardMaterial({
      color: '#0c3550',
      roughness: 0.62,
      metalness: 0.06,
      transparent: true,
      opacity: 0.95,
    });
    this.water = new THREE.Mesh(geo, mat);
    this.water.rotation.x = -Math.PI / 2;
    this.water.position.y = 0;
    this.water.renderOrder = 1;
    this.scene.add(this.water);
  }

  private buildTerrain() {
    const n = VERTS * VERTS;
    this.terrainPos = new Float32Array(n * 3);
    this.terrainCol = new Float32Array(n * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.terrainPos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.terrainCol, 3));
    const idx = new Uint32Array(GRID * GRID * 6);
    let p = 0;
    for (let iz = 0; iz < GRID; iz++) {
      for (let ix = 0; ix < GRID; ix++) {
        const a = ix + iz * VERTS;
        const b = a + 1;
        const c = a + VERTS;
        const d = c + 1;
        idx[p++] = a;
        idx[p++] = c;
        idx[p++] = b;
        idx[p++] = b;
        idx[p++] = c;
        idx[p++] = d;
      }
    }
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02,
      flatShading: false,
    });
    this.terrain = new THREE.Mesh(geo, mat);
    this.terrain.frustumCulled = true; // 화면 밖이면 GPU가 통째로 건너뛴다(경계 구는 updateTerrain에서 계산)
    this.scene.add(this.terrain);
  }

  /**
   * 상세 24km×24km 바깥의 제주도 전체 외곽 지형.
   * JEJU_DEM(0.01°)으로 섬 전체를 그리되, 상세 영역 안쪽은 상세 지형 아래로 140m 숨기고,
   * 경계에서는 상세 지형 가장자리(실측 DEM)와 이어지도록 1.8km에 걸쳐 블렌딩한다.
   * 높이는 m 단위로 저장해 두고 수직 과장이 바뀔 때마다 updateOuterHeights()로 반영한다.
   */
  private buildOuterTerrain() {
    const n = OUTER_N;
    const verts = n + 1;
    const step = (OUTER_HALF * 2) / n;
    const cx = ISLAND_CENTER_XZ.x;
    const cz = ISLAND_CENTER_XZ.z;
    const x0 = cx - OUTER_HALF;
    const z0 = cz - OUTER_HALF;
    const grid = new Float32Array(verts * verts);

    for (let iz = 0; iz < verts; iz++) {
      const z = z0 + iz * step;
      for (let ix = 0; ix < verts; ix++) {
        const x = x0 + ix * step;
        let h = jejuElevAt(x, z);
        if (h > 1) {
          // IslandScene과 같은 미세 기복(약한 강도)으로 산지 질감을 준다
          h +=
            (fbm2(x * 0.12 + 4, z * 0.12 + 9, 51, 3) * 14 * clamp01(h / 60) + fbm2(x * 0.45, z * 0.45 + 3, 77, 2) * 5 * clamp01(h / 30)) * 0.6;
        }
        grid[ix + iz * verts] = h;
      }
    }
    // 한라산 봉우리 보정 (공개 해발 1,947m) — 상세 영역 서쪽 밖
    const halla = toXZ(33.36143, 126.52942);
    addConeToGrid(grid, n, x0, z0, step, halla.x, halla.z, 4.5, 1947, 0.1);

    const count = verts * verts;
    this.outerPos = new Float32Array(count * 3);
    this.outerYM = new Float32Array(count);
    this.outerLand = new Uint8Array(count);
    const col = new Float32Array(count * 3);
    this.outer = null;

    for (let iz = 0; iz < verts; iz++) {
      const z = z0 + iz * step;
      for (let ix = 0; ix < verts; ix++) {
        const x = x0 + ix * step;
        const i = ix + iz * verts;
        this.outerPos[i * 3] = x;
        this.outerPos[i * 3 + 2] = z;
        const raw = grid[i];
        const inside = Math.abs(x) <= EXTENT && Math.abs(z) <= EXTENT;
        if (inside) {
          const d = Math.min(EXTENT - Math.abs(x), EXTENT - Math.abs(z));
          const inner = realElevationAt(x, z);
          if (inner <= 0) {
            this.outerLand[i] = 0;
            this.outerYM[i] = -1;
          } else {
            this.outerLand[i] = 1;
            // 경계(d=0)에서는 상세 지형과 만나고, 안쪽으로 0.6km 들어가면 140m 아래로 숨는다
            this.outerYM[i] = inner - 140 * smoothstep(0, 0.35, d);
          }
        } else {
          const dOut = Math.max(Math.abs(x) - EXTENT, Math.abs(z) - EXTENT);
          const w = smoothstep(0, 1.8, dOut);
          const edge = Math.max(0, realElevationAt(clamp(x, -EXTENT, EXTENT), clamp(z, -EXTENT, EXTENT)));
          const blended = edge * (1 - w) + Math.max(0, raw) * w;
          if (blended <= 2.0) {
            this.outerLand[i] = 0;
            this.outerYM[i] = -1;
          } else {
            this.outerLand[i] = 1;
            this.outerYM[i] = blended;
          }
        }
        if (this.outerLand[i]) {
          const c = terrainVertexColor(Math.max(0, raw), 0, 0, false);
          col[i * 3] = c[0];
          col[i * 3 + 1] = c[1];
          col[i * 3 + 2] = c[2];
        } else {
          col[i * 3] = srgbToLinear(0.012);
          col[i * 3 + 1] = srgbToLinear(0.035);
          col[i * 3 + 2] = srgbToLinear(0.06);
        }
      }
    }

    const idx = new Uint32Array(n * n * 6);
    let p = 0;
    for (let iz = 0; iz < n; iz++) {
      for (let ix = 0; ix < n; ix++) {
        const a = ix + iz * verts;
        const b = a + 1;
        const c = a + verts;
        const d = c + 1;
        idx[p++] = a;
        idx[p++] = c;
        idx[p++] = b;
        idx[p++] = b;
        idx[p++] = c;
        idx[p++] = d;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.outerPos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.02 }),
    );
    mesh.frustumCulled = true; // 경계 구는 updateOuterHeights에서 계산
    this.outer = mesh;
    this.scene.add(mesh);

    // 상세 분석 영역(24km×24km) 경계선 — 전도 시점에서만 보인다
    const pts: { x: number; z: number }[] = [];
    const seg = 0.5;
    const E = EXTENT;
    for (let x = -E; x < E - 1e-6; x += seg) pts.push({ x, z: -E });
    for (let z = -E; z < E - 1e-6; z += seg) pts.push({ x: E, z });
    for (let x = E; x > -E + 1e-6; x -= seg) pts.push({ x, z: E });
    for (let z = E; z > -E + 1e-6; z -= seg) pts.push({ x: -E, z });
    this.detailAreaBase = pts;
    const pos = new Float32Array(pts.length * 3);
    pts.forEach((q, i) => {
      pos[i * 3] = q.x;
      pos[i * 3 + 2] = q.z;
    });
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const line = new THREE.LineLoop(
      lineGeo,
      new THREE.LineBasicMaterial({ color: '#67e8f9', transparent: true, opacity: 0.78 }),
    );
    line.frustumCulled = false;
    line.visible = false;
    this.detailAreaLine = line;
    this.scene.add(line);

    this.updateOuterHeights(BASE_EXAG);
  }

  /** 외곽 지형·상세 영역 경계선 높이를 수직 과장에 맞춰 갱신 */
  private updateOuterHeights(exag: number) {
    if (!this.outer) return;
    const pos = this.outerPos;
    const count = this.outerLand.length;
    for (let i = 0; i < count; i++) {
      // 육지는 수면(0)보다 살짝 띄워 해안 저지대가 수면과 겹쳐 반짝이지 않게 한다
      pos[i * 3 + 1] = this.outerLand[i] ? Math.max(this.outerYM[i] * 0.001 * exag, 0.03) : -0.35;
    }
    const geo = this.outer.geometry;
    (geo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    if (this.detailAreaLine) {
      const lp = this.detailAreaLine.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < this.detailAreaBase.length; i++) {
        const q = this.detailAreaBase[i];
        lp.setY(i, Math.max(-5, realElevationAt(q.x, q.z)) * 0.001 * exag + 0.07);
      }
      lp.needsUpdate = true;
      this.detailAreaLine.geometry.computeBoundingSphere();
    }
  }

  private buildOls() {
    const yOf = (m: number) => m * 0.001 * BASE_EXAG;
    const amber = new THREE.Color('#fbbf24');

    // 수평표면(99m, 반경 4km): 외곽 링 + 내부 링 + 방사선
    const ringPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 180; i++) {
      const a = (i / 180) * Math.PI * 2;
      ringPts.push(new THREE.Vector3(Math.cos(a) * 4.0, yOf(99), Math.sin(a) * 4.0));
    }
    const ringGeo = new THREE.BufferGeometry().setFromPoints(ringPts);
    const ring = new THREE.Line(ringGeo, new THREE.LineBasicMaterial({ color: amber, transparent: true, opacity: 0.85 }));
    this.olsGroup.add(ring);

    const faintMat = new THREE.LineBasicMaterial({ color: amber, transparent: true, opacity: 0.22 });
    for (const r of [1, 2, 3]) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 120; i++) {
        const a = (i / 120) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * r, yOf(99), Math.sin(a) * r));
      }
      this.olsGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), faintMat));
    }
    for (let s = 0; s < 12; s++) {
      const a = (s / 12) * Math.PI * 2;
      const pts = [
        new THREE.Vector3(Math.cos(a) * 0.9, yOf(99), Math.sin(a) * 0.9),
        new THREE.Vector3(Math.cos(a) * 4.0, yOf(99), Math.sin(a) * 4.0),
      ];
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), faintMat);
      this.olsGroup.add(l);
    }

    // 접근표면(양 끝): 2% 상승, 3.6km, 폭 확장
    const ols = SITE.ols;
    const half = SITE.runway.halfLengthKm;
    const edgeMat = new THREE.LineBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.7 });
    const fillMat = new THREE.MeshBasicMaterial({
      color: '#fb923c',
      transparent: true,
      opacity: 0.055,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    for (const dir of [-1, 1]) {
      const s0 = 0;
      const s1 = ols.approachLengthKm;
      const w0 = ols.approachHalfWidthStartKm;
      const w1 = ols.approachHalfWidthStartKm + ols.approachSpread * s1;
      const zAt = (s: number) => dir * (half + s);
      const hAt = (s: number) => SITE.aerodromeElevationM + ols.approachSlope * s * 1000;
      const corners = [
        new THREE.Vector3(-w0, yOf(hAt(s0)), zAt(s0)),
        new THREE.Vector3(w0, yOf(hAt(s0)), zAt(s0)),
        new THREE.Vector3(w1, yOf(hAt(s1)), zAt(s1)),
        new THREE.Vector3(-w1, yOf(hAt(s1)), zAt(s1)),
      ];
      const quad = new THREE.BufferGeometry();
      quad.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          [
            ...corners[0].toArray(), ...corners[1].toArray(), ...corners[2].toArray(),
            ...corners[0].toArray(), ...corners[2].toArray(), ...corners[3].toArray(),
          ],
          3,
        ),
      );
      quad.computeVertexNormals();
      this.olsGroup.add(new THREE.Mesh(quad, fillMat));
      const loop = new THREE.Line(new THREE.BufferGeometry().setFromPoints([...corners, corners[0]]), edgeMat);
      this.olsGroup.add(loop);
      const centerPts = [
        new THREE.Vector3(0, yOf(hAt(s0)), zAt(s0)),
        new THREE.Vector3(0, yOf(hAt(s1)), zAt(s1)),
      ];
      this.olsGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(centerPts), edgeMat));
    }
    this.olsGroup.visible = false;
  }

  private buildAirport() {
    this.airportGroup.add(this.airportBase);
    this.airportBase.position.y = yb(SITE.aerodromeElevationM);
    this.airportGroup.scale.y = 1; // exag/3 은 setState에서

    const half = SITE.runway.halfLengthKm;
    const runwayW = 0.075; // 실제 45m를 보기 쉽게 약 1.7배로 그린 시각 폭

    // 활주로
    const tex = makeRunwayTexture(this.renderer);
    const runway = new THREE.Mesh(
      new THREE.PlaneGeometry(runwayW, half * 2),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82, metalness: 0.05 }),
    );
    runway.rotation.x = -Math.PI / 2;
    runway.position.y = 0.006;
    this.airportBase.add(runway);

    const asph = new THREE.MeshStandardMaterial({ color: '#2c323b', roughness: 0.9 });
    const asphLight = new THREE.MeshStandardMaterial({ color: '#454c57', roughness: 0.9 });
    const yellow = new THREE.MeshBasicMaterial({ color: '#f4c542' });
    const white = new THREE.MeshBasicMaterial({ color: '#e8edf2' });
    const flat = (w: number, h: number, mat: THREE.Material, x: number, z: number, y = 0.004) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      this.airportBase.add(m);
      return m;
    };

    // 평행 유도로 + 연결로 + 고속탈출유도로
    flat(0.036, 3.05, asph, -0.17, 0);
    flat(0.006, 3.05, yellow, -0.17, 0, 0.0052);
    for (const z of [-1.25, -0.45, 0.55, 1.3]) {
      flat(0.13, 0.036, asph, -0.105, z);
      flat(0.13, 0.006, yellow, -0.105, z, 0.0052);
    }
    for (const [z, ang] of [
      [-1.05, 0.5],
      [1.1, -0.5],
    ] as [number, number][]) {
      const ex = flat(0.036, 0.26, asph, -0.12, z, 0.0038);
      ex.rotation.z = ang;
    }

    // 계류장 + 주기장 표시
    flat(0.33, 1.05, asphLight, -0.365, 0.2, 0.0042);
    for (let i = 0; i < 5; i++) {
      const z = -0.15 + i * 0.17;
      flat(0.004, 0.3, yellow, -0.27, z + 0.07, 0.0052);
    }
    flat(0.2, 0.006, white, -0.42, 0.2, 0.0052);

    // 터미널(여객청사) + 지붕 + 활주로 쪽 제트브리지
    const termMat = new THREE.MeshStandardMaterial({
      color: '#6c7c92',
      roughness: 0.55,
      metalness: 0.25,
      emissive: '#ffb65c',
      emissiveIntensity: 0.22,
    });
    const terminal = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.072, 0.94), termMat);
    terminal.position.set(-0.636, 0.036, 0.2);
    this.airportBase.add(terminal);
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.008, 1.02),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.5, metalness: 0.3 }),
    );
    roof.position.set(-0.63, 0.076, 0.2);
    this.airportBase.add(roof);
    for (let i = 0; i < 4; i++) {
      const z = -0.13 + i * 0.2;
      const bridge = new THREE.Mesh(
        new THREE.BoxGeometry(0.045, 0.014, 0.02),
        new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.6, metalness: 0.3 }),
      );
      bridge.position.set(-0.56, 0.026, z);
      this.airportBase.add(bridge);
    }

    // 관제탑
    const towerBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.02, 0.135, 14),
      new THREE.MeshStandardMaterial({ color: '#93a1b3', roughness: 0.6, metalness: 0.2 }),
    );
    towerBody.position.set(-0.6, 0.0675, -0.58);
    this.airportBase.add(towerBody);
    const cabMat = new THREE.MeshStandardMaterial({
      color: '#0e7490',
      emissive: '#67e8f9',
      emissiveIntensity: 1.1,
      roughness: 0.3,
    });
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.022, 0.03, 14), cabMat);
    cab.position.set(-0.6, 0.15, -0.58);
    this.airportBase.add(cab);
    const cabRoof = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.006, 14), new THREE.MeshStandardMaterial({ color: '#cbd5e1' }));
    cabRoof.position.set(-0.6, 0.168, -0.58);
    this.airportBase.add(cabRoof);

    // 화물청사·격납고
    const cargoMat = new THREE.MeshStandardMaterial({ color: '#586679', roughness: 0.7, metalness: 0.15, emissive: '#93c5fd', emissiveIntensity: 0.07 });
    for (const [z, len] of [
      [-1.28, 0.34],
      [-1.66, 0.26],
    ] as [number, number][]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.055, len), cargoMat);
      b.position.set(-0.6, 0.0275, z);
      this.airportBase.add(b);
    }

    // 사업부지 경계선(둥근 직사각형)
    const f = SITE.footprint;
    const r = f.cornerR;
    const pts: THREE.Vector3[] = [];
    const corners: [number, number, number][] = [
      [f.xMax - r, f.zMin + r, -Math.PI / 2],
      [f.xMax - r, f.zMax - r, 0],
      [f.xMin + r, f.zMax - r, Math.PI / 2],
      [f.xMin + r, f.zMin + r, Math.PI],
    ];
    for (const [cx, cz, a0] of corners) {
      for (let i = 0; i <= 10; i++) {
        const a = a0 + (i / 10) * (Math.PI / 2);
        pts.push(new THREE.Vector3(cx + Math.cos(a) * r, 0.004, cz + Math.sin(a) * r));
      }
    }
    pts.push(pts[0].clone());
    const boundary = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: '#67e8f9', transparent: true, opacity: 0.75 }),
    );
    this.airportBase.add(boundary);

    // 접근등(간략화): 활주로 양 끝 연장선 위 점등
    const lightGeo = new THREE.SphereGeometry(0.0045, 6, 6);
    const lightMat = new THREE.MeshBasicMaterial({ color: '#d6ebff' });
    const lights = new THREE.InstancedMesh(lightGeo, lightMat, 2 * 14 + 8 * 2);
    const dummy = new THREE.Object3D();
    let li = 0;
    for (const dir of [-1, 1]) {
      for (let k = 1; k <= 14; k++) {
        dummy.position.set(0, 0.004, dir * (half + 0.04 + k * 0.06));
        dummy.updateMatrix();
        lights.setMatrixAt(li++, dummy.matrix);
      }
      for (const dist of [0.3, 0.6, 0.9]) {
        for (const off of [-0.022, 0.022]) {
          dummy.position.set(off, 0.004, dir * (half + dist));
          dummy.updateMatrix();
          lights.setMatrixAt(li++, dummy.matrix);
        }
      }
    }
    lights.count = li;
    this.airportBase.add(lights);
  }

  private buildPickers() {
    const geo = new THREE.SphereGeometry(0.16, 8, 6);
    const mat = new THREE.MeshBasicMaterial({ visible: false });
    for (const o of OREUMS) {
      const m = new THREE.Mesh(geo, mat);
      m.userData.oreumId = o.id;
      this.pickGroup.add(m);
      this.pickMeshes.push(m);
    }
  }

  private buildBirds() {
    // 종군별로 실루엣이 다른 4개 InstancedMesh. 날개 끝(aFlex=1)은 정점 셰이더에서 퍼덕인다.
    const uTime = { value: 0 };
    this.birdUniforms = uTime;
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uTime;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;
          attribute float aFlex;
          attribute float aPhase;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float wing = abs(aFlex);
          float flapSpd = 8.0 + 3.5 * fract(aPhase * 0.15915);
          float flap = sin(uTime * flapSpd + aPhase);
          transformed.y += wing * 0.02 + wing * flap * 0.062;`,
        );
    };
    mat.customProgramCacheKey = () => 'jeju-bird-flap-v2';
    for (const sp of BIRD_SPECIES) {
      const geo = makeBirdGeometry(sp.id);
      const phases = new Float32Array(BIRD_MAX);
      geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
      const mesh = new THREE.InstancedMesh(geo, mat, BIRD_MAX);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.scene.add(mesh);
      // 붉은 새 주변 경고 원: 반투명·가산 혼합, 프레임마다 반지름과 밝기를 바꿔 퍼져 나가게 한다
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
      });
      const ringMesh = new THREE.InstancedMesh(BIRD_ALERT_RING_GEO, ringMat, BIRD_MAX * 2);
      ringMesh.count = 0;
      ringMesh.frustumCulled = false;
      ringMesh.renderOrder = 6;
      ringMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      ringMesh.setColorAt(0, new THREE.Color('#ff2d3f'));
      ringMesh.count = 0;
      this.scene.add(ringMesh);
      this.birdGroups[sp.id] = { mesh, ringMesh, agents: [], phases };
    }
  }

  // ────────────────────────────── 농지 · 사라질 농지 (WorldCover) ──────────────────────────────

  private clearLanduse() {
    if (this.landuseMesh) {
      this.landuseGroup.remove(this.landuseMesh);
      this.landuseMesh.geometry.dispose();
      (this.landuseMesh.material as THREE.MeshBasicMaterial).dispose();
      this.landuseMesh = null;
    }
    if (this.landuseTex) {
      this.landuseTex.dispose();
      this.landuseTex = null;
    }
  }

  /**
   * ESA WorldCover 2021(10m) 경작지 격자(100m)를 지형 위에 반투명으로 드레이프한다.
   *  - 초록: 농지(부지 밖)  /  주황: 계획 부지(모델 경계) 안의 농지 = 사라질 농지
   * 시각화용 레이어이며 위험·절취 계산에는 쓰이지 않는다.
   */
  private rebuildLanduse(state: SceneState) {
    this.clearLanduse();
    const n = LANDUSE_GRID.n;
    const step = LANDUSE_GRID.cellKm;
    const half = (n * step) / 2;
    const raw = decodeBase64Bytes(LANDUSE_GRID.dataBase64);
    const texData = new Uint8Array(n * n * 4);
    for (let i = 0; i < n * n; i++) {
      const c = raw[i];
      if (c === 1) {
        // 농지(부지 밖) — 초록
        texData[i * 4] = 110;
        texData[i * 4 + 1] = 231;
        texData[i * 4 + 2] = 120;
        texData[i * 4 + 3] = 104;
      } else if (c === 2) {
        // 사라질 농지(부지 안) — 주황
        texData[i * 4] = 255;
        texData[i * 4 + 1] = 132;
        texData[i * 4 + 2] = 20;
        texData[i * 4 + 3] = 228;
      }
    }
    const tex = new THREE.DataTexture(texData, n, n, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = false;
    tex.needsUpdate = true;
    this.landuseTex = tex;

    const exag = state.exag;
    const pos = new Float32Array(n * n * 3);
    const uv = new Float32Array(n * n * 2);
    const idx: number[] = [];
    for (let iz = 0; iz < n; iz++) {
      const z = -half + (iz + 0.5) * step;
      for (let ix = 0; ix < n; ix++) {
        const x = -half + (ix + 0.5) * step;
        const i = iz * n + ix;
        pos[i * 3] = x;
        pos[i * 3 + 1] = Math.max(sampleHeight(state.scenario.finalH, x, z), 2) * 0.001 * exag + 0.055;
        pos[i * 3 + 2] = z;
        uv[i * 2] = (ix + 0.5) / n;
        uv[i * 2 + 1] = (iz + 0.5) / n;
      }
    }
    for (let iz = 0; iz < n - 1; iz++) {
      for (let ix = 0; ix < n - 1; ix++) {
        const a = iz * n + ix;
        const b = a + 1;
        const c = a + n;
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    this.landuseMesh = mesh;
    this.landuseGroup.add(mesh);
  }

  /** 침수 시나리오에서 내리는 비(시각 효과 전용 — 실제 강우장이 아니다) */
  private buildRain() {
    const N = 380;
    const pos = new Float32Array(N * 2 * 3);
    this.rainSeeds = new Float32Array(N * 4);
    const rng = mulberry32(9971);
    for (let i = 0; i < N; i++) {
      this.rainSeeds[i * 4] = -2.6 + rng() * 6.8; // x
      this.rainSeeds[i * 4 + 1] = -8.6 + rng() * 12.2; // z
      this.rainSeeds[i * 4 + 2] = rng(); // 위상
      this.rainSeeds[i * 4 + 3] = 0.75 + rng() * 0.6; // 속도 계수
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.LineBasicMaterial({
      color: '#bfdbfe',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.rain = new THREE.LineSegments(geo, mat);
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    this.rain.renderOrder = 5;
    this.scene.add(this.rain);
  }

  /** 물결 무늬 텍스처(캔버스 생성, 스크롤하며 애니메이션) */
  private ensureWaterTexture(): THREE.Texture {
    if (this.floodWaterTex) return this.floodWaterTex;
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#1e40af';
    ctx.fillRect(0, 0, 128, 128);
    for (let row = 0; row < 8; row++) {
      const y0 = row * 16 + 8;
      ctx.strokeStyle = row % 2 ? 'rgba(147,197,253,0.3)' : 'rgba(96,165,250,0.5)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let x = 0; x <= 128; x += 4) {
        const y = y0 + Math.sin((x / 128) * Math.PI * 4 + row * 1.3) * 3.4 + Math.sin((x / 128) * Math.PI * 2 + row * 0.7) * 1.6;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2.4, 2.4);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.floodWaterTex = tex;
    return tex;
  }

  // ────────────────────────────── 상태 반영 ──────────────────────────────

  setState(state: SceneState) {
    const prev = this.state;
    this.state = state;
    const exag = state.exag;
    const exagChanged = exag !== this.prevExag;
    const cutChanged = state.scenario.cutKey !== this.prevCutKey;
    const layersKey = JSON.stringify(state.layers);

    if (cutChanged || exagChanged || layersKey !== this.prevLayersKey) {
      this.updateTerrain(state);
      this.rebuildGhost(state);
    }
    if (cutChanged || exagChanged) {
      this.rebuildObstacles(state);
      this.clearLanduse();
    }
    // 농지·마을 레이어: 켜져 있을 때만 생성(지형 높이·과장에 맞춰 드레이프)
    if (state.layers.landuse && !this.landuseMesh) this.rebuildLanduse(state);
    this.landuseGroup.visible = state.layers.landuse;
    if (exagChanged) {
      this.airportGroup.scale.y = exag / BASE_EXAG;
      this.olsGroup.scale.y = exag / BASE_EXAG;
      this.rebuildPaths(state);
      this.updatePickerPositions(state);
      this.updateOuterHeights(exag);
    }
    if (cutChanged || exagChanged || layersKey !== this.prevLayersKey) {
      this.updatePickerPositions(state);
    }

    this.airportGroup.visible = true;
    this.olsGroup.visible = state.layers.ols;
    this.pathGroup.visible = state.layers.paths;
    this.obstacleGroup.visible = state.showOreum;

    // 숨골 마커·온평천·침수 수면 (새 결과·재생 버튼·숨골 레이어를 다시 켤 때 상승 애니메이션 재시작)
    const floodRestart =
      state.hiddenDrain !== prev?.hiddenDrain ||
      state.floodAnimKey !== this.floodAnimKey ||
      this.floodSurfaces.length === 0;
    if (cutChanged || exagChanged || state.hiddenDrain !== prev?.hiddenDrain || layersKey !== this.prevLayersKey || state.floodAnimKey !== this.floodAnimKey) {
      this.rebuildSumgol(state, floodRestart);
    }
    this.floodAnimKey = state.floodAnimKey;

    // 위험 히트맵 · 위험 경보 링
    if (cutChanged || exagChanged || state.monthIdx !== this.prevMonth || !prev || state.risk !== prev.risk || layersKey !== this.prevLayersKey) {
      this.updateHeat(state);
    }

    // 조류 에이전트: 시나리오/월이 바뀔 때 재배치
    if (cutChanged || state.monthIdx !== this.prevMonth || this.agents.length === 0) {
      this.rebuildAgents(state);
    }
    for (const sp of BIRD_SPECIES) this.birdGroups[sp.id].mesh.visible = state.layers.birds;

    this.rebuildLabels(state);

    if (state.selectedOreum !== prev?.selectedOreum) {
      this.refreshLabelSelection();
    }

    this.prevCutKey = state.scenario.cutKey;
    this.prevExag = exag;
    this.prevMonth = state.monthIdx;
    this.prevLayersKey = layersKey;
  }

  private updateTerrain(state: SceneState) {
    const { finalH, cutH, fillH } = state.scenario;
    const exag = state.exag;
    const show = state.layers.cutColors;
    const pos = this.terrainPos;
    const col = this.terrainCol;
    for (let iz = 0; iz < VERTS; iz++) {
      const z = gz(iz);
      for (let ix = 0; ix < VERTS; ix++) {
        const i = ix + iz * VERTS;
        const k = i * 3;
        pos[k] = gx(ix);
        const yH = finalH[i] * 0.001 * exag;
        // 바다(-5m)가 아닌 육지는 수면과 거의 같은 높이가 되어도 겹쳐 반짝이지 않도록 최소 14m(표시 단위)만큼 띄운다
        pos[k + 1] = finalH[i] > -4 ? Math.max(yH, 0.014) : yH;
        pos[k + 2] = z;
        let excess = 0;
        if (cutH[i] <= 0.3 && fillH[i] <= 0.3 && !inFootprint(gx(ix), z)) {
          const d = finalH[i] - olsAllowedM(gx(ix), z);
          if (d > 1) excess = d;
        }
        const c = terrainVertexColor(finalH[i], cutH[i], fillH[i], show, excess);
        col[k] = c[0];
        col[k + 1] = c[1];
        col[k + 2] = c[2];
      }
    }
    const geo = this.terrain.geometry;
    (geo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (geo.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
  }

  private rebuildGhost(state: SceneState) {
    if (this.ghost) {
      this.scene.remove(this.ghost);
      this.ghost.geometry.dispose();
      (this.ghost.material as THREE.Material).dispose();
      this.ghost = null;
    }
    if (!state.layers.ghost) return;
    const { origH, cutH } = { origH: this.world.origH, cutH: state.scenario.cutH };
    const exag = state.exag;
    const positions: number[] = [];
    const th = 0.7;
    const pushTri = (a: number, b: number, c: number) => {
      for (const i of [a, b, c]) {
        positions.push(gx(i % VERTS), origH[i] * 0.001 * exag, gz(Math.floor(i / VERTS)));
      }
    };
    for (let iz = 0; iz < GRID; iz++) {
      for (let ix = 0; ix < GRID; ix++) {
        const a = ix + iz * VERTS;
        const b = a + 1;
        const c = a + VERTS;
        const d = c + 1;
        if (cutH[a] > th && cutH[b] > th && cutH[c] > th) pushTri(a, c, b);
        if (cutH[b] > th && cutH[c] > th && cutH[d] > th) pushTri(b, c, d);
      }
    }
    if (positions.length === 0) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      color: '#b06cff',
      emissive: '#7c3aed',
      emissiveIntensity: 0.3,
      transparent: true,
      opacity: 0.26,
      roughness: 0.6,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 3;
    this.ghost = mesh;
    this.scene.add(mesh);
  }

  private rebuildObstacles(state: SceneState) {
    this.obstacleGroup.clear();
    const exag = state.exag;
    const mat = new THREE.LineBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.95 });
    const markerMat = new THREE.MeshBasicMaterial({ color: '#fbbf24' });
    for (const st of state.scenario.stats) {
      if (st.status !== 'obstacle') continue;
      const o = OREUMS.find((x) => x.id === st.id)!;
      const x = st.obstacleXZ ? st.obstacleXZ[0] : o.x;
      const z = st.obstacleXZ ? st.obstacleXZ[1] : o.z;
      const y0 = 99 * 0.001 * exag;
      const y1 = (99 + st.remainingObstacleM) * 0.001 * exag;
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x, y0, z), new THREE.Vector3(x, y1, z)]),
        mat,
      );
      this.obstacleGroup.add(line);
      const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), markerMat);
      marker.position.set(x, y1 + 0.03, z);
      marker.userData.pulse = true;
      this.obstacleGroup.add(marker);
    }
  }

  private rebuildPaths(state: SceneState) {
    this.pathGroup.clear();
    const exag = state.exag;
    const ops: { id: 'arr19' | 'dep01' | 'arr01' | 'dep19'; color: string }[] = [
      { id: 'arr19', color: '#38bdf8' },
      { id: 'dep01', color: '#fbbf24' },
      { id: 'arr01', color: '#38bdf8' },
      { id: 'dep19', color: '#fbbf24' },
    ];
    for (const op of ops) {
      const pts: THREE.Vector3[] = [];
      const ground: THREE.Vector3[] = [];
      for (let k = 0; k <= 88; k++) {
        const s = (k / 88) * SITE.flight.corridorKm;
        const p = corridorXYZ(op.id, s);
        pts.push(new THREE.Vector3(p.x, p.altM * 0.001 * exag, p.z));
        ground.push(new THREE.Vector3(p.x, p.groundM * 0.001 * exag + 0.01, p.z));
      }
      this.pathGroup.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({ color: op.color, transparent: true, opacity: 0.85 }),
        ),
      );
      this.pathGroup.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(ground),
          new THREE.LineBasicMaterial({ color: op.color, transparent: true, opacity: 0.25 }),
        ),
      );
    }
    // 항공기 4대(북측 착륙/출발, 남측 착륙/출발) — 없으면 생성
    if (this.aircraft.length === 0) {
      const defs: { op: 'arr19' | 'dep01' | 'arr01' | 'dep19'; offset: number; period: number }[] = [
        { op: 'arr19', offset: 0.0, period: 15 },
        { op: 'dep01', offset: 6.0, period: 15 },
        { op: 'arr01', offset: 8.5, period: 15 },
        { op: 'dep19', offset: 13.2, period: 15 },
      ];
      for (const d of defs) {
        const g = makeAircraft();
        this.pathGroup.add(g);
        this.aircraft.push({ group: g, ...d });
      }
    }
    for (const a of this.aircraft) if (a.group.parent !== this.pathGroup) this.pathGroup.add(a.group);
  }

  private updatePickerPositions(state: SceneState) {
    const exag = state.exag;
    OREUMS.forEach((o, i) => {
      const st = state.scenario.stats[i];
      const m = this.pickMeshes[i];
      m.position.set(o.x, Math.max(st.finalPeakM, 60) * 0.001 * exag, o.z);
    });
  }

  private updateHeat(state: SceneState) {
    if (this.heatPoints) {
      this.scene.remove(this.heatPoints);
      this.heatPoints.geometry.dispose();
      (this.heatPoints.material as THREE.Material).dispose();
      this.heatPoints = null;
    }
    // 위험도가 낮은 옅은 점(0.16 미만)은 흐릿한 안개처럼 퍼져 위험 지점을 가리므로 걸러낸다
    const heat: HeatPoint[] = state.risk.heat.filter((h) => h.value >= 0.16);
    if (!state.layers.heatmap || !heat.length) {
      this.rebuildHazards(state);
      return;
    }
    const exag = state.exag;
    const pos = new Float32Array(heat.length * 3);
    const col = new Float32Array(heat.length * 3);
    heat.forEach((h, i) => {
      pos[i * 3] = h.x;
      pos[i * 3 + 1] = h.altM * 0.001 * exag;
      pos[i * 3 + 2] = h.z;
      // 위험할수록 붉게 치우치도록 값을 약간 끌어올린다
      const c = heatRgb(clamp(Math.pow(clamp(h.value, 0, 1), 0.78), 0, 1));
      col[i * 3] = srgbToLinear(c[0]);
      col[i * 3 + 1] = srgbToLinear(c[1]);
      col[i * 3 + 2] = srgbToLinear(c[2]);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.095,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.heatPoints = new THREE.Points(geo, mat);
    this.heatPoints.frustumCulled = false;
    this.heatPoints.renderOrder = 4;
    this.scene.add(this.heatPoints);

    this.rebuildHazards(state);
  }

  /** 버드스트라이크 위험 경보: GBIF 관측 밀집 지대 위로 붉은 경보 링이 퍼져 나간다 */
  private rebuildHazards(state: SceneState) {
    clearGroupDispose(this.hazardGroup);
    this.hazardRings = [];
    if (!state.layers.heatmap) return;
    const exag = state.exag;
    for (const hs of HABITAT_SITES) {
      if (hs.basis !== 'observed' || !hs.radiusKm) continue;
      const h = hs;
      const g = sampleHeight(state.scenario.finalH, h.x, h.z);
      const y = Math.max(g, 2) * 0.001 * exag + 0.06;
      // 관측 밀집 반경(GBIF 기록 분포의 80% 거리 참고)을 표시용 영향권 최대 반경으로 쓴다.
      const radius = h.radiusKm ?? 1.2;
      // 영향권 바깥 테두리(고정) — 파형이 닿는 최대 범위
      const boundaryMat = new THREE.MeshBasicMaterial({
        color: '#ffb020',
        transparent: true,
        opacity: 0.3,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const boundary = new THREE.Mesh(HAZARD_RING_GEO, boundaryMat);
      boundary.rotation.x = -Math.PI / 2;
      boundary.scale.set(radius, radius, 1);
      boundary.position.set(h.x, y - 0.004, h.z);
      boundary.renderOrder = 5;
      this.hazardGroup.add(boundary);
      // 파형은 어느 지대나 2겹으로 통일해 시각적 소음을 줄인다
      const layers = 2;
      for (let k = 0; k < layers; k++) {
        const mat = new THREE.MeshBasicMaterial({
          color: k === 0 ? '#ffb020' : '#ff3b30',
          transparent: true,
          opacity: 0.7,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        const ring = new THREE.Mesh(HAZARD_RING_GEO, mat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(h.x, y + k * 0.004, h.z);
        ring.renderOrder = 5;
        this.hazardGroup.add(ring);
        this.hazardRings.push({ mesh: ring, mat, phase: k / layers, base: radius });
      }
      // 중심 경고등
      const core = new THREE.Mesh(
        HAZARD_CORE_GEO,
        new THREE.MeshBasicMaterial({ color: '#ff4d4d', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      core.rotation.x = -Math.PI / 2;
      core.position.set(h.x, y + 0.02, h.z);
      this.hazardGroup.add(core);
    }
  }

  private rebuildAgents(state: SceneState) {
    const rng = mulberry32(4242 + state.monthIdx * 131 + state.scenario.cutKey.length * 7);
    const weights = BIRD_SPECIES.map((sp) => sp.columnDensity * sp.season[state.monthIdx]);
    const wsum = weights.reduce((a, b) => a + b, 0);
    const agents: Agent[] = [];
    for (let n = 0; n < BIRD_MAX; n++) {
      // 종 선택
      let r = rng() * wsum;
      let si = 0;
      for (; si < weights.length; si++) {
        r -= weights[si];
        if (r <= 0) break;
      }
      si = Math.min(si, weights.length - 1);
      const sp = BIRD_BY_ID[BIRD_SPECIES[si].id];
      const field = state.fields[sp.id];
      // 밀도장에서 거부 샘플링
      let hx = 0;
      let hz = 0;
      let ok = false;
      for (let t = 0; t < 40; t++) {
        const cx = Math.floor(rng() * BGRID);
        const cz = Math.floor(rng() * BGRID);
        const v = field[cx + cz * BGRID];
        if (v > 0.02 && rng() < Math.min(1, v / 0.55)) {
          hx = -EXTENT + (cx + 0.5) * (EXTENT * 2) / BGRID;
          hz = -EXTENT + (cz + 0.5) * (EXTENT * 2) / BGRID;
          ok = true;
          break;
        }
      }
      if (!ok) continue;
      let altBase: number;
      if (sp.id === 'raptor') altBase = 60 + rng() * 80;
      else if (sp.id === 'resident') altBase = 6 + rng() * 26;
      else if (sp.id === 'gull') altBase = 8 + rng() * 48;
      else altBase = 12 + rng() * 80;
      agents.push({
        species: sp.id,
        hx,
        hz,
        radius: 0.06 + rng() * 0.22,
        speed: (0.25 + rng() * 0.55) * (rng() < 0.3 ? -1 : 1),
        altBase,
        phase: rng() * Math.PI * 2,
        phase2: rng() * Math.PI * 2,
        scale: 0.6 + rng() * 0.42,
      });
    }
    this.agents = agents;
    // 종군별로 나눠 각 실루엣 메시에 배치한다. (색은 매 프레임 항공기 접촉 여부에 따라 갱신)
    for (const sp of BIRD_SPECIES) {
      const grp = this.birdGroups[sp.id];
      grp.agents = agents.filter((a) => a.species === sp.id);
      for (let i = 0; i < grp.agents.length; i++) grp.phases[i] = grp.agents[i].phase;
      grp.mesh.count = grp.agents.length;
      const phaseAttr = grp.mesh.geometry.getAttribute('aPhase') as THREE.InstancedBufferAttribute;
      phaseAttr.needsUpdate = true;
      const white = new THREE.Color('#ffffff');
      const base = new THREE.Color(sp.color).lerp(white, 0.1);
      for (let i = 0; i < grp.agents.length; i++) grp.mesh.setColorAt(i, base);
      if (grp.mesh.instanceColor) grp.mesh.instanceColor.needsUpdate = true;
    }
  }

  // ────────────────────────────── 숨골 · 침수 ──────────────────────────────

  private rebuildSumgol(state: SceneState, restartAnim: boolean) {
    clearGroupDispose(this.sumgolGroup);
    this.floodSurfaces = [];
    this.sumgolPulses = [];
    this.sumgolMarkers = new THREE.Group();
    this.sumgolStream = null;
    this.sumgolGroup.add(this.sumgolMarkers);
    const active = state.layers.sumgol;
    const hd = state.hiddenDrain;
    const anyFlood = hd.mode === 'buried' && hd.zones.some((z) => z.levelM != null && z.maxDepthM > 0.025);
    // 비는 매몰 시나리오에서 침수가 발생할 때만 내린다(시각 효과)
    if (this.rain) this.rain.visible = active && anyFlood;
    if (!active) {
      this.floodAnimStart = performance.now();
      return;
    }
    const exag = state.exag;
    const finalH = state.scenario.finalH;

    // 숨골 표식: 부지 안(공항 건설 시 매몰)은 붉게 맥박치며, 부지 밖·보존 시에는 파랗게
    for (const p of SUMGGOL_POINTS) {
      const g = sampleHeight(finalH, p.x, p.z);
      const buried = hd.mode === 'buried' && p.inside;
      const y = Math.max(g, 0.8) * 0.001 * exag + 0.028;
      const ringMat = new THREE.MeshBasicMaterial({ color: buried ? '#ff3b30' : '#38bdf8', transparent: true, opacity: buried ? 0.95 : 0.95 });
      const ring = new THREE.Mesh(SUMGOL_RING_GEO, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(p.x, y, p.z);
      this.sumgolMarkers.add(ring);
      if (buried) this.sumgolPulses.push({ mesh: ring, mat: ringMat, phase: (p.x * 3.1 + p.z * 1.7) % 6.28 });
      const core = new THREE.Mesh(
        SUMGOL_CORE_GEO,
        new THREE.MeshBasicMaterial({ color: buried ? '#7f1d1d' : '#0e7490', side: THREE.DoubleSide }),
      );
      core.position.set(p.x, y + 0.004, p.z);
      this.sumgolMarkers.add(core);
    }

    // 온평천(모식): 보존 시 파란 실선, 매몰 시 흐릿한 회색선
    const streamPts = ONPYEONG_STREAM.map(([x, z]) => new THREE.Vector3(x, (Math.max(sampleHeight(finalH, x, z), 1) + 1.4) * 0.001 * exag, z));
    const streamLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(streamPts),
      new THREE.LineBasicMaterial({ color: hd.streamLost ? '#94a3b8' : '#38bdf8', transparent: true, opacity: hd.streamLost ? 0.28 : 0.9 }),
    );
    this.sumgolGroup.add(streamLine);
    this.sumgolStream = streamLine;

    // 침수 수면: 구역마다 물결 텍스처 원판 + 퍼져 나가는 물결 고리.
    // 수위는 아래→목표 수위로 차오르며(그릇 모델), 지형이 높은 곳은 물이 덮이지 않는다.
    const tex = this.ensureWaterTexture();
    for (const zn of hd.zones) {
      if (zn.levelM == null || zn.maxDepthM <= 0.025) continue;
      const group = new THREE.Group();
      group.position.set(zn.x, 0, zn.z);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        color: '#ffffff',
        emissive: '#1d4ed8',
        emissiveIntensity: 0.26,
        transparent: true,
        opacity: 0.86,
        roughness: 0.22,
        metalness: 0.12,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const water = new THREE.Mesh(getWaterGeo(zn.radiusKm), mat);
      water.rotation.x = -Math.PI / 2;
      water.renderOrder = 2;
      group.add(water);
      const rings: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }[] = [];
      for (let k = 0; k < 2; k++) {
        const rm = new THREE.MeshBasicMaterial({
          color: '#e0f2fe',
          transparent: true,
          opacity: 0.5,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const ring = new THREE.Mesh(FLOOD_RING_GEO, rm);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.012 + k * 0.003;
        ring.renderOrder = 3;
        group.add(ring);
        rings.push({ mesh: ring, mat: rm, phase: k / 2 });
      }
      this.sumgolGroup.add(group);
      this.floodSurfaces.push({
        zoneId: zn.id,
        group,
        water,
        mat,
        rings,
        fromM: zn.minM - 0.4,
        toM: zn.levelM,
        radiusKm: zn.radiusKm,
        phase: (zn.x * 1.3 + zn.z * 2.1) % 6.28,
      });
    }
    if (restartAnim) this.floodAnimStart = performance.now();
  }

  // ────────────────────────────── 라벨 ──────────────────────────────

  private rebuildLabels(state: SceneState) {
    const exag = state.exag;
    const defs: LabelDef[] = [];
    const show = state.layers.labels;

    if (show) {
      // 오름 라벨 — 현재 시나리오에서 잘리거나 장애물로 남는 오름이 우선순위를 가진다
      if (state.showOreum) state.scenario.stats.forEach((st) => {
        // 절취·저촉이 없는 오름(예: 은월봉 — OLS 권역 밖)은 지도 라벨을 띄우지 않는다.
        // 검토 목록·상세 카드에서만 맥락으로 확인할 수 있다.
        if (st.status === 'clear') return;
        const o = OREUMS.find((x) => x.id === st.id)!;
        let sub = '';
        let kind: string = st.status;
        if (st.status === 'cut') sub = `절취 ${Math.round(st.cutDepthM)}m`;
        else if (st.status === 'obstacle') sub = `미절취 · OLS +${Math.round(st.remainingObstacleM)}m`;
        else {
          sub = '영향 없음';
          kind = 'clear';
        }
        defs.push({
          id: `oreum-${o.id}`,
          kind: `oreum ${kind}`,
          title: o.name,
          sub,
          x: o.x,
          y: st.finalPeakM * 0.001 * exag + 0.12,
          z: o.z,
          oreumId: o.id,
          infoId: `oreum:${o.id}`,
          prio: 1,
        });
      });
      for (const lm of LANDMARKS) {
        defs.push({
          id: `lm-${lm.id}`,
          kind: 'landmark',
          title: lm.name,
          sub: lm.id === 'seongsan' ? '해발 약 182m · 세계자연유산' : lm.id === 'udo' ? '해발 약 86m · 성산 동쪽 섬' : undefined,
          x: lm.x,
          y: lm.heightM * 0.001 * exag + 0.1,
          z: lm.z,
          infoId: `landmark:${lm.id}`,
          prio: 0,
        });
      }
      // 성산읍 리 라벨 — 농지·마을 레이어가 켜졌을 때만 표시
      if (state.layers.landuse) {
        for (const v of SEONGSAN_VILLAGES) {
          defs.push({
            id: `village-${v.name}`,
            kind: 'village',
            title: v.name,
            x: v.x,
            y: Math.max(sampleHeight(state.scenario.finalH, v.x, v.z), 2) * 0.001 * exag + 0.16,
            z: v.z,
            prio: 1,
          });
        }
      }
      // 서식지가 아닌 일반 장소 라벨(혼인지 등). 서식지·핫스폿은 아래 HABITAT_SITES에서 한 번에 그린다.
      for (const pl of PLACES) {
        if (pl.kind === 'habitat') continue;
        const g = sampleHeight(state.scenario.finalH, pl.x, pl.z);
        defs.push({
          id: `place-${pl.id}`,
          kind: 'landmark',
          title: pl.name,
          sub: pl.sub,
          x: pl.x,
          y: Math.max(g, 2) * 0.001 * exag + 0.05,
          z: pl.z,
          prio: 2,
        });
      }
      // 서식지·핫스폿 라벨: 모두 같은 모양의 한 줄 라벨(부제 없음) + '모식' 배지.
      // 기본 상세 시점에서도 빠짐없이 보이도록 prio 0을 주고, 겹치면 지시선으로 비켜 배치한다.
      if (state.layers.hotspots) {
        for (const hs of HABITAT_SITES) {
          const g = sampleHeight(state.scenario.finalH, hs.x, hs.z);
          defs.push({
            id: `habitat-${hs.infoId}`,
            kind: 'habitat',
            title: hs.name,
            x: hs.x,
            y: Math.max(g, 2) * 0.001 * exag + 0.16,
            z: hs.z,
            infoId: hs.infoId,
            badge: hs.basis === 'observed' ? '관측' : undefined,
            prio: 0,
          });
        }
      }
      defs.push({
        id: 'airport',
        kind: 'airport',
        title: '제주 제2공항(계획)',
        sub: '활주로 01/19 · 3,200m × 45m · 표고 54m',
        x: 0.05,
        y: 54 * 0.001 * exag + 0.3,
        z: 0.15,
        infoId: 'airport2',
        prio: 0,
      });

      // 제주 전도(광역) 시점에서만 보이는 전도 라벨 — 상세 라벨과 자동으로 교체된다
      for (const site of JEJU_ISLAND.sites) {
        const p = toXZ(site.lat, site.lon);
        const isMajor = site.id === 'jeju-airport' || site.id === 'airport2';
        const isNatural = site.id === 'seongsan' || site.id === 'udo' || site.id === 'hallasan';
        const lift = isMajor ? 6.2 : site.id === 'hado' ? 5.0 : isNatural ? 3.4 : 2.6;
        const g = Math.max(0, jejuElevAt(p.x, p.z));
        defs.push({
          id: `isl-${site.id}`,
          kind: isMajor ? 'island-major' : isNatural ? 'island-nature' : 'island-city',
          title: site.name,
          sub: site.sub,
          x: p.x,
          y: g * 0.001 * exag + lift + 0.55,
          z: p.z,
          prio: 0,
        });
      }
      {
        const a = toXZ(33.50707, 126.49164); // 제주국제공항
        const b = toXZ(33.415, 126.8785); // 제2공항 예정지
        const dt = Math.hypot((33.50707 - 33.415) * 110.57, (126.49164 - 126.8785) * 92.85);
        defs.push({
          id: 'isl-distance',
          kind: 'island-distance',
          title: `직선거리 약 ${dt.toFixed(0)}km`,
          x: (a.x + b.x) / 2 - 0.6,
          y: ISLAND_MID_LIFT,
          z: (a.z + b.z) / 2 - 0.8,
          prio: 0,
        });
        defs.push({
          id: 'isl-area',
          kind: 'island-area',
          title: '상세 분석 영역 24km × 24km',
          x: EXTENT - 1.0,
          y: Math.max(0, jejuElevAt(EXTENT, EXTENT)) * 0.001 * exag + 0.8,
          z: EXTENT + 1.2,
          prio: 2,
        });
      }
    }

    if (state.layers.ols) {
      defs.push({
        id: 'ols',
        kind: 'ols',
        title: '수평표면 99m · 반경 4km',
        x: 2.83,
        y: 99 * 0.001 * exag + 0.03,
        z: -2.83,
        prio: 2,
      });
    }

    if (state.layers.paths) {
      const n = corridorXYZ('arr19', 3.4);
      defs.push({
        id: 'corridor-n',
        kind: 'path',
        title: '북측 접근·출발',
        x: n.x - 0.35,
        y: n.altM * 0.001 * exag + 0.12,
        z: n.z,
        prio: 2,
      });
      const s = corridorXYZ('arr01', 3.4);
      defs.push({
        id: 'corridor-s',
        kind: 'path',
        title: '남측 접근·출발',
        x: s.x - 0.35,
        y: s.altM * 0.001 * exag + 0.12,
        z: s.z,
        prio: 2,
      });
    }

    if (state.layers.labels && state.layers.sumgol) {
      const hd = state.hiddenDrain;
      for (const p of SUMGGOL_POINTS) {
        if (!p.label) continue;
        const g = sampleHeight(state.scenario.finalH, p.x, p.z);
        const buried = hd.mode === 'buried' && p.inside;
        defs.push({
          id: `sumgol-${p.id}`,
          kind: buried ? 'sumgol-buried' : 'sumgol',
          title: p.label,
          sub: buried ? '공항 건설 시 매몰' : '빗물 지하 배수',
          x: p.x,
          y: Math.max(g, 1) * 0.001 * exag + 0.2,
          z: p.z,
          badge: '모식',
          prio: 2,
        });
      }
      for (const zn of hd.zones) {
        if (zn.levelM == null || zn.maxDepthM <= 0.03) continue;
        defs.push({
          id: `flood-${zn.id}`,
          kind: 'flood',
          title: `${zn.name} 침수`,
          sub: `최대 약 ${zn.maxDepthM.toFixed(1)}m · ${zn.floodedAreaKm2.toFixed(2)}㎢`,
          x: zn.x,
          y: zn.levelM * 0.001 * exag + 0.22,
          z: zn.z,
          infoId: `zone:${zn.id}`,
          badge: '모식',
          prio: 0,
        });
      }
    }

    this.labels = defs;
    // DOM 재구성(문구·클래스가 바뀐 것만 갱신)
    const keep = new Set(defs.map((d) => d.id));
    for (const [id, el] of this.labelEls) {
      if (!keep.has(id)) {
        el.remove();
        this.labelEls.delete(id);
      }
    }
    for (const d of defs) {
      let el = this.labelEls.get(d.id);
      const clickableId = d.oreumId ? `oreum:${d.oreumId}` : d.infoId;
      const isClickable = !d.kind.startsWith('island-') && !!clickableId;
      if (!el) {
        el = document.createElement('div');
        el.dataset.id = d.id;
        if (isClickable) {
          el.style.pointerEvents = 'auto';
          el.style.cursor = 'pointer';
          el.addEventListener('click', (ev) => {
            ev.stopPropagation();
            const cur = this.labels.find((x) => x.id === d.id);
            if (!cur) return;
            if (cur.oreumId) this.cb.onSelectOreum(cur.oreumId);
            const iid = cur.oreumId ? `oreum:${cur.oreumId}` : cur.infoId;
            if (iid) this.cb.onSelectInfo?.(iid);
          });
          // 호버 시 해당 라벨을 최우선으로 다시 배치(다른 라벨에 가려져 있어도 드러남)
          el.addEventListener('mouseenter', () => {
            this.hoverLabelId = d.id;
            el!.classList.add('hovered');
            this.lastCamKey = '';
          });
          el.addEventListener('mouseleave', () => {
            if (this.hoverLabelId === d.id) this.hoverLabelId = null;
            el!.classList.remove('hovered');
            this.lastCamKey = '';
          });
        }
        this.labelLayer.appendChild(el);
        this.labelEls.set(d.id, el);
      }
      const baseCls = d.kind.startsWith('island-')
        ? `label island-label ${d.kind}` + (d.id === 'isl-airport2' ? ' is-site' : '')
        : `label label-${d.kind.split(' ').join(' label-')}` + (isClickable ? ' is-clickable' : '') + (d.badge ? ' has-badge' : '');
      const extra = (d.oreumId && state.selectedOreum === d.oreumId ? ' selected' : '') + (this.hoverLabelId === d.id ? ' hovered' : '');
      const cls = baseCls + extra;
      if (el.className !== cls) el.className = cls;
      const html = `<span class="lbl-title">${d.title}</span>${d.sub ? `<span class="lbl-sub">${d.sub}</span>` : ''}${d.badge ? `<span class="lbl-badge" title="모식도·개념 위치">${d.badge}</span>` : ''}`;
      if (el.dataset.html !== html) {
        el.innerHTML = html;
        el.dataset.html = html;
      }
      // 클릭 가능한 라벨(오름·서식지·공항·침수구역)만 포인터 이벤트를 받는다
      el.style.pointerEvents = isClickable ? 'auto' : 'none';
    }
    this.lastCamKey = '';
  }

  private refreshLabelSelection() {
    for (const d of this.labels) {
      if (!d.oreumId) continue;
      const el = this.labelEls.get(d.id);
      if (!el) continue;
      el.classList.toggle('selected', this.state?.selectedOreum === d.oreumId);
    }
  }

  // ────────────────────────────── 카메라/뷰 ──────────────────────────────

  setView(preset: ViewPreset) {
    const v = VIEWS[preset];
    const target = new THREE.Vector3(...v.target);
    const pos = new THREE.Vector3(...v.pos);
    // 세로 화면(모바일)에서는 장면이 좌우로 잘리지 않게 카메라를 뒤로 물린다
    if (preset === 'island' && this.camera.aspect < 1.25) {
      const k = Math.min(3.3, 1.25 / Math.max(0.4, this.camera.aspect));
      pos.sub(target).multiplyScalar(k).add(target);
    } else if ((preset === 'birds' || preset === 'flood' || preset === 'east' || preset === 'runway') && this.camera.aspect < 1.0) {
      const k = Math.min(1.8, 1.0 / Math.max(0.4, this.camera.aspect));
      pos.sub(target).multiplyScalar(k).add(target);
    }
    this.flyTo(pos, target, 1100);
  }

  /**
   * 시점 초기화 — 사용자가 드래그·줌·오름 포커스로 옮긴 카메라를 지정한 프리셋(보통 현재 주제의 기본 시점)으로 되돌린다.
   * setView와 같은 비행 애니메이션을 쓰되 의미를 분명히 하려고 별도 메서드로 노출한다.
   */
  resetView(preset: ViewPreset) {
    this.setView(preset);
  }

  /**
   * 지도 위 +/− 버튼용 확대·축소.
   * 바라보는 중심(controls.target)은 그대로 두고 카메라만 시선 방향으로 factor배 움직인다.
   * factor < 1 이면 확대(가까이), factor > 1 이면 축소(멀리). 거리는 OrbitControls의 최소·최대 거리 안에서만 바뀐다.
   */
  zoomBy(factor: number) {
    if (!Number.isFinite(factor) || factor <= 0) return;
    const target = this.controls.target.clone();
    const offset = this.camera.position.clone().sub(target);
    const dist = offset.length();
    if (dist < 1e-4) return;
    const next = Math.min(this.controls.maxDistance, Math.max(this.controls.minDistance, dist * factor));
    if (Math.abs(next - dist) < 1e-4) return; // 이미 한계 거리
    const toPos = offset.multiplyScalar(next / dist).add(target);
    // 짧게 이어서 움직여 버튼을 연달아 눌러도 장면이 튀지 않게 한다
    this.flyTo(toPos, target, 260);
  }

  /** 확대 버튼 — 조금 더 가까이 */
  zoomIn() {
    this.zoomBy(0.78);
  }

  /** 축소 버튼 — 조금 더 멀리 */
  zoomOut() {
    this.zoomBy(1 / 0.78);
  }

  focusOreum(id: string) {
    const st = this.state?.scenario.stats.find((s) => s.id === id);
    const o = OREUMS.find((x) => x.id === id);
    if (!st || !o) return;
    const exag = this.state?.exag ?? 3;
    const peak = Math.max(st.finalPeakM, 60) * 0.001 * exag;
    const camX = o.x + 3.0;
    const camZ = o.z + 3.9;
    this.flyTo(new THREE.Vector3(camX, peak + 2.5, camZ), new THREE.Vector3(o.x, peak * 0.45, o.z), 1000);
  }

  flyTo(toPos: THREE.Vector3, toTarget: THREE.Vector3, dur: number) {
    this.camAnim = {
      fromPos: this.camera.position.clone(),
      toPos,
      fromTarget: this.controls.target.clone(),
      toTarget,
      start: performance.now(),
      dur,
    };
  }

  setAutoRotate(on: boolean) {
    this.controls.autoRotate = on;
  }

  // ────────────────────────────── 입력 ──────────────────────────────

  private onPointerDown = (e: PointerEvent) => {
    this.downPos = { x: e.clientX, y: e.clientY };
  };

  private pick(e: PointerEvent): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickMeshes, false);
    return hits.length ? (hits[0].object.userData.oreumId as string) : null;
  }

  private onPointerMove = (e: PointerEvent) => {
    if (e.buttons !== 0) return;
    const id = this.pick(e);
    this.renderer.domElement.style.cursor = id ? 'pointer' : 'grab';
    this.cb.onHoverOreum(id);
  };

  private onPointerUp = (e: PointerEvent) => {
    const moved = Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y);
    if (moved > 5) return;
    const id = this.pick(e);
    this.cb.onSelectOreum(id);
  };

  // ────────────────────────────── 루프 ──────────────────────────────

  private onResize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w === 0 || h === 0) return;
    this.viewW = w;
    this.viewH = h;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.lastCamKey = '';
  }

  private loop = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.lastT) / 1000);
    this.lastT = now;
    this.time += dt;

    // 카메라 이동 애니메이션
    if (this.camAnim) {
      const a = this.camAnim;
      const t = clamp((now - a.start) / a.dur, 0, 1);
      const k = easeInOutCubic(t);
      this.camera.position.lerpVectors(a.fromPos, a.toPos, k);
      this.controls.target.lerpVectors(a.fromTarget, a.toTarget, k);
      if (t >= 1) this.camAnim = null;
    }

    this.controls.update();

    // 멀리서 제주 전도를 볼 때는 안개를 옅게 해 섬 전체가 보이게 한다(가까운 시점은 기존 그대로)
    const viewDist = this.camera.position.distanceTo(this.controls.target);
    {
      const tFog = clamp01((viewDist - 26) / 70);
      (this.scene.fog as THREE.FogExp2).density = 0.0105 + (0.0015 - 0.0105) * tFog;
    }

    const state = this.state;
    if (state) {
      this.applyEmphasis(viewDist);
      // 항공기
      const exag = state.exag;
      this.aircraftPoses.length = 0;
      for (const a of this.aircraft) {
        const tau = (this.time + a.offset) % a.period;
        const p = aircraftPose(a.op, tau);
        a.group.visible = p.visible;
        if (!p.visible) continue;
        a.group.position.set(p.x, p.altM * 0.001 * exag, p.z);
        const ahead = aircraftPose(a.op, tau + 0.08);
        const dir = this.tmpVec2.set(ahead.x - p.x, 0, ahead.z - p.z);
        if (dir.lengthSq() > 1e-8) {
          a.group.lookAt(p.x + dir.x, p.altM * 0.001 * exag + (ahead.altM - p.altM) * 0.001 * exag, p.z + dir.z);
        }
        this.aircraftPoses.push({ x: p.x, z: p.z, altM: p.altM });
      }

      // 조류 에이전트 — 종군별 실루엣으로 그리며, 항공기와 접촉 가능한 거리의 새만 붉게 강조
      if (this.birdUniforms) this.birdUniforms.value = this.time;
      if (state.layers.birds && this.agents.length) {
        const dummy = this.tmpObj;
        const danger = new THREE.Color('#ff2d3f');
        const warn = new THREE.Color('#ff8a1f');
        const white = new THREE.Color('#ffffff');
        const ringColor = new THREE.Color();
        const ringDummy = this.tmpRingObj;
        // 멀리서 보는 시점일수록 경고 원을 조금 키워 화면에서 충분히 보이게 한다
        const ringDistBoost = clamp(viewDist / 8, 1.2, 4);
        for (const sp of BIRD_SPECIES) {
          const grp = this.birdGroups[sp.id];
          if (!grp.agents.length) {
            grp.ringMesh.count = 0;
            continue;
          }
          const baseColor = new THREE.Color(sp.color).lerp(white, 0.1);
          let ringCount = 0;
          for (let i = 0; i < grp.agents.length; i++) {
            const ag = grp.agents[i];
            const ang = ag.phase + this.time * ag.speed;
            const rad = ag.radius * (1 + 0.35 * Math.sin(ang * 1.3 + ag.phase2));
            const x = ag.hx + Math.cos(ang) * rad;
            const z = ag.hz + Math.sin(ang) * rad;
            const altM = ag.altBase + 9 * Math.sin(ang * 1.7 + ag.phase2);
            const y = altM * 0.001 * exag;
            const tx = -Math.sin(ang) * ag.speed;
            const tz = Math.cos(ang) * ag.speed;
            dummy.position.set(x, Math.max(0.02, y), z);
            // 살짝 기울이며 날갯짓(셰이더)과 함께 활공하는 느낌
            dummy.rotation.set(Math.sin(this.time * 3 + ag.phase) * 0.08, Math.atan2(tx, tz), Math.sin(this.time * 7 + ag.phase) * 0.22);
            dummy.scale.setScalar(ag.scale);
            dummy.updateMatrix();
            grp.mesh.setMatrixAt(i, dummy.matrix);
            let near = false;
            for (const ap of this.aircraftPoses) {
              if (Math.abs(altM - ap.altM) <= BIRD_CONTACT_ALT_M && Math.hypot(x - ap.x, z - ap.z) <= BIRD_CONTACT_KM) {
                near = true;
                break;
              }
            }
            grp.mesh.setColorAt(i, near ? danger.clone().lerp(warn, (i % 5) / 10) : baseColor);
            if (near) {
              // 붉은 새를 중심으로 수평으로 퍼지는 도넛형 원 2겹 — 바깥으로 갈수록 커지고 옅어진다
              for (let k = 0; k < 2; k++) {
                const ph = (this.time * 1.35 + ag.phase2 * 0.37 + k * 0.5) % 1;
                const rad = (0.12 + 0.46 * ph) * ringDistBoost * (0.8 + 0.3 * ag.scale);
                ringDummy.position.set(x, Math.max(0.025, y + 0.004 + k * 0.003), z);
                ringDummy.rotation.set(-Math.PI / 2, 0, 0);
                ringDummy.scale.set(rad, rad, 1);
                ringDummy.updateMatrix();
                grp.ringMesh.setMatrixAt(ringCount, ringDummy.matrix);
                const fade = Math.pow(1 - ph, 1.3);
                ringColor.copy(danger).multiplyScalar(0.3 + 0.85 * fade);
                grp.ringMesh.setColorAt(ringCount, ringColor);
                ringCount++;
              }
            }
          }
          grp.mesh.instanceMatrix.needsUpdate = true;
          if (grp.mesh.instanceColor) grp.mesh.instanceColor.needsUpdate = true;
          grp.ringMesh.count = ringCount;
          grp.ringMesh.instanceMatrix.needsUpdate = true;
          if (grp.ringMesh.instanceColor) grp.ringMesh.instanceColor.needsUpdate = true;
        }
      }
      for (const sp of BIRD_SPECIES) {
        const grp = this.birdGroups[sp.id];
        grp.ringMesh.visible = grp.mesh.visible && grp.ringMesh.count > 0;
      }

      // 장애물 마커 펄스
      const pulse = 0.8 + 0.2 * Math.sin(this.time * 4);
      this.obstacleGroup.children.forEach((c) => {
        if ((c as THREE.Mesh).isMesh) c.scale.setScalar(pulse);
      });

      // ── 버드스트라이크: 히트맵 점멸 + 위험 경보 링 퍼짐 ──────────
      if (this.heatPoints) {
        const pm = this.heatPoints.material as THREE.PointsMaterial;
        pm.opacity = 0.72 + 0.26 * (0.5 + 0.5 * Math.sin(this.time * 3.4));
        pm.size = this.empKey === 'heat' ? 0.17 : 0.095;
      }
      const hazardBoost = this.empKey === 'hazards' ? 1.35 : 1;
      for (const h of this.hazardRings) {
        const ph = (this.time * (this.empKey === 'hazards' ? 0.8 : 0.5) + h.phase) % 1;
        // 영향권 안쪽(0.25R)에서 바깥 테두리(R)까지 퍼지며 옅어진다
        const sc = h.base * (0.25 + 0.75 * ph);
        h.mesh.scale.set(sc, sc, 1);
        h.mat.opacity = Math.min(1, Math.pow(1 - ph, 1.25) * 0.85 * hazardBoost);
      }

      // ── 숨골·침수: 수위 상승 + 물결 고리 + 비 + 매몰 표식 맥박 ────
      const pulseAmp = this.empKey === 'buried' ? 0.85 : 0.34;
      for (const p of this.sumgolPulses) {
        const w = 0.5 + 0.5 * Math.sin(this.time * 4.4 + p.phase);
        const sc = 1 + pulseAmp * w;
        p.mesh.scale.set(sc, sc, sc);
        p.mat.opacity = 0.55 + 0.42 * w;
      }
      if (this.floodSurfaces.length) {
        // 카메라 이동(약 1.1초)이 끝날 무렵부터 물이 차오르기 시작하도록 0.42초 지연 후 3.2초 동안 상승
        const fk = clamp01((now - this.floodAnimStart - 420) / 3200);
        const ease = easeInOutCubic(fk);
        if (this.floodWaterTex) {
          this.floodWaterTex.offset.x = (this.time * 0.022) % 1;
          this.floodWaterTex.offset.y = (this.time * 0.014) % 1;
        }
        for (const f of this.floodSurfaces) {
          const lvl = f.fromM + (f.toM - f.fromM) * ease;
          f.group.position.y = lvl * 0.001 * exag + 0.004;
          const shimmer = 0.5 + 0.5 * Math.sin(this.time * 2.6 + f.phase);
          const empWater = this.empKey === 'water' || this.empKey === 'ripple';
          f.mat.emissiveIntensity = empWater ? 0.34 + 0.2 * shimmer : 0.2 + 0.16 * shimmer;
          f.mat.opacity = Math.min(1, 0.86 * Math.min(1, ease * 2.5) * (0.93 + 0.07 * shimmer) * (empWater ? 1.12 : 1));
          const ringBoost = this.empKey === 'ripple' ? 1.9 : this.empKey === 'water' ? 1.25 : 1;
          for (const r of f.rings) {
            const ph = (this.time * (this.empKey === 'ripple' ? 0.62 : 0.42) + r.phase) % 1;
            const sc = f.radiusKm * 0.42 * (0.25 + 0.75 * ph);
            r.mesh.scale.set(sc, sc, 1);
            r.mat.opacity = Math.min(1, Math.pow(1 - ph, 1.4) * 0.5 * Math.min(1, ease * 2) * ringBoost);
          }
        }
      }
      if (this.rain && this.rain.visible && this.rainSeeds) {
        const pos = this.rain.geometry.getAttribute('position') as THREE.BufferAttribute;
        const arr = pos.array as Float32Array;
        const N = this.rainSeeds.length / 4;
        const TOP = 0.26;
        for (let i = 0; i < N; i++) {
          const x0 = this.rainSeeds[i * 4];
          const z0 = this.rainSeeds[i * 4 + 1];
          const ph = this.rainSeeds[i * 4 + 2];
          const spd = this.rainSeeds[i * 4 + 3];
          const t = (this.time * 0.55 * spd + ph) % 1;
          const y = TOP * (1 - t);
          const x = x0 + Math.sin(this.time * 0.6 + i) * 0.08;
          arr[i * 6] = x;
          arr[i * 6 + 1] = y + 0.014;
          arr[i * 6 + 2] = z0;
          arr[i * 6 + 3] = x - 0.008;
          arr[i * 6 + 4] = y;
          arr[i * 6 + 5] = z0 + 0.004;
        }
        pos.needsUpdate = true;
      }

      // 라벨 위치 갱신
      this.updateLabelPositions();
    }

    this.renderer.render(this.scene, this.camera);
  };

  /**
   * 라벨 배치: LOD(거리 단계별 노출) + 2D 충돌 회피(우선순위 낮은 라벨은 오프셋 또는 숨김) + 지시선.
   * 카메라·화면 크기·호버 상태가 그대로면 DOM 갱신을 통째로 건너뛴다.
   */
  private updateLabelPositions() {
    const w = this.viewW;
    const h = this.viewH;
    const cam = this.camera;
    const emp = this.state?.emphasize ?? null;
    const camKey = `${w}|${h}|${cam.position.x.toFixed(4)},${cam.position.y.toFixed(4)},${cam.position.z.toFixed(4)}|${cam.quaternion.x.toFixed(5)},${cam.quaternion.y.toFixed(5)},${cam.quaternion.z.toFixed(5)},${cam.quaternion.w.toFixed(5)}|${this.hoverLabelId ?? ''}|${emp ?? ''}`;
    if (camKey === this.lastCamKey) return;
    this.lastCamKey = camKey;
    const v = this.tmpVec;
    const sel = this.state?.selectedOreum ?? null;
    // 카메라가 예정지에서 멀어지면(광역 시점) 상세 라벨을 숨기고 전도 라벨만 보여준다
    const camDist = cam.position.distanceTo(this.controls.target);
    const farMode = camDist > 46;
    if (this.detailAreaLine) this.detailAreaLine.visible = farMode;
    // LOD: 가까이(15.5km 이내) 확대했을 때만 세부 라벨(prio 2)을 노출한다.
    // 범례에서 '⚠ 라벨'을 강조하는 동안에는 거리와 무관하게 서식지 라벨을 보여준다.
    const showLow = camDist < 15.5 || emp === 'hotspots';
    // 상단 바·하단 타임라인 높이(--tl-h)에 맞춘 안전 여백
    const tlVar = parseFloat(document.documentElement.style.getPropertyValue('--tl-h'));
    const tlH = Number.isFinite(tlVar) ? tlVar : w < 700 ? 54 : 104;
    // 데스크톱은 타임라인 위에 뜨는 지도 안내 배지(약 34px + 여백)까지 피해 라벨을 배치한다
    const bottomReserve = w < 700 ? tlH + 78 : tlH + 80;
    const maxBottom = h - bottomReserve;
    const minTop = w < 700 ? (this.state?.showWelcome ? 322 : 116) : w < 1120 ? 166 : 142;

    const rank = (d: LabelDef): number => {
      if (d.id === this.hoverLabelId) return -1;
      // 범례에서 서식지·핫스폿을 강조하는 동안에는 서식지 라벨이 다른 라벨보다 먼저 자리를 잡는다
      if (emp === 'hotspots' && d.kind === 'habitat') return 0;
      if (d.oreumId && d.oreumId === sel) return 0;
      if (d.kind.startsWith('island-')) {
        if (!farMode) return 99;
        if (d.id === 'isl-airport2') return 0;
        if (d.id === 'isl-jeju-airport') return 1;
        if (d.kind === 'island-distance') return 5;
        return 2;
      }
      if (d.prio === 0) {
        if (d.id === 'airport') return 1;
        if (d.kind === 'flood') return 2;
        return 3;
      }
      if (d.kind.startsWith('oreum')) return d.kind.includes('cut') || d.kind.includes('obstacle') ? 4 : 5;
      if (d.kind === 'village') return 5.5;
      if (d.kind === 'landmark' || d.kind === 'habitat') return 6;
      if (d.kind === 'ols' || d.kind === 'path') return 7;
      return 8;
    };
    const order = [...this.labels].sort((a, b) => rank(a) - rank(b));
    const placed: { x0: number; y0: number; x1: number; y1: number }[] = [];
    const hide = (el: HTMLDivElement) => {
      el.style.opacity = '0';
      el.style.pointerEvents = 'none';
      el.classList.remove('has-leader');
    };

    for (const d of order) {
      const el = this.labelEls.get(d.id);
      if (!el) continue;
      const isIslandLabel = d.kind.startsWith('island-');
      const isFocus = d.id === this.hoverLabelId || !!(d.oreumId && d.oreumId === sel);
      if (isIslandLabel !== farMode) {
        hide(el);
        continue;
      }
      if (!isFocus) {
        if (farMode && d.prio > 0) {
          hide(el);
          continue;
        }
        // 전경·중거리에서는 핵심 라벨만, 세부 라벨은 확대 시에만
        if (!farMode && d.prio === 2 && !showLow) {
          hide(el);
          continue;
        }
      }
      v.set(d.x, d.y, d.z).project(cam);
      const visible = v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.07 && Math.abs(v.y) < 1.1;
      if (!visible) {
        hide(el);
        continue;
      }
      const px = ((v.x + 1) / 2) * w;
      const pyBase = ((1 - v.y) / 2) * h;
      const isIslandLabelNeed = isIslandLabel;
      const titlePx = d.kind.startsWith('oreum') || d.id === 'airport' || d.kind === 'island-major' ? 10.6 : d.kind === 'village' ? 9.6 : 9.5;
      const subPx = 8.3;
      const lw = Math.max(d.title.length * titlePx, (d.sub?.length ?? 0) * subPx) + 18 + (d.badge ? 14 : 0);
      const isFixed = d.kind === 'island-distance' || d.kind === 'island-area' || ((d.prio === 0 || isIslandLabelNeed) && !d.oreumId && d.kind !== 'flood');
      const lh = isFixed || !d.sub ? 22 : 36;

      // 충돌 회피: 위로 조금씩 올려 빈 자리를 찾고, 끝내 겹치면(우선순위가 낮은 라벨) 숨긴다
      let off = 0;
      let ok = false;
      const maxTries = isFocus || isFixed ? 4 : d.prio === 0 ? 4 : d.prio === 1 ? 3 : 2;
      for (let k = 0; k < maxTries; k++) {
        const cand = -k * (lh + 6);
        const r = { x0: px - lw / 2 - 3, y0: pyBase + cand - lh - 3, x1: px + lw / 2 + 3, y1: pyBase + cand + 3 };
        const hit = placed.some((p) => !(r.x1 < p.x0 || r.x0 > p.x1 || r.y1 < p.y0 || r.y0 > p.y1));
        if (!hit) {
          off = cand;
          placed.push(r);
          ok = true;
          break;
        }
      }
      if (!ok) {
        hide(el);
        continue;
      }
      // 화면 위·아래 여백(상단 바, 타임라인) 안으로 보정
      let py = pyBase + off;
      if (py - lh < minTop) py = minTop + lh;
      if (py > maxBottom) py = maxBottom;
      off = py - pyBase;

      el.style.opacity = '';
      el.style.pointerEvents = el.classList.contains('is-clickable') ? 'auto' : 'none';
      el.style.transform = `translate(-50%, -100%) translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`;
      // 라벨이 기준점에서 떨어져 올라간 경우 얇은 지시선으로 연결
      if (off < -6) {
        el.classList.add('has-leader');
        el.style.setProperty('--lead', `${Math.min(160, Math.round(-off))}px`);
      } else {
        el.classList.remove('has-leader');
      }
    }
  }

  /**
   * 범례 호버 연동: 강조할 기호(emphasize)가 있으면 나머지 레이어를 잠시 숨기고 해당 레이어만 키운다.
   * null이면 평소 상태로 복귀한다.
   */
  private applyEmphasis(dist: number) {
    const st = this.state;
    if (!st) return;
    const emp = st.emphasize ?? null;
    this.empKey = emp;
    const isBirdEmp = emp === 'heat' || emp === 'hazards' || emp === 'birds' || emp === 'hotspots';
    const isFloodEmp = emp === 'water' || emp === 'ripple' || emp === 'buried' || emp === 'keep' || emp === 'stream';

    // 버드스트라이크 레이어
    const showHeat = st.layers.heatmap && dist < 46 && (!isBirdEmp || emp === 'heat');
    if (this.heatPoints) this.heatPoints.visible = showHeat;
    this.hazardGroup.visible = !!st.layers.heatmap && (!isBirdEmp || emp === 'hazards');
    for (const sp of BIRD_SPECIES) {
      this.birdGroups[sp.id].mesh.visible = st.layers.birds && dist < 46 && (!isBirdEmp || emp === 'birds');
    }

    // 숨골·침수 레이어
    const showMarkers = st.layers.sumgol && (!isFloodEmp || emp === 'buried' || emp === 'keep' || emp === 'stream');
    this.sumgolMarkers.visible = showMarkers;
    if (this.sumgolStream) this.sumgolStream.visible = !!st.layers.sumgol && (!isFloodEmp || emp === 'stream' || emp === 'buried' || emp === 'keep');
    const showWater = !isFloodEmp || emp === 'water' || emp === 'ripple';
    for (const f of this.floodSurfaces) f.group.visible = showWater;
    if (this.rain) {
      this.rain.visible = !!st.layers.sumgol && st.hiddenDrain.mode === 'buried' && st.hiddenDrain.zones.some((z) => z.levelM != null && z.maxDepthM > 0.025) && !isFloodEmp;
    }

    // 라벨 강조: 기호를 강조할 때는 다른 라벨을 흐리게, '⚠ 라벨'을 강조하면 서식지 라벨만 밝게
    const dim = (isBirdEmp && emp !== 'hotspots') || isFloodEmp;
    this.labelLayer.classList.toggle('labels-dim', dim);
    this.labelLayer.classList.toggle('labels-emph-hotspots', emp === 'hotspots');
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.resizeObs.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.labelLayer.remove();
  }
}

// ────────────────────────────── 헬퍼 ──────────────────────────────

interface XYZ {
  x: number;
  z: number;
  altM: number;
  groundM: number;
}

/** 비행경로 상의 위치 (지면 고도는 54m로 근사) */
function corridorXYZ(op: 'arr19' | 'dep01' | 'arr01' | 'dep19', s: number): XYZ {
  const half = SITE.runway.halfLengthKm;
  const north = op === 'arr19' || op === 'dep01';
  const dep = op === 'dep01' || op === 'dep19';
  const z = north ? -half - s : half + s;
  const x = dep ? (north ? -0.1 : 0.1) * Math.max(0, s - 1.5) : 0.55 * smoothstep(1.0, 4.4, s);
  const altM = SITE.aerodromeElevationM + SITE.flight.thresholdHeightM + (dep ? 80 : 52.4) * s;
  return { x, z, altM, groundM: SITE.aerodromeElevationM };
}

const ANIM_PERIOD = 15;
/** 항공기 애니메이션 궤적. tau는 0..15초 주기 내 시간 */
function aircraftPose(op: 'arr19' | 'dep01' | 'arr01' | 'dep19', tau: number): { x: number; z: number; altM: number; visible: boolean } {
  const half = SITE.runway.halfLengthKm;
  const north = op === 'arr19' || op === 'dep01';
  const sgn = north ? -1 : 1;
  const S = SITE.flight.corridorKm;
  const ae = SITE.aerodromeElevationM;
  if (op === 'arr19' || op === 'arr01') {
    // 착륙: 0~11초 접근(4.4km → 0), 11~12.6초 지상 활주, 이후 숨김
    if (tau > 12.8) return { x: 0, z: 0, altM: 0, visible: false };
    if (tau <= 11) {
      const s = S * (1 - tau / 11);
      const p = corridorXYZ(op, s);
      return { x: p.x, z: n3(p.z), altM: p.altM, visible: true };
    }
    const tt = (tau - 11) / 1.8; // 0..1
    const s = -1.05 * (1 - Math.pow(1 - tt, 2)); // 점점 느려지며 활주
    return { x: 0, z: sgn * (half + s), altM: ae + 2, visible: true };
  }
  // 출발: 0~2.5초 지상 활주(-0.95km → 0), 2.5~12.5초 상승(0 → 4.5km), 이후 숨김
  if (tau > 12.6) return { x: 0, z: 0, altM: 0, visible: false };
  if (tau <= 2.5) {
    const tt = tau / 2.5;
    const s = -0.95 * (1 - Math.pow(tt, 1.7));
    return { x: 0, z: sgn * (half + s), altM: ae + 2, visible: true };
  }
  const tt = (tau -2.5) / 10;
  const s = S * tt;
  const p = corridorXYZ(op, s);
  return { x: p.x, z: p.z, altM: p.altM, visible: true };
}

function n3(v: number): number {
  return v;
}

/** base64 → Uint8Array (브라우저·Node 공통) */
function decodeBase64Bytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * 종군별 새 실루엣 지오메트리 (v0.13).
 *  - gull: 길고 뒤로 쓸린 날씬한 날개(활공형)
 *  - migrant: 긴 목·몸통, 앞뒤로 곧게 뻗은 직선 날개(도요·오리형)
 *  - resident: 짧고 둥근 몸통, 짧은 둥근 날개와 부채꼬리(소형 텃새형)
 *  - raptor: 넓은 몸통과 폭 넓은 직사각형 날개(맹금형)
 * 로컬 +z가 진행 방향, x가 날개폭. aFlex는 날개 퍼덕임 진폭(0=몸통·날개 뿌리, 1=날개 끝).
 */
function makeBirdGeometry(kind: BirdId): THREE.BufferGeometry {
  const prof = {
    gull: { nose: 0.09, tail: -0.088, bw: 0.022, bh: 0.022, span: 0.132, sweep: 0.06, chord: [0.08, 0.072, 0.014], waist: [0.06, 0.074], fan: 0 },
    migrant: { nose: 0.132, tail: -0.108, bw: 0.019, bh: 0.019, span: 0.118, sweep: 0.02, chord: [0.07, 0.078, 0.034], waist: [0.06, 0.085], fan: 0 },
    resident: { nose: 0.07, tail: -0.07, bw: 0.025, bh: 0.024, span: 0.092, sweep: 0.012, chord: [0.072, 0.064, 0.036], waist: [0.055, 0.058], fan: 0.04 },
    raptor: { nose: 0.082, tail: -0.072, bw: 0.03, bh: 0.026, span: 0.172, sweep: 0.008, chord: [0.092, 0.1, 0.056], waist: [0.07, 0.095], fan: 0.028 },
  }[kind];
  const pos: number[] = [];
  const flex: number[] = [];
  type V = [number, number, number];
  const tri = (a: V, fa: number, b: V, fb: number, c: V, fc: number) => {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    flex.push(fa, fb, fc);
  };
  // 몸통: 앞(머리) → 뒤(꼬리)로 이어지는 다이아몬드 단면
  const nose: V = [0, 0.002, prof.nose];
  const tail: V = [0, 0.006, prof.tail];
  const ring: V[] = [
    [0, prof.bh, 0.004], // 등
    [prof.bw, 0.002, 0.002], // 오른쪽
    [0, -prof.bh * 0.65, 0.004], // 배
    [-prof.bw, 0.002, 0.002], // 왼쪽
  ];
  for (let i = 0; i < 4; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % 4];
    tri(nose, 0, b, 0, a, 0);
    tri(tail, 0, a, 0, b, 0);
  }
  // 꼬리 부채(텃새·맹금): 꼬리 끝에서 뒤로 펼쳐지는 납작한 삼각형
  if (prof.fan > 0) {
    const tz = prof.tail + 0.012;
    const t0: V = [0, 0.004, tz];
    const l: V = [-prof.fan, 0.004, tz - 0.055];
    const r: V = [prof.fan, 0.004, tz - 0.055];
    tri(t0, 0, l, 0, r, 0);
    tri(t0, 0, r, 0, l, 0);
  }
  // 날개: 뿌리·중간·끝 3단면. 종군별 날개폭·후퇴각·시위길이·끝 모양이 다르다.
  const F = [0, 0.62, 1];
  const xs = [0.008, prof.waist[0], prof.span];
  for (const s of [-1, 1]) {
    const L: V[] = [];
    const T: V[] = [];
    for (let k = 0; k < 3; k++) {
      const f = k === 0 ? 0 : k === 1 ? prof.waist[1] / prof.span : 1;
      const x = xs[k] * s;
      const y = 0.005 + (kind === 'raptor' ? 0.008 : 0.003) * f;
      const zc = k === 0 ? 0.002 : -prof.sweep * Math.pow(f, 1.3) + (kind === 'resident' ? 0.012 * f : 0);
      L.push([x, y, zc + prof.chord[k] * 0.5]);
      T.push([x, y, zc - prof.chord[k] * 0.5]);
    }
    for (let k = 0; k < 2; k++) {
      tri(L[k], F[k], T[k], F[k], L[k + 1], F[k + 1]);
      tri(L[k + 1], F[k + 1], T[k], F[k], T[k + 1], F[k + 1]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aFlex', new THREE.Float32BufferAttribute(flex, 1));
  return geo;
}

interface WingSection {
  /** 날개 단면의 스팬 방향 위치(+X = 기체 왼쪽) */
  x: number;
  /** 상반각(위로 꺾인 높이) */
  y: number;
  /** 앞전 z */
  zLE: number;
  /** 뒷전 z */
  zTE: number;
  /** 두께 */
  t: number;
}

/** 테이퍼·후퇴 날개를 단면(앞전·뒷전·두께)들을 이어 붙여 만든다. sign=+1 왼쪽(+X), -1 오른쪽(-X) */
function buildWingGeometry(secs: WingSection[], sign: 1 | -1): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  for (const s of secs) {
    const x = s.x * sign;
    const h = s.t / 2;
    // 단면 4점: 앞전 위 → 뒷전 위 → 뒷전 아래 → 앞전 아래
    pos.push(x, s.y + h, s.zLE, x, s.y + h, s.zTE, x, s.y - h, s.zTE, x, s.y - h, s.zLE);
  }
  for (let i = 0; i < secs.length - 1; i++) {
    const p = i * 4;
    const q = p + 4;
    for (let k = 0; k < 4; k++) {
      const k2 = (k + 1) % 4;
      idx.push(p + k, q + k, q + k2, p + k, q + k2, p + k2);
    }
  }
  const last = (secs.length - 1) * 4;
  idx.push(0, 2, 1, 0, 3, 2, last, last + 1, last + 2, last, last + 2, last + 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** (z, y) 단면을 X축 두께로 압출한 꼬리날개·윙렛용 지오메트리(볼록 다각형). z가 음수면 기체 뒤쪽이다. */
function buildPrismX(poly: [number, number][], thick: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const n = poly.length;
  for (const s of [-1, 1]) for (const [z, y] of poly) pos.push((s * thick) / 2, y, z);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    idx.push(i, j, n + j, i, n + j, n + i);
  }
  for (let k = 1; k < n - 1; k++) idx.push(0, k, k + 1, n, n + k + 1, n + k);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 지도 위 항공기 모델 — 흰색 여객기.
 * 동체(라테: 꼬리 콘 → 원통 → 뾰족한 기수) · 후퇴 주익 + 윙렛 · 수평·수직 꼬리날개 ·
 * 날개 밑 엔진 2기(흡입구·배기 콘) · 조종석 유리 · 객실 창문 · 항법등(좌현 적색 / 우현 녹색 / 꼬리 백색).
 * 어두운 지형·야간 조명에서도 또렷하게 보이도록 자체 발광을 조금 섞은 흰색 재질을 쓴다.
 * 전방은 +Z, 위는 +Y, 왼쪽(좌현)은 +X.
 */
function makeAircraft(): THREE.Group {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.3,
    metalness: 0.08,
    emissive: '#eef5ff',
    emissiveIntensity: 0.52,
    side: THREE.DoubleSide,
  });
  const silver = new THREE.MeshStandardMaterial({
    color: '#dbe6f6',
    roughness: 0.42,
    metalness: 0.15,
    emissive: '#b9cbe6',
    emissiveIntensity: 0.3,
    side: THREE.DoubleSide,
  });
  const accent = new THREE.MeshStandardMaterial({
    color: '#22d3ee',
    roughness: 0.34,
    metalness: 0.12,
    emissive: '#0e9fb5',
    emissiveIntensity: 0.55,
    side: THREE.DoubleSide,
  });
  const glass = new THREE.MeshStandardMaterial({ color: '#0a1526', roughness: 0.12, metalness: 0.55, emissive: '#16304f', emissiveIntensity: 0.3 });
  const dark = new THREE.MeshStandardMaterial({ color: '#263349', roughness: 0.5, metalness: 0.4 });
  const lightRed = new THREE.MeshBasicMaterial({ color: '#ff3b3b', toneMapped: false });
  const lightGreen = new THREE.MeshBasicMaterial({ color: '#34ff7a', toneMapped: false });
  const lightWhite = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });

  // ── 동체 (라테: y축으로 회전 → rotateX로 +Y를 +Z(기수)로) ──
  const profile: [number, number][] = [
    [0, -0.152],
    [0.005, -0.15],
    [0.01, -0.137],
    [0.0145, -0.117],
    [0.017, -0.084],
    [0.0185, -0.03],
    [0.019, 0.03],
    [0.0188, 0.072],
    [0.0176, 0.096],
    [0.0148, 0.116],
    [0.0098, 0.135],
    [0.0042, 0.146],
    [0, 0.151],
  ];
  const fusGeo = new THREE.LatheGeometry(
    profile.map(([r, z]) => new THREE.Vector2(r, z)),
    30,
  );
  fusGeo.rotateX(Math.PI / 2);
  g.add(new THREE.Mesh(fusGeo, white));

  // 조종석 유리(기수 위쪽의 어두운 캐노피)
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), glass);
  canopy.scale.set(0.0138, 0.006, 0.017);
  canopy.position.set(0, 0.0112, 0.108);
  g.add(canopy);
  // 기수 아래 작은 레이돔(회색)
  const radome = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 10, 8), silver);
  radome.scale.set(1, 0.8, 1.6);
  radome.position.set(0, -0.006, 0.132);
  g.add(radome);

  // 객실 창문(양쪽 9개씩)
  const winGeo = new THREE.BoxGeometry(0.0024, 0.0042, 0.0076);
  for (let i = 0; i < 9; i++) {
    const z = -0.06 + i * 0.0145;
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(winGeo, glass);
      w.position.set(sx * 0.0184, 0.0038, z);
      g.add(w);
    }
  }
  // 동체 상단의 회색 띠(창문 위) — 밋밋한 원통에 디테일을 준다
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.0192, 0.0192, 0.125, 16, 1, true, -0.42, 0.84), silver);
  crown.rotation.x = Math.PI / 2;
  crown.rotation.y = Math.PI;
  crown.position.set(0, 0.0075, -0.02);
  g.add(crown);

  // ── 주익(후퇴각 + 상반각)과 윙렛 ──
  const wingSecs: WingSection[] = [
    { x: 0.012, y: 0.0, zLE: 0.054, zTE: -0.06, t: 0.0085 },
    { x: 0.105, y: 0.006, zLE: 0.022, zTE: -0.062, t: 0.0062 },
    { x: 0.238, y: 0.014, zLE: -0.032, zTE: -0.07, t: 0.0032 },
  ];
  for (const sign of [1, -1] as const) {
    g.add(new THREE.Mesh(buildWingGeometry(wingSecs, sign), white));
    // 윙렛(날개 끝에서 위로 꺾인 작은 날개)
    const winglet = new THREE.Mesh(
      buildPrismX(
        [
          [-0.036, 0.0],
          [-0.06, 0.044],
          [-0.073, 0.044],
          [-0.065, 0.0],
        ],
        0.0032,
      ),
      accent,
    );
    winglet.position.set(sign * 0.238, 0.014, 0);
    g.add(winglet);
    // 날개 앞전의 밝은 은색 띠(앞전이 어둡게 묻히지 않게)
    const leading = new THREE.Mesh(
      buildWingGeometry(
        [
          { x: 0.02, y: 0.0025, zLE: 0.0525, zTE: 0.04, t: 0.0062 },
          { x: 0.236, y: 0.0158, zLE: -0.031, zTE: -0.041, t: 0.0024 },
        ],
        sign,
      ),
      silver,
    );
    g.add(leading);
  }

  // ── 수평 꼬리날개 ──
  const stabSecs: WingSection[] = [
    { x: 0.007, y: 0.0075, zLE: -0.09, zTE: -0.132, t: 0.005 },
    { x: 0.074, y: 0.0115, zLE: -0.117, zTE: -0.143, t: 0.0026 },
  ];
  for (const sign of [1, -1] as const) g.add(new THREE.Mesh(buildWingGeometry(stabSecs, sign), white));

  // ── 수직 꼬리날개(강조색) + 흰색 스트라이프 ──
  const fin = new THREE.Mesh(
    buildPrismX(
      [
        [-0.086, 0.011],
        [-0.122, 0.08],
        [-0.158, 0.08],
        [-0.15, 0.011],
      ],
      0.0042,
    ),
    accent,
  );
  g.add(fin);
  const finStripe = new THREE.Mesh(
    buildPrismX(
      [
        [-0.136, 0.036],
        [-0.143, 0.05],
        [-0.157, 0.05],
        [-0.153, 0.036],
      ],
      0.0048,
    ),
    white,
  );
  g.add(finStripe);
  // 동체 꼬리 위 작은 APU 배기
  const apu = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.016, 10), silver);
  apu.rotation.x = -Math.PI / 2;
  apu.position.set(0, 0.004, -0.157);
  g.add(apu);

  // ── 터보팬 엔진 2기 (흡입구 링 · 어두운 내부 · 흰 카울 · 배기 콘 · 파일런) ──
  const cowlGeo = new THREE.CylinderGeometry(0.0162, 0.0158, 0.064, 20, 1, true);
  const lipGeo = new THREE.TorusGeometry(0.0138, 0.0028, 8, 24);
  const fanGeo = new THREE.CircleGeometry(0.013, 20);
  const coreGeo = new THREE.ConeGeometry(0.0086, 0.03, 14);
  const pylonGeo = new THREE.BoxGeometry(0.006, 0.016, 0.034);
  const fanMat = new THREE.MeshBasicMaterial({ color: '#0b1424', side: THREE.DoubleSide });
  for (const sx of [-0.084, 0.084]) {
    const ey = -0.0245;
    const ez = 0.014;
    const cowl = new THREE.Mesh(cowlGeo, white);
    cowl.rotation.x = Math.PI / 2;
    cowl.position.set(sx, ey, ez);
    g.add(cowl);
    const lip = new THREE.Mesh(lipGeo, accent);
    lip.position.set(sx, ey, ez + 0.032);
    g.add(lip);
    const fan = new THREE.Mesh(fanGeo, fanMat);
    fan.position.set(sx, ey, ez + 0.024);
    g.add(fan);
    const core = new THREE.Mesh(coreGeo, dark);
    core.rotation.x = -Math.PI / 2;
    core.position.set(sx, ey, ez - 0.046);
    g.add(core);
    const pylon = new THREE.Mesh(pylonGeo, silver);
    pylon.position.set(sx, ey + 0.02, ez - 0.006);
    g.add(pylon);
  }

  // ── 항법등: 좌현(+X) 적색, 우현(-X) 녹색, 꼬리 백색, 동체 위 적색 비콘 ──
  const bulbGeo = new THREE.SphereGeometry(0.0055, 8, 8);
  const port = new THREE.Mesh(bulbGeo, lightRed);
  port.position.set(0.241, 0.017, -0.036);
  g.add(port);
  const starboard = new THREE.Mesh(bulbGeo, lightGreen);
  starboard.position.set(-0.241, 0.017, -0.036);
  g.add(starboard);
  const tailLight = new THREE.Mesh(new THREE.SphereGeometry(0.0046, 8, 8), lightWhite);
  tailLight.position.set(0, 0.004, -0.158);
  g.add(tailLight);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 8, 8), lightRed);
  beacon.position.set(0, 0.021, -0.018);
  g.add(beacon);

  g.scale.setScalar(1.95);
  return g;
}

function makeRunwayTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const W = 128;
  const H = 2048;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#22262d';
  g.fillRect(0, 0, W, H);
  // 타이어 자국(터치다운 존)
  const grad = g.createLinearGradient(0, 260, 0, 620);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(24, 260, 80, 360);
  g.fillRect(24, H - 620, 80, 360);

  g.strokeStyle = '#e8edf2';
  g.lineWidth = 4;
  // 가장자리 선
  g.beginPath();
  g.moveTo(9, 26);
  g.lineTo(9, H - 26);
  g.moveTo(W - 9, 26);
  g.lineTo(W - 9, H - 26);
  g.stroke();
  // 중심선 대시
  g.lineWidth = 5;
  g.setLineDash([48, 34]);
  g.beginPath();
  g.moveTo(W / 2, 170);
  g.lineTo(W / 2, H - 170);
  g.stroke();
  g.setLineDash([]);
  // 활주로 번호
  g.fillStyle = '#eef2f6';
  g.font = 'bold 58px system-ui, -apple-system, "Apple SD Gothic Neo", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('01', W / 2, 330);
  g.save();
  g.translate(W / 2, H - 330);
  g.rotate(Math.PI);
  g.fillText('19', 0, 0);
  g.restore();
  // 임계구 표시(피아노 건반)
  for (const top of [true, false]) {
    for (let i = 0; i < 6; i++) {
      const x = 20 + i * 15.5;
      const y = top ? 70 : H - 70 - 96;
      g.fillRect(x, y, 9, 96);
    }
    g.fillRect(18, top ? 190 : H - 190 - 12, W - 36, 12);
  }
  // 조준점 / 터치다운 존 마크
  for (const baseY of [470, H - 470]) {
    g.fillRect(28, baseY - 14, 16, 70);
    g.fillRect(W - 44, baseY - 14, 16, 70);
    for (let k = 1; k <= 3; k++) {
      const y = baseY + 110 + k * 74;
      g.fillRect(42, y, 10, 40);
      g.fillRect(W - 52, y, 10, 40);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  tex.needsUpdate = true;
  return tex;
}

export { ANIM_PERIOD };
