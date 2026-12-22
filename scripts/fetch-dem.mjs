#!/usr/bin/env node
/**
 * SRTM 30m DEM 수집 스크립트 → src/data/dem.ts (상세 24km) + src/data/jejuDem.ts (제주 전도 96km)
 *
 *   node scripts/fetch-dem.mjs
 *
 * OpenTopoData 공개 API(https://www.opentopodata.org, SRTM 30m)를 1.05초 간격으로 호출한다.
 * 하루 호출 한도(1,000회)가 있으므로 전체 재수집은 하루 한 번 이내로.
 * 데이터: NASA/USGS SRTM, OpenTopoData 경유(CC BY 4.0). API가 null을 주는 바다·무자료 셀은 0으로 저장한다.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));

const TARGETS = [
  {
    label: '상세(24km)',
    out: resolve(HERE, '../src/data/dem.ts'),
    exportName: 'DEM',
    lat0: 33.3, lat1: 33.53, lon0: 126.74, lon1: 127.016, step: 0.003,
  },
  {
    label: '제주 전도(96km)',
    out: resolve(HERE, '../src/data/jejuDem.ts'),
    exportName: 'JEJU_DEM',
    lat0: 33.04, lat1: 33.6, lon0: 126.1, lon1: 127.0, step: 0.01,
  },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const round4 = (v) => Math.round(v * 1e4) / 1e4;
const BATCH = 95;

async function fetchGrid(t) {
  const lats = [];
  for (let i = 0; round4(t.lat0 + i * t.step) <= t.lat1 + 1e-9; i++) lats.push(round4(t.lat0 + i * t.step));
  const lons = [];
  for (let j = 0; round4(t.lon0 + j * t.step) <= t.lon1 + 1e-9; j++) lons.push(round4(t.lon0 + j * t.step));
  const pts = [];
  for (const la of lats) for (const lo of lons) pts.push([la, lo]);

  const elev = new Array(pts.length).fill(null);
  for (let k = 0; k < pts.length; k += BATCH) {
    const chunk = pts.slice(k, k + BATCH);
    const params = new URLSearchParams({ locations: chunk.map(([la, lo]) => `${la},${lo}`).join('|') });
    for (let attempt = 0; attempt < 4; attempt++) {
      const res = await fetch(`https://api.opentopodata.org/v1/srtm30m?${params}`, {
        headers: { 'User-Agent': 'jeju-sim-prototype/0.3 (research)' },
      });
      if (!res.ok) throw new Error(`OpenTopoData ${res.status}: ${await res.text()}`);
      const json = await res.json();
      if (json.status === 'OK' && json.results.length === chunk.length) {
        json.results.forEach((r, i) => (elev[k + i] = r.elevation ?? 0)); // null(바다·무자료) → 0
        break;
      }
      if (attempt === 3) throw new Error(`unexpected response at ${k}: ${JSON.stringify(json).slice(0, 200)}`);
      await sleep(3000);
    }
    process.stdout.write(`\r${t.label} ${Math.min(k + BATCH, pts.length)}/${pts.length}`);
    await sleep(1050);
  }
  console.log();

  const lines = [];
  lines.push('/**');
  lines.push(` * ${t.label} 지형 고도 데이터: SRTM 30m (OpenTopoData API, https://www.opentopodata.org/datasets/srtm/)`);
  lines.push(` * scripts/fetch-dem.mjs 로 생성. 원자료 30m 해상도를 ${t.step}° 간격으로 재샘플링했다.`);
  lines.push(' * 라이선스: SRTM 데이터는 NASA/USGS 공개 데이터, OpenTopoData 경유 (CC BY 4.0, OpenTopoData).');
  lines.push(' * elev[i*nLon + j] = 해수면 기준 고도(m). 0은 바다·무자료. i는 남→북(lat 증가), j는 서→동(lon 증가).');
  lines.push(' */');
  lines.push(`export const ${t.exportName} = {`);
  lines.push(`  lat0: ${t.lat0},`);
  lines.push(`  lon0: ${t.lon0},`);
  lines.push(`  dLat: ${t.step},`);
  lines.push(`  dLon: ${t.step},`);
  lines.push(`  nLat: ${lats.length},`);
  lines.push(`  nLon: ${lons.length},`);
  lines.push('  elev: [');
  for (let i = 0; i < elev.length; i += 24) lines.push('    ' + elev.slice(i, i + 24).map((v) => Math.round((v ?? 0) * 10) / 10).join(',') + ',');
  lines.push('  ] as number[],');
  lines.push('};');
  lines.push('');
  writeFileSync(t.out, lines.join('\n'));
  console.log('wrote', t.out, `(${lats.length}×${lons.length})`);
}

for (const t of TARGETS) await fetchGrid(t);
