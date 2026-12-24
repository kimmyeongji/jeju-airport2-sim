/**
 * 제주 전도(Jeju Overview) Three.js 씬.
 * SRTM 30m(0.01° 격자) 실측 지형으로 제주도 전체를 그리고, 제주국제공항·제2공항 예정지·
 * 성산일출봉·우도·하도종달 철새도래지·한라산 등의 실제 좌표에 표식을 띄운다.
 * 좌표: 1 unit = 1 km. x = 동쪽 +, z = 남쪽 +. 높이는 ×ISLAND_EXAG 과장.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { JEJU_DEM } from '../data/jejuDem';
import { JEJU_ISLAND, toLatLon } from '../data/site';
import { clamp, fbm2, mixHex, rgbToHex, srgbToLinear, clamp01, rampHex } from '../sim/noise';

const ISLAND_EXAG = 2.8;
const ISLAND_HALF = 48; // km
const ISLAND_N = 280; // cells (약 0.34km) — 움직일 때 해안선이 거칠어 보이지 않도록 촘촘히
const C = JEJU_ISLAND.center;
const KLAT = JEJU_ISLAND.kmPerDegLat;
const KLON = JEJU_ISLAND.kmPerDegLon;

/** 제주 전도 로컬 좌표(km) */
export function islandXZ(lat: number, lon: number): { x: number; z: number } {
  return { x: (lon - C.lon) * KLON, z: -(lat - C.lat) * KLAT };
}

function rawElevAt(x: number, z: number): number {
  const lat = C.lat - z / KLAT;
  const lon = C.lon + x / KLON;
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

function terrainY(x: number, z: number): number {
  return Math.max(0, rawElevAt(x, z)) * 0.001 * ISLAND_EXAG;
}

/** 간단한 원추 보정(한라산·성산일출봉·우도) — addCone과 같은 방식 */
function addConeField(grid: Float32Array, n: number, half: number, cx: number, cz: number, R: number, targetM: number, crater: number) {
  const step = (half * 2) / n;
  const ix0 = Math.max(0, Math.floor((cx - R + half) / step));
  const ix1 = Math.min(n, Math.ceil((cx + R + half) / step));
  const iz0 = Math.max(0, Math.floor((cz - R + half) / step));
  const iz1 = Math.min(n, Math.ceil((cz + R + half) / step));
  // 현재 최고점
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
  for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) maxF = Math.max(maxF, f(-half + ix * step - cx, -half + iz * step - cz));
  if (maxF <= 0) return;
  for (let iz = iz0; iz <= iz1; iz++) {
    for (let ix = ix0; ix <= ix1; ix++) {
      const v = f(-half + ix * step - cx, -half + iz * step - cz);
      if (v > 0) grid[ix + iz * (n + 1)] += (v / maxF) * relief;
    }
  }
}

const LAND_RAMP: [number, string][] = [
  [0, '#cdbf9a'],
  [25, '#8fae74'],
  [150, '#5f8f5e'],
  [500, '#4f7a58'],
  [1000, '#6f7f66'],
  [1500, '#8d8579'],
  [1900, '#b9b3ad'],
];

function islandColor(elevM: number): [number, number, number] {
  let rgb: [number, number, number] = [0.8, 0.75, 0.6];
  if (elevM <= LAND_RAMP[0][0]) {
    const p = parseInt(LAND_RAMP[0][1].slice(1), 16);
    rgb = [((p >> 16) & 255) / 255, ((p >> 8) & 255) / 255, (p & 255) / 255];
  } else {
    for (let i = 0; i < LAND_RAMP.length - 1; i++) {
      const [e0, c0] = LAND_RAMP[i];
      const [e1, c1] = LAND_RAMP[i + 1];
      if (elevM <= e1) {
        rgb = mixHex(c0, c1, clamp01((elevM - e0) / (e1 - e0)));
        break;
      }
      rgb = mixHex(c1, c1, 0);
    }
  }
  return [srgbToLinear(rgb[0]), srgbToLinear(rgb[1]), srgbToLinear(rgb[2])];
}

