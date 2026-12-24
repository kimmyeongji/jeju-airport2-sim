#!/usr/bin/env node
/**
 * Numeric regression verification for 제주 제2공항 시뮬레이션.
 *
 *   npm run verify:numbers
 *
 * Loads the real TypeScript simulation/data modules through Vite's programmatic
 * dev server (middlewareMode + ssrLoadModule) and recomputes the reference
 * numbers documented in README.md and VALIDATION.md. No mocks, no duplicated
 * formulas: every value below comes from the same code the app runs.
 *
 * If a model or data change intentionally moves a reference number, update the
 * expectation here AND the corresponding table in VALIDATION.md/README.md.
 */
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// ── tiny assertion helpers ───────────────────────────────────────────────
let passed = 0;
const failures = [];

function section(title) {
  console.log(`\n${title}`);
}

function check(label, actual, expected, tol, digits = 3) {
  const ok = Number.isFinite(actual) && Math.abs(actual - expected) <= tol;
  const shown = Number.isFinite(actual) ? actual.toFixed(digits) : String(actual);
  const expShown = Number.isFinite(expected) ? expected.toFixed(digits) : String(expected);
  const exp = `${expShown}${tol ? ` ± ${tol}` : ''}`;
  if (ok) {
    passed++;
    console.log(`  PASS  ${label}: ${shown}  (expected ${exp})`);
  } else {
    failures.push(label);
    console.log(`  FAIL  ${label}: ${shown}  (expected ${exp})`);
  }
  return actual;
}

function checkEqual(label, actual, expected) {
  return check(label, actual, expected, 0, 0);
}

function checkValue(label, actual, expected) {
  if (Object.is(actual, expected)) {
    passed++;
    console.log(`  PASS  ${label}: ${String(actual)}`);
  } else {
    failures.push(label);
    console.log(`  FAIL  ${label}: ${String(actual)}  (expected ${String(expected)})`);
  }
  return actual;
}

function find(list, pred, what) {
  const hit = list.find(pred);
  if (!hit) throw new Error(`Missing ${what}`);
  return hit;
}

// ── load modules through Vite SSR ────────────────────────────────────────
const server = await createServer({
  root: ROOT,
  configFile: false,
  logLevel: 'error',
  server: { middlewareMode: true },
  appType: 'custom',
});