interface IslandLabel {
  id: string;
  siteId: string;
  el: HTMLDivElement;
  x: number;
  y: number;
  z: number;
  pw: number;
  ph: number;
  fixed?: boolean; // 고정 라벨(상세 분석 영역) — 값이 클수록 나중에 배치되며 declutter로 숨기지 않는다
  /** 라벨이 가리키는 실제 위치(마커 상단)의 월드 좌표 — 실선 지시선의 끝점 */
  mx: number;
  my: number;
  mz: number;
  /** 지시선·점 색(장소 색) */
  color: string;
}

const FOCUS: Record<string, { pos: [number, number, number]; target: [number, number, number] }> = {
  overview: { pos: [55, 47, 67], target: [-3.0, 0.5, 3.5] },
  jeju: { pos: [-20, 17, 10], target: [-5.4, 0.6, -14.0] },
  airport2: { pos: [21, 13, 17], target: [30.5, 0.4, -4.2] },
  east: { pos: [20, 17, 16], target: [35.5, 0.3, -9.0] },
  hado: { pos: [24, 11, 2], target: [33.8, 0.3, -13.8] },
  udo: { pos: [28, 12, 3], target: [37.5, 0.4, -14.2] },
  hallasan: { pos: [20, 20, 28], target: [-1.9, 2.6, 2.0] },
  seongsan: { pos: [24, 10, 3], target: [36.3, 0.5, -8.7] },
  ojo: { pos: [24, 11, 4], target: [34.6, 0.4, -10.4] },
};

export class IslandScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private labelLayer: HTMLDivElement;
  private labels: IslandLabel[] = [];
  private markerGroups = new Map<string, THREE.Group>();
  private markerRings = new Map<string, THREE.Mesh>();
  private tmpVec = new THREE.Vector3();
  private tmpVec2 = new THREE.Vector3();
  private viewW = 1;
  private viewH = 1;
  private lastCamKey = '';
  private callbacks: { onSelectSite: (id: string) => void; onUserInteract?: () => void };
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private downPos = { x: 0, y: 0 };
  private selected: string | null = null;
  private camAnim: { fromPos: THREE.Vector3; toPos: THREE.Vector3; fromTarget: THREE.Vector3; toTarget: THREE.Vector3; start: number; dur: number } | null = null;
  private time = 0;
  private lastT = 0;
  private raf = 0;
  private disposed = false;
  private resizeObs: ResizeObserver;
  private markersPick: THREE.Object3D[] = [];

  constructor(container: HTMLElement, callbacks: { onSelectSite: (id: string) => void; onUserInteract?: () => void }) {
    this.container = container;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    // 화면 해상도는 고정(레티나 최대 2배). 카메라를 움직일 때 해상도를 바꾸면 지도가 자글자글해 보여 동적으로 낮추지 않는다.
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.viewW = container.clientWidth;
    this.viewH = container.clientHeight;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.domElement.style.display = 'block';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#060a13');
    this.scene.fog = new THREE.FogExp2('#060a13', 0.0022);

    this.camera = new THREE.PerspectiveCamera(36, container.clientWidth / Math.max(1, container.clientHeight), 0.3, 1900);
    this.camera.position.set(...FOCUS.overview.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...FOCUS.overview.target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 8;
    this.controls.maxDistance = 420;
    this.controls.maxPolarAngle = 1.45;
    this.controls.update();
    // 사용자가 직접 드래그·줌을 시작하면 진행 중인 카메라 이동 애니메이션보다 사용자 조작을 우선한다
    this.controls.addEventListener('start', () => {
      if (this.camAnim) this.camAnim = null;
      this.callbacks.onUserInteract?.();
    });

    this.labelLayer = document.createElement('div');
    this.labelLayer.className = 'label-layer island-label-layer';
    container.appendChild(this.labelLayer);

    this.buildLights();
    this.buildTerrain();
    this.buildWater();
    this.buildMarkers();
    this.buildLabels();

    this.resizeObs = new ResizeObserver(() => this.onResize());
    this.resizeObs.observe(container);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUp);

    this.lastT = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  private buildLights() {
    this.scene.add(new THREE.HemisphereLight('#c6dcff', '#1a2233', 1.0));
    const sun = new THREE.DirectionalLight('#ffe9d0', 2.2);
    sun.position.set(-40, 55, 30);
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight('#6ea8ff', 0.6);
    fill.position.set(45, 30, -40);
    this.scene.add(fill);
  }

  private buildTerrain() {
    const n = ISLAND_N;
    const verts = n + 1;
    const step = (ISLAND_HALF * 2) / n;
    const grid = new Float32Array(verts * verts);

    // 1) 실측 DEM(0.01°) 기반 + 미세 기복
    for (let iz = 0; iz < verts; iz++) {
      const z = -ISLAND_HALF + iz * step;
      for (let ix = 0; ix < verts; ix++) {
        const x = -ISLAND_HALF + ix * step;
        let h = rawElevAt(x, z);
        if (h > 1) {
          h += fbm2(x * 0.12 + 4, z * 0.12 + 9, 51, 3) * 14 * clamp01(h / 60) + fbm2(x * 0.45, z * 0.45 + 3, 77, 2) * 5 * clamp01(h / 30);
        }
        grid[ix + iz * verts] = Math.max(0, h);
      }
    }

    // 2) 랜드마크 봉우리 보정: 한라산, 성산일출봉, 우도
    const halla = islandXZ(33.36143, 126.52942);
    addConeField(grid, n, ISLAND_HALF, halla.x, halla.z, 4.5, 1947, 0.1);
    const seong = islandXZ(33.45889, 126.94082);
    addConeField(grid, n, ISLAND_HALF, seong.x, seong.z, 0.85, 182, 0.2);
    const udo = islandXZ(33.50726, 126.955);
    // 우도는 0.01° 격자에서 섬 크기가 작아 지형이 거의 잡히지 않으므로 돔을 더해 섬으로 만든다
    for (let iz = 0; iz < verts; iz++) {
      const z = -ISLAND_HALF + iz * step;
      for (let ix = 0; ix < verts; ix++) {
        const x = -ISLAND_HALF + ix * step;
        const r = Math.hypot(x - udo.x, z - udo.z) / 1.6;
        if (r < 1) grid[ix + iz * verts] += 34 * Math.pow(1 - r * r, 1.2);
      }
    }
    addConeField(grid, n, ISLAND_HALF, udo.x, udo.z, 1.0, 86, 0.06);

    const positions = new Float32Array(verts * verts * 3);
    const colors = new Float32Array(verts * verts * 3);
    const index = new Uint32Array(n * n * 6);
    let p = 0;
    for (let iz = 0; iz < n; iz++) {
      for (let ix = 0; ix < n; ix++) {
        const a = ix + iz * verts;
        const b = a + 1;
        const c = a + verts;
        const d = c + 1;
        index[p++] = a;
        index[p++] = c;
        index[p++] = b;
        index[p++] = b;
        index[p++] = c;
        index[p++] = d;
      }
    }
    for (let iz = 0; iz < verts; iz++) {
      const z = -ISLAND_HALF + iz * step;
      for (let ix = 0; ix < verts; ix++) {
        const i = ix + iz * verts;
        const x = -ISLAND_HALF + ix * step;
        const h = grid[i];
        // 해발 2m 이하 저지대는 바다로 보고, 육지는 수면(0)보다 살짝 띄워 수면과 겹쳐 반짝이지 않게 한다
        const land = h > 2.0;
        positions[i * 3] = x;
        positions[i * 3 + 1] = land ? Math.max(h * 0.001 * ISLAND_EXAG, 0.03) : -0.35;
        positions[i * 3 + 2] = z;
        if (land) {
          const c = islandColor(h);
          colors[i * 3] = c[0];
          colors[i * 3 + 1] = c[1];
          colors[i * 3 + 2] = c[2];
        } else {
          colors[i * 3] = 0.012;
          colors[i * 3 + 1] = 0.035;
          colors[i * 3 + 2] = 0.06;
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.02 }),
    );
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    void rampHex;
    void rgbToHex;
    void clamp;
  }

  private buildWater() {
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(520, 520),
      new THREE.MeshStandardMaterial({ color: '#0b3552', roughness: 0.62, metalness: 0.06, transparent: true, opacity: 0.96 }),
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0;
    this.scene.add(water);
  }

  private buildMarkers() {
    const markerGeo = new THREE.SphereGeometry(1, 16, 12);
    for (const site of JEJU_ISLAND.sites) {
      const { x, z } = islandXZ(site.lat, site.lon);
      const baseY = terrainY(x, z) + 0.05;
      const g = new THREE.Group();
      const color = new THREE.Color(site.color);
      const isMajor = site.id === 'jeju-airport' || site.id === 'airport2';
      const isNatural = site.id === 'seongsan' || site.id === 'udo' || site.id === 'hallasan' || site.id === 'ojo';
      const h = isMajor ? 6.2 : site.id === 'hado' ? 5.0 : site.id === 'ojo' ? 4.2 : isNatural ? 3.4 : 2.6;
      const r = isMajor ? 0.55 : 0.4;

      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, h, 8),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8 }),
      );
      stem.position.set(x, baseY + h / 2, z);
      g.add(stem);

      const ball = new THREE.Mesh(markerGeo, new THREE.MeshBasicMaterial({ color }));
      ball.scale.setScalar(r);
      ball.position.set(x, baseY + h, z);
      ball.userData.siteId = site.id;
      g.add(ball);
      this.markersPick.push(ball);
      // 클릭용 투명 구(마커 크기보다 크게)
      const hit = new THREE.Mesh(markerGeo, new THREE.MeshBasicMaterial({ visible: false }));
      hit.scale.setScalar(isMajor ? 2.0 : 1.5);
      hit.position.copy(ball.position);
      hit.userData.siteId = site.id;
      g.add(hit);
      this.markersPick.push(hit);

      const ringR = isMajor ? 1.5 : 0.95;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(ringR, 0.16, 8, 40),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: isMajor ? 0.9 : 0.7 }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, baseY + 0.12, z);
      g.add(ring);
      this.markerRings.set(site.id, ring);

      // 공항은 활주로 방향을 본뜬 짧은 막대 두 개(제2공항: 남북, 제주공항: 동서)
      if (isMajor) {
        const strip = new THREE.Mesh(
          new THREE.BoxGeometry(site.id === 'airport2' ? 0.7 : 3.2, 0.25, site.id === 'airport2' ? 3.6 : 0.7),
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 }),
        );
        strip.position.set(x, baseY + 0.15, z);
        g.add(strip);
      }

      this.scene.add(g);
      this.markerGroups.set(site.id, g);
    }

    // 제주국제공항 ↔ 제2공항 예정지 직선(하늘로 살짝 띄운 점선 아크)
    const a = JEJU_ISLAND.sites.find((s) => s.id === 'jeju-airport')!;
    const b = JEJU_ISLAND.sites.find((s) => s.id === 'airport2')!;
    const pa = islandXZ(a.lat, a.lon);
    const pb = islandXZ(b.lat, b.lon);
    const dt = Math.hypot((a.lat - b.lat) * KLAT, (a.lon - b.lon) * KLON);
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(pa.x, terrainY(pa.x, pa.z) + 6.4, pa.z),
      new THREE.Vector3((pa.x + pb.x) / 2, 13, (pa.z + pb.z) / 2 - 2),
      new THREE.Vector3(pb.x, terrainY(pb.x, pb.z) + 6.4, pb.z),
    );
    const arc = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(curve.getPoints(60)),
      new THREE.LineDashedMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.55, dashSize: 1.4, gapSize: 0.9 }),
    );
    arc.computeLineDistances();
    this.scene.add(arc);

    const mid = curve.getPoint(0.5);
    this.extraDistanceLabel = { x: mid.x, y: mid.y + 1.5, z: mid.z, text: `직선거리 약 ${dt.toFixed(0)}km` };

    // 상세 시뮬레이션(24km×24km) 분석 영역 경계 — 상세 모드 월드 좌표(±12km)를 전도 좌표로 변환해 표시
    const E = 12;
    const toIsland = (dx: number, dz: number) => {
      const ll = toLatLon(dx, dz);
      return islandXZ(ll.lat, ll.lon);
    };
    const bpts: { x: number; z: number }[] = [];
    const seg = 0.75;
    for (let v = -E; v < E - 1e-6; v += seg) bpts.push(toIsland(v, -E));
    for (let v = -E; v < E - 1e-6; v += seg) bpts.push(toIsland(E, v));
    for (let v = E; v > -E + 1e-6; v -= seg) bpts.push(toIsland(v, E));
    for (let v = E; v > -E + 1e-6; v -= seg) bpts.push(toIsland(-E, v));
    const bpos = new Float32Array(bpts.length * 3);
    bpts.forEach((q, i) => {
      bpos[i * 3] = q.x;
      bpos[i * 3 + 1] = terrainY(q.x, q.z) + 0.24;
      bpos[i * 3 + 2] = q.z;
    });
    const bgeo = new THREE.BufferGeometry();
    bgeo.setAttribute('position', new THREE.BufferAttribute(bpos, 3));
    const bline = new THREE.LineLoop(
      bgeo,
      new THREE.LineDashedMaterial({ color: '#f0abfc', transparent: true, opacity: 0.8, dashSize: 0.9, gapSize: 0.55 }),
    );
    bline.computeLineDistances();
    this.scene.add(bline);
    const ne = toIsland(E, -E);
    this.extraAreaLabel = { x: ne.x + 0.4, y: terrainY(ne.x, ne.z) + 3.2, z: ne.z, text: '상세 분석 영역 24km × 24km' };
  }

  private extraAreaLabel: { x: number; y: number; z: number; text: string } | null = null;

  private extraDistanceLabel: { x: number; y: number; z: number; text: string } | null = null;

  private buildLabels() {
    // 장소 라벨은 포인터 이벤트를 받지 않는다(라벨 위에서 드래그해도 지도가 자연스럽게 회전).
    // 대신 라벨이 떠 있는 3D 위치에 보이지 않는 클릭용 타원체를 두어, 라벨을 누르면 기존 레이캐스트가 장소를 선택한다.
    const pickGeo = new THREE.SphereGeometry(1, 10, 8);
    const pickMat = new THREE.MeshBasicMaterial({ visible: false });
    for (const site of JEJU_ISLAND.sites) {
      const { x, z } = islandXZ(site.lat, site.lon);
      const isMajor = site.id === 'jeju-airport' || site.id === 'airport2';
      const isNatural = site.id === 'seongsan' || site.id === 'udo' || site.id === 'hallasan' || site.id === 'ojo';
      const h = isMajor ? 6.2 : site.id === 'hado' ? 5.0 : site.id === 'ojo' ? 4.2 : isNatural ? 3.4 : 2.6;
      const el = document.createElement('div');
      el.className = `label island-label island-${site.color ? (isMajor ? 'major' : isNatural ? 'nature' : 'city') : 'city'}`;
      if (site.id === 'airport2') el.classList.add('is-site');
      el.innerHTML = `<span class="lbl-title">${site.name}</span><span class="lbl-sub">${site.sub}</span>`;
      el.style.pointerEvents = 'none';
      this.labelLayer.appendChild(el);
      const ly = terrainY(x, z) + 0.05 + h + 0.55;
      const ballR = isMajor ? 0.55 : 0.4;
      // 지시선 끝점: 장소 마커(공 모양)의 윗면 살짝 위
      const markerTopY = terrainY(x, z) + 0.05 + h + ballR + 0.08;
      this.labels.push({
        id: site.id,
        siteId: site.id,
        el,
        x,
        y: ly,
        z,
        mx: x,
        my: markerTopY,
        mz: z,
        color: site.color ?? '#cbd5e1',
        pw: 0,
        ph: 0,
      });
      const pick = new THREE.Mesh(pickGeo, pickMat);
      pick.position.set(x, ly + 0.75, z);
      pick.scale.set(isMajor ? 4.8 : 4.2, 2.9, 4.2);
      pick.userData.siteId = site.id;
      this.scene.add(pick);
      this.markersPick.push(pick);
    }
    if (this.extraDistanceLabel) {
      const el = document.createElement('div');
      el.className = 'label island-label island-distance';
      el.innerHTML = `<span class="lbl-title">${this.extraDistanceLabel.text}</span>`;
      el.style.pointerEvents = 'none';
      this.labelLayer.appendChild(el);
      this.labels.push({ id: 'distance', siteId: '', el, x: this.extraDistanceLabel.x, y: this.extraDistanceLabel.y, z: this.extraDistanceLabel.z, mx: 0, my: 0, mz: 0, color: '#cbd5e1', pw: 0, ph: 0, fixed: true });
    }
    // 상세 분석 영역 라벨은 넉넉한 화면(가로)에서만 — 좁은 화면에서는 경계선만 보여준다
    if (this.extraAreaLabel && this.container.clientWidth / Math.max(1, this.container.clientHeight) >= 0.8) {
      const el = document.createElement('div');
      el.className = 'label island-label island-area';
      el.innerHTML = `<span class="lbl-title">${this.extraAreaLabel.text}</span>`;
      el.style.pointerEvents = 'none';
      this.labelLayer.appendChild(el);
      this.labels.push({ id: 'area', siteId: '', el, x: this.extraAreaLabel.x, y: this.extraAreaLabel.y, z: this.extraAreaLabel.z, mx: 0, my: 0, mz: 0, color: '#f0abfc', pw: 0, ph: 0, fixed: true });
    }
  }

  setSelected(id: string | null) {
    this.selected = id;
    for (const l of this.labels) l.el.classList.toggle('selected', l.siteId === id);
  }

  focus(id: string) {
    const f = FOCUS[id] ?? FOCUS.overview;
    const target = new THREE.Vector3(...f.target);
    const pos = new THREE.Vector3(...f.pos);
    // 세로 화면(모바일)에서는 제주 전도 전체가 좌우로 잘리지 않도록 카메라를 뒤로 물린다
    if (id === 'overview' && this.camera.aspect < 1.25) {
      const k = Math.min(4.6, (1.25 / Math.max(0.4, this.camera.aspect)) * 1.33);
      pos.sub(target).multiplyScalar(k).add(target);
      // 세로 화면에서는 섬이 오른쪽으로 치우쳐 라벨이 잘리지 않도록 시선 중심을 동쪽으로 살짝 옮긴다
      const shift = Math.min(6, (1.25 - this.camera.aspect) * 6.5);
      target.x += shift;
      pos.x += shift;
    } else if (id === 'overview') {
      // 가로 화면(데스크톱): 왼쪽 '장소 안내' 패널 폭만큼 섬을 왼쪽으로 살짝 옮겨
      // 오른쪽 끝(성산·우도·상세 분석 영역) 라벨이 화면 밖으로 잘리지 않게 한다
      const shift = Math.min(8, (this.camera.aspect - 1.25) * 14);
      target.x += shift;
      pos.x += shift;
    }
    this.camAnim = {
      fromPos: this.camera.position.clone(),
      toPos: pos,
      fromTarget: this.controls.target.clone(),
      toTarget: target,
      start: performance.now(),
      dur: 1150,
    };
  }

  /** 시점 초기화 — 제주 전도 전체가 보이는 처음 시점으로 되돌린다 */
  resetView() {
    this.focus('overview');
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
    this.camAnim = {
      fromPos: this.camera.position.clone(),
      toPos,
      fromTarget: target.clone(),
      toTarget: target,
      start: performance.now(),
      dur: 260,
    };
  }

  /** 확대 버튼 — 조금 더 가까이 */
  zoomIn() {
    this.zoomBy(0.78);
  }

  /** 축소 버튼 — 조금 더 멀리 */
  zoomOut() {
    this.zoomBy(1 / 0.78);
  }

  private onPointerDown = (e: PointerEvent) => {
    this.downPos = { x: e.clientX, y: e.clientY };
  };

  private onPointerUp = (e: PointerEvent) => {
    if (Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y) > 5) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.markersPick, false);
    if (hits.length) {
      const id = hits[0].object.userData.siteId as string;
      if (id) this.callbacks.onSelectSite(id);
    }
  };

  private onResize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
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

    if (this.camAnim) {
      const a = this.camAnim;
      const t = clamp01((now - a.start) / a.dur);
      const k = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      this.camera.position.lerpVectors(a.fromPos, a.toPos, k);
      this.controls.target.lerpVectors(a.fromTarget, a.toTarget, k);
      if (t >= 1) this.camAnim = null;
    }
    this.controls.update();

    // 마커 펄스(제2공항·제주공항·철새도래지)
    for (const id of ['airport2', 'jeju-airport', 'hado']) {
      const ring = this.markerRings.get(id);
      if (!ring) continue;
      const base = id === 'hado' ? 0.95 : 1.5;
      const s = 1 + 0.28 * Math.sin(this.time * (id === 'airport2' ? 2.6 : 1.8) + (id === 'hado' ? 1.2 : 0));
      ring.scale.setScalar((s * base) / (id === 'hado' ? 0.95 : 1.5));
      (ring.material as THREE.MeshBasicMaterial).opacity = 0.62 + 0.3 * Math.sin(this.time * 2.2);
    }

    this.renderer.render(this.scene, this.camera);
    // 라벨은 반드시 '이번 프레임을 렌더한 직후'의 카메라 행렬로 투영한다.
    // 렌더 전에 계산하면 이전 프레임의 matrixWorldInverse를 사용해 카메라를 움직일 때 라벨이 한 프레임(저프레임에서는 눈에 띄게) 뒤처진다.
    this.camera.updateMatrixWorld();
    this.updateLabelPositions();
  };

  private updateLabelPositions() {
    const w = this.viewW;
    const h = this.viewH;
    const cam = this.camera;
    const v = this.tmpVec;
    const mv = this.tmpVec2;
    // 스타일 쓰기는 값이 바뀐 경우에만 한다(매 프레임 계산하되 DOM 비용은 최소화)
    const setOpacity = (el: HTMLDivElement, op: string) => {
      if (el.style.opacity !== op) el.style.opacity = op;
    };
    const setTransform = (el: HTMLDivElement, tf: string) => {
      if (el.style.transform !== tf) el.style.transform = tf;
    };
    const hide = (el: HTMLDivElement) => {
      setOpacity(el, '0');
      el.classList.remove('has-leader');
    };
    // 모바일(좁은 화면)에서는 라벨이 작아지므로(부제 숨김·폰트 축소) 충돌 판정 크기도 함께 줄인다
    const compact = w < 700;
    const rank = (l: IslandLabel): number => {
      const isFixed = l.id === 'distance' || l.id === 'area';
      if (compact) {
        // 좁은 화면에서는 핵심 장소(선택 장소 → 제2공항 → 한라산 → 제주공항 → 거리 → 성산·하도종달) 순으로 자리를 잡는다
        if (isFixed) return 4;
        if (l.siteId === this.selected) return 0;
        if (l.siteId === 'airport2') return 1;
        if (l.siteId === 'hallasan') return 2;
        if (l.siteId === 'jeju-airport') return 3;
        if (l.siteId === 'seongsan' || l.siteId === 'hado' || l.siteId === 'ojo') return 5;
        return 6;
      }
      if (isFixed) return 0;
      if (l.siteId === this.selected) return 1;
      if (l.siteId === 'airport2') return 2;
      if (l.siteId === 'jeju-airport') return 3;
      // 오조리 철새도래지는 동부 해안(성산·우도·하도종달) 라벨 더미에서도 먼저 자리를 잡도록 한 단계 위 우선순위
      if (l.siteId === 'ojo') return 3.5;
      return 4;
    };
    const order = [...this.labels].sort((a, b) => rank(a) - rank(b));
    const placed: { x0: number; y0: number; x1: number; y1: number }[] = [];
    // 화면 가장자리 여백(모바일은 하단 액션 바 높이만큼 더 비운다)
    const edgeBottom = compact ? 66 : 8;
    for (const l of order) {
      v.set(l.x, l.y, l.z).project(this.camera);
      if (!(v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.06)) {
        hide(l.el);
        continue;
      }
      const px = ((v.x + 1) / 2) * w;
      const py = ((1 - v.y) / 2) * h;
      const isFixed = !!l.fixed;
      const isArea = l.id === 'area';
      let lw: number;
      if (isArea) lw = 164;
      else if (isFixed) lw = compact ? 92 : 110;
      else if (compact) {
        // 제목 글자 수에 맞춘 실제 모바일 라벨 폭(약 9.5px/글자 + 좌우 패딩)
        const len = l.el.querySelector('.lbl-title')?.textContent?.length ?? 4;
        lw = Math.max(44, len * 9.8 + 14);
      } else lw = l.siteId === 'airport2' || l.siteId === 'jeju-airport' ? 170 : 130;
      const lh = isArea ? 22 : isFixed ? 22 : compact ? 21 : 36;
      // 라벨은 항상 마커(기준점) 바로 위에 붙는다.
      // 화면 밖으로 반쯤 걸치거나 마커가 화면 가장자리에 걸친 경우에는 억지로 끌어오지 않고 숨긴다
      // (끌어오면 라벨이 마커에서 떨어져 '따로 노는' 것처럼 보이기 때문).
      if (px - lw / 2 - 4 < 0 || px + lw / 2 + 4 > w || py - lh - 10 < 0 || py > h - edgeBottom) {
        hide(l.el);
        continue;
      }
      // 겹침 회피는 데스크톱 2칸(약 80px)·모바일 1칸(약 25px) 위로까지만 허용한다.
      // 올라간 라벨은 실선 지시선으로 마커와 연결하고, 그 자리에도 겹치면 숨긴다.
      const tries = isFixed ? 1 : compact ? 2 : 3;
      let off = 0;
      let ok = false;
      for (let k = 0; k < tries; k++) {
        const cand = -k * (lh + 4);
        const r = { x0: px - lw / 2 - 3, y0: py + cand - lh - 3, x1: px + lw / 2 + 3, y1: py + cand + 3 };
        const hit = placed.some((p) => !(r.x1 < p.x0 || r.x0 > p.x1 || r.y1 < p.y0 || r.y0 > p.y1));
        if (!hit) {
          off = cand;
          placed.push(r);
          ok = true;
          break;
        }
      }
      if (!ok) {
        hide(l.el);
        continue;
      }
      setOpacity(l.el, '');
      if (l.el.style.pointerEvents !== 'none') l.el.style.pointerEvents = 'none';
      setTransform(l.el, `translate(-50%, -100%) translate(${px.toFixed(1)}px, ${(py + off).toFixed(1)}px)`);
      // 장소 라벨은 항상 실선 지시선으로 실제 위치(마커 상단)를 가리킨다.
      // 라벨이 1칸 위로 올라간 경우에도 선이 마커까지 이어져 어느 장소인지 분명해진다.
      if (l.fixed) {
        if (l.el.classList.contains('has-leader')) l.el.classList.remove('has-leader');
      } else {
        mv.set(l.mx, l.my, l.mz).project(cam);
        const markerPx = ((1 - mv.y) / 2) * h;
        const leadPx = Math.max(8, Math.min(140, markerPx - (py + off)));
        if (!l.el.classList.contains('has-leader')) l.el.classList.add('has-leader');
        const lead = `${Math.round(leadPx)}px`;
        if (l.el.style.getPropertyValue('--lead') !== lead) l.el.style.setProperty('--lead', lead);
        if (l.el.style.getPropertyValue('--lead-color') !== l.color) l.el.style.setProperty('--lead-color', l.color);
      }
    }
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.resizeObs.disconnect();
    this.controls.dispose();
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUp);
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.labelLayer.remove();
  }
}