try {
  const engineMod = await server.ssrLoadModule('/src/sim/engine.ts');
  const scenarioMod = await server.ssrLoadModule('/src/sim/scenario.ts');
  const birdsMod = await server.ssrLoadModule('/src/sim/birds.ts');
  const sumgolMod = await server.ssrLoadModule('/src/sim/sumgol.ts');
  const siteMod = await server.ssrLoadModule('/src/data/site.ts');
  const landuseMod = await server.ssrLoadModule('/src/data/landuse.ts');
  const birdObsMod = await server.ssrLoadModule('/src/data/birdObservations.ts');
  const birdSpatialMod = await server.ssrLoadModule('/src/data/birdSpatial.ts');

  const { ALL_OREUM_IDS, createEngine, runRisk, rateFor } = engineMod;
  const { getScenario } = scenarioMod;
  const { getBirdFields } = birdsMod;
  const { simulateSumgol } = sumgolMod;
  const { CROPLAND_STATS } = landuseMod;
  const { GBIF_OBS } = birdObsMod;
  const { BIRD_SPATIAL } = birdSpatialMod;

  const engine = createEngine();

  // App defaults (src/App.tsx): monthIdx = 9 (October), hour = 7,
  // cutIds = ALL_OREUM_IDS (KDI / "ols" preset), hiddenDrainMode = 'buried',
  // rainfallMm = 100.
  const cutIds = ALL_OREUM_IDS;
  const scenario = getScenario(engine.world, cutIds);
  const fields = getBirdFields(cutIds);
  const risk = runRisk(engine, fields, scenario, 9, 7);
  const monthlyAt7 = Array.from({ length: 12 }, (_, m) => rateFor(engine, fields, scenario, m, 7));
  const peakIdx = monthlyAt7.indexOf(Math.max(...monthlyAt7));
  const lowIdx = monthlyAt7.indexOf(Math.min(...monthlyAt7));

  // ── 1. Bird-strike risk ────────────────────────────────────────────────
  section('1. Bird-strike risk (OLS/KDI scenario, hour 07:00)');
  check('calibration coefficient K', engine.K, 0.0112229, 1e-5, 7);
  check('default 10월 07:00 expected (per 10k ops)', risk.expectedPer10k, 1.8554, 0.05, 4);
  check('default 10월 07:00 Poisson 90% low', risk.lowPer10k, 0.8933, 0.03, 4);
  check('default 10월 07:00 Poisson 90% high', risk.highPer10k, 3.0975, 0.05, 4);
  checkEqual('peak month index (0 = Jan)', peakIdx, 0);
  check('January peak @07:00 (per 10k ops)', monthlyAt7[peakIdx], 4.2396, 0.05, 4);
  checkEqual('low month index (0 = Jan)', lowIdx, 6);
  check('July low @07:00 (per 10k ops)', monthlyAt7[lowIdx], 0.2955, 0.02, 4);

  // Full 12-month curve at the default hour (OLS scenario), documented in VALIDATION.md.
  const expectedMonthly = [4.2396, 3.885, 1.614, 1.969, 1.543, 0.662, 0.2955, 0.842, 1.028, 1.8554, 2.077, 2.581];
  expectedMonthly.forEach((v, m) => {
    check(`monthly rate ${String(m + 1).padStart(2, '0')}월 @07:00 (per 10k ops)`, monthlyAt7[m], v, 0.01, 4);
  });

  // Calibration invariant: K is chosen so the 12-month × 24-hour × 4-op mean is 1.3/10k.
  let calSum = 0;
  let calN = 0;
  for (let m = 0; m < 12; m++) {
    for (let h = 0; h < 24; h++) {
      calSum += rateFor(engine, fields, scenario, m, h);
      calN++;
    }
  }
  check('calibration mean over 12 months × 24 hours (K target)', calSum / calN, 1.3, 1e-3, 5);

  // Contributions must add back up to the expected value.
  check(
    'sum of operation contributions',
    risk.byOp.reduce((a, o) => a + o.rate, 0),
    risk.expectedPer10k,
    1e-6,
    4,
  );
  check(
    'sum of species contributions',
    risk.bySpecies.reduce((a, s) => a + s.rate, 0),
    risk.expectedPer10k,
    1e-6,
    4,
  );

  const opRate = (id) => find(risk.byOp, (o) => o.id === id, `operation ${id}`).rate;
  check('south approach (arr01) rate', opRate('arr01'), 0.7416, 0.02, 4);
  check('south departure (dep19) rate', opRate('dep19'), 0.5068, 0.02, 4);
  check('north approach (arr19) rate', opRate('arr19'), 0.3928, 0.02, 4);
  check('north departure (dep01) rate', opRate('dep01'), 0.2142, 0.02, 4);

  const spShare = (id) => find(risk.bySpecies, (s) => s.id === id, `species ${id}`).share;
  check('gull share (~50%)', spShare('gull'), 0.5034, 0.01, 3);
  check('resident share (~27%)', spShare('resident'), 0.2718, 0.01, 3);
  check('migrant share (~22%)', spShare('migrant'), 0.2189, 0.01, 3);
  check('raptor share (~1%)', spShare('raptor'), 0.006, 0.005, 4);

  // ── 2. Oreum cut scenario ──────────────────────────────────────────────
  section('2. Oreum cut scenario (KDI / OLS preset)');
  const cutStats = scenario.stats.filter((s) => s.status === 'cut');
  checkEqual('cut oreums (of 10 reviewed)', cutStats.length, 9);
  checkEqual('OLS obstacles remaining', scenario.obstacleCount, 0);
  checkValue('은월봉 status is clear', find(scenario.stats, (s) => s.id === 'eunwol', 'oreum eunwol').status, 'clear');

  check('total cut volume (m³)', scenario.totalCutM3, 335265048, 500000, 0);
  check('  footprint cut volume (m³)', scenario.footprintCutM3, 52242674, 100000, 0);
  check('  oreum cut volume (m³)', scenario.oreumCutM3, 283022373, 500000, 0);
  check(
    'total cut = footprint cut + oreum cut',
    scenario.totalCutM3,
    scenario.footprintCutM3 + scenario.oreumCutM3,
    1,
    0,
  );
  check('total fill volume (m³)', scenario.totalFillM3, 17105677, 50000, 0);
  check('other-terrain OLS exceedance area (km²)', scenario.otherViolationAreaKm2, 31.322, 0.05, 3);

  // Display strings shown in the UI header cards (README: 3.35억 / 2.83억).
  const fmt = (label, actual, expected) => {
    if (actual === expected) {
      passed++;
      console.log(`  PASS  ${label}: "${actual}"`);
    } else {
      failures.push(label);
      console.log(`  FAIL  ${label}: "${actual}" (expected "${expected}")`);
    }
  };
  fmt('formatted total cut volume', scenarioMod.formatVolume(scenario.totalCutM3), '3.35억 ㎥');
  fmt('formatted oreum cut volume', scenarioMod.formatVolume(scenario.oreumCutM3), '2.83억 ㎥');

  // Model cut depths (1 decimal, current model values; README v0.3 quotes the
  // same numbers rounded to integers: 94·96·74·64·50·48·47·47·47 m).
  const depth = (id) => find(scenario.stats, (s) => s.id === id, `oreum ${id}`).cutDepthM;
  const expectedDepths = [
    ['nangkki', 94.3, '90'],
    ['yugeon', 95.7, '95'],
    ['moguri', 73.9, '100'],
    ['dokja', 63.5, '60'],
    ['hugok', 50.2, '50'],
    ['daesusan', 47.9, '40'],
    ['tong', 47.2, '45'],
    ['nasiri', 46.7, '45'],
    ['daewang', 46.8, '55'],
  ];
  for (const [id, m, reported] of expectedDepths) {
    check(`model cut depth ${id} (m; reported ${reported}m)`, depth(id), m, 0.15, 1);
  }

  // Alternative scenarios mentioned in README / comparison table.
  const noneSc = engine.presets.none.scenario;
  checkEqual('minimal-cut scenario: cut oreums', noneSc.stats.filter((s) => s.status === 'cut').length, 0);
  checkEqual('minimal-cut scenario: OLS obstacles', noneSc.obstacleCount, 9);
  check('minimal-cut scenario: max remaining obstacle (m)', noneSc.maxRemainingObstacleM, 95.71, 0.1, 2);
  check('minimal-cut scenario: footprint cut only (m³)', noneSc.totalCutM3, 52242674, 100000, 0);

  const noDaesusan = getScenario(
    engine.world,
    ALL_OREUM_IDS.filter((id) => id !== 'daesusan'),
  );
  checkEqual('"no 대수산봉" scenario: cut oreums (of 9)', noDaesusan.stats.filter((s) => s.status === 'cut').length, 8);
  check('"no 대수산봉" scenario: total cut (m³)', noDaesusan.totalCutM3, 331290335, 500000, 0);

  // ── 3. Farmland loss (ESA WorldCover 2021) ─────────────────────────────
  section('3. Farmland inside footprint (ESA WorldCover 2021 v200)');
  check('footprint area (km²)', CROPLAND_STATS.footprintAreaKm2, 5.682, 0.002, 3);
  check('cropland inside footprint (km²)', CROPLAND_STATS.croplandInFootprintKm2, 1.351, 0.002, 3);
  check('cropland inside footprint (ha)', CROPLAND_STATS.croplandInFootprintHa, 135.1, 0.2, 1);
  check('cropland share of footprint (%)', CROPLAND_STATS.croplandSharePct, 23.8, 0.1, 1);
  check(
    'sum of village shares = cropland (km²)',
    CROPLAND_STATS.byVillage.reduce((a, v) => a + v.areaKm2, 0),
    CROPLAND_STATS.croplandInFootprintKm2,
    0.002,
    3,
  );
  check(
    'sum of land-cover classes = footprint (km²)',
    CROPLAND_STATS.classInside.reduce((a, c) => a + c.km2, 0),
    CROPLAND_STATS.footprintAreaKm2,
    0.002,
    3,
  );

  // ── 4. Sumgol / flood model ────────────────────────────────────────────
  section('4. Sumgol flood model (KDI scenario, 100 mm, buried)');
  const flood = simulateSumgol(engine.world, scenario, 'buried', 100);
  check('runoff volume (m³)', flood.runoffM3, 524393, 1000, 0);
  check('flooded area (km²)', flood.floodedAreaKm2, 0.40047, 0.003, 4);
  check('max depth (m)', flood.maxDepthM, 3.9223, 0.05, 3);
  check('stored volume = runoff volume (m³)', flood.storedM3, flood.runoffM3, 1, 0);
  checkEqual('buried sumgol points', flood.buriedCount, 10);
  checkEqual('outside sumgol points kept', flood.activeCount, 4);
  checkValue('stream lost flag', flood.streamLost, true);
  check(
    'zone flooded areas sum to total (km²)',
    flood.zones.reduce((a, z) => a + z.floodedAreaKm2, 0),
    flood.floodedAreaKm2,
    1e-9,
    4,
  );
  check(
    'zone volumes sum to stored volume (m³)',
    flood.zones.reduce((a, z) => a + z.volumeM3, 0),
    flood.storedM3,
    1,
    0,
  );

  const z = (id) => find(flood.zones, (zz) => zz.id === id, `flood zone ${id}`);
  check('  온평리 일대 depth (m)', z('onpyeong').maxDepthM, 2.08, 0.03, 2);
  check('  온평리 일대 flooded area (km²)', z('onpyeong').floodedAreaKm2, 0.19598, 0.002, 3);
  check('  신산리 일대 depth (m)', z('sinsan').maxDepthM, 2.406, 0.03, 2);
  check('  신산리 일대 flooded area (km²)', z('sinsan').floodedAreaKm2, 0.11929, 0.002, 3);
  check('  수산리 남부 depth (m)', z('susan').maxDepthM, 3.922, 0.05, 2);
  check('  수산리 남부 flooded area (km²)', z('susan').floodedAreaKm2, 0.08521, 0.002, 3);

  const preserved = simulateSumgol(engine.world, scenario, 'preserve', 100);
  check('preserve mode: flooded area (km²)', preserved.floodedAreaKm2, 0, 1e-9, 3);
  check('preserve mode: max depth (m)', preserved.maxDepthM, 0, 1e-9, 3);
  check('preserve mode: stored volume (m³)', preserved.storedM3, 0, 1e-9, 0);

  // Sensitivity check (documented in VALIDATION.md): runoff and storage scale linearly with rainfall.
  const flood20 = simulateSumgol(engine.world, scenario, 'buried', 20);
  const flood200 = simulateSumgol(engine.world, scenario, 'buried', 200);
  check('20 mm runoff = 0.2 × 100 mm runoff (m³)', flood20.runoffM3, flood.runoffM3 * 0.2, 1, 0);
  check('200 mm runoff = 2 × 100 mm runoff (m³)', flood200.runoffM3, flood.runoffM3 * 2, 1, 0);

  // ── 5. Input-data integrity ────────────────────────────────────────────
  section('5. Input-data integrity');
  checkEqual('GBIF spatial: raw coordinate records', BIRD_SPATIAL.recordsRaw, 32432);
  checkEqual('GBIF spatial: usable records', BIRD_SPATIAL.recordsUsed, 31849);
  check(
    'GBIF spatial: group records sum = usable records',
    Object.values(BIRD_SPATIAL.recordsByGroup).reduce((a, b) => a + b, 0),
    BIRD_SPATIAL.recordsUsed,
    0,
    0,
  );
  checkEqual('GBIF seasonal: total records (2026-12-22)', GBIF_OBS.totalRecords, 31805);
  // Documented caveat (VALIDATION.md §7): the stored monthly series do not sum to
  // totalRecords (31,805). overall.months = 27,257 and the four group series = 28,977.
  // The model uses only the normalized per-group indices, so this does not change risk.
  check(
    'GBIF seasonal: overall monthly series sum (caveat: ≠ totalRecords)',
    GBIF_OBS.overall.months.reduce((a, b) => a + b, 0),
    27257,
    0,
    0,
  );
  check(
    'GBIF seasonal: four group monthly series sum (caveat: ≠ totalRecords)',
    Object.values(GBIF_OBS.groups).reduce((a, g) => a + g.months.reduce((x, y) => x + y, 0), 0),
    28977,
    0,
    0,
  );
  checkEqual('reviewed oreums', siteMod.OREUMS.length, 10);
  checkEqual('oreum ids match ALL_OREUM_IDS', cutIds.length, siteMod.OREUMS.length);
} catch (err) {
  failures.push(`unhandled error: ${err?.message ?? err}`);
  console.error(err);
} finally {
  await server.close();
}

console.log(`\n${passed} checks passed, ${failures.length} failed.`);
if (failures.length) {
  console.error('Failed checks:');
  for (const f of failures) console.error(`  - ${f}`);
  process.exitCode = 1;
} else {
  console.log('All numeric regression checks passed.');
}
