// Property-based tests for WattStitch core logic. Zero dependencies.
// Run: node tests/run.mjs
// Each property maps to a correctness property in .kiro/specs/wattstitch/design.md.

import {
  INDOOR_TIERS_W,
  MAX_SINGLE_UNIT_W,
  W_PER_M2_MIN,
  W_PER_M2_MAX,
  W_PER_M2_DEFAULT,
  pickTier,
  pickUnits,
  sizeRoom,
  sizeHome,
  deltaKwh,
  increaseStyleKwh,
  meterTruth,
  recommendSystem,
  wToPi,
  PRESETS,
  exportSheetData,
  SAMPLE_READINGS,
  SAMPLE_ROOMS,
} from '../app-core.js';

// Seeded RNG (mulberry32) so failures reproduce.
function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let failures = 0;
function check(name, cond, detail = '') {
  if (!cond) {
    failures++;
    console.error(`FAIL ${name} ${detail}`);
  }
}

const rand = rng(20261202);

// P1: pickUnits always covers the load, uses the fewest units, and picks the
// smallest tier that covers the per-unit share. Total capacity is monotone.
for (let i = 0; i < 500; i++) {
  const load = rand() * MAX_SINGLE_UNIT_W * 4;
  const u = pickUnits(load);
  check('P1 covers', u.totalW >= load - 1e-9, `load=${load} total=${u.totalW}`);
  check('P1 fewest units', (u.count - 1) * MAX_SINGLE_UNIT_W < load + 1e-9, `load=${load} count=${u.count}`);
  check('P1 smallest tier', u.tierW === pickTier(load / u.count), `load=${load}`);
  check('P1 tier in list', INDOOR_TIERS_W.includes(u.tierW));
  const bigger = load + rand() * 500;
  check('P1 monotone', pickUnits(bigger).totalW >= u.totalW, `load=${load} bigger=${bigger}`);
}
// Boundary: exactly 3,600 W is one 36; a hair above splits into two units.
check('P1 boundary 3600 single', pickUnits(3600).count === 1 && pickUnits(3600).tierCode === 36);
check('P1 boundary 3600+ splits', pickUnits(3600.01).count === 2);

// P2: sizeRoom math — area, band loads, coefficient load, unit coverage.
for (let i = 0; i < 500; i++) {
  const lengthM = 1 + rand() * 9;
  const widthM = 1 + rand() * 9;
  const coeff = W_PER_M2_MIN + rand() * (W_PER_M2_MAX - W_PER_M2_MIN);
  const r = sizeRoom({ name: 'R', lengthM, widthM }, coeff);
  check('P2 area', Math.abs(r.area - lengthM * widthM) < 1e-9);
  check('P2 coeff load', Math.abs(r.loadAtCoeff - r.area * coeff) < 1e-9);
  check('P2 units cover', r.tierW >= r.loadAtCoeff - 1e-9, `tier=${r.tierW} load=${r.loadAtCoeff}`);
  check('P2 range order', r.loadMin <= r.loadTypical && r.loadTypical <= r.loadMax);
  check('P2 split iff over cap', r.split === (r.loadAtCoeff > MAX_SINGLE_UNIT_W));
}

// P3: sizeHome totals are the sums of rooms; outdoor covers simultaneity load.
for (let i = 0; i < 200; i++) {
  const n = 1 + Math.floor(rand() * 6);
  const rooms = Array.from({ length: n }, (_, k) => ({
    name: `Room ${k}`,
    lengthM: 2 + rand() * 6,
    widthM: 2 + rand() * 5,
  }));
  const home = sizeHome(rooms);
  const sumArea = home.rooms.reduce((s, r) => s + r.area, 0);
  const sumTier = home.rooms.reduce((s, r) => s + r.tierW, 0);
  check('P3 area sum', Math.abs(home.totalArea - sumArea) < 1e-9);
  check('P3 tier sum', home.totalTierW === sumTier);
  check('P3 outdoor', home.outdoorSuggestedW >= Math.min(sumTier * 0.85, 33500));
}

// P4: Prometheus increase() semantics — increase − delta equals the sum of
// the readings just before each drop (each dip is treated as a reset, so the
// whole pre-dip total is re-counted). Hence increase never undercounts delta.
for (let i = 0; i < 500; i++) {
  const n = 2 + Math.floor(rand() * 30);
  let v = 1000 + rand() * 5000;
  const readings = [v];
  for (let k = 1; k < n; k++) {
    v += (rand() - 0.25) * 30; // mostly climbs, sometimes dips
    if (v < 0) v = 0; // a rebooting sensor can report 0, never negative
    readings.push(v);
  }
  const inc = increaseStyleKwh(readings);
  const delta = deltaKwh(readings);
  check('P4 inc>=delta', inc >= delta - 1e-9, `inc=${inc} delta=${delta}`);
  let resetSum = 0;
  for (let k = 1; k < readings.length; k++) {
    if (readings[k] < readings[k - 1]) resetSum += readings[k - 1];
  }
  check('P4 gap==pre-dip sum', Math.abs(inc - delta - resetSum) < 1e-6, `gap=${inc - delta} resets=${resetSum}`);
}

// P5: on a non-decreasing series both methods agree exactly.
for (let i = 0; i < 200; i++) {
  const n = 2 + Math.floor(rand() * 20);
  let v = rand() * 1000;
  const readings = [v];
  for (let k = 1; k < n; k++) { v += rand() * 20; readings.push(v); }
  check('P5 agree', Math.abs(increaseStyleKwh(readings) - deltaKwh(readings)) < 1e-9);
}

// P6: scaling — doubling both dimensions quadruples the load at any coefficient.
for (let i = 0; i < 100; i++) {
  const lengthM = 1 + rand() * 5;
  const widthM = 1 + rand() * 5;
  const a = sizeRoom({ name: 'A', lengthM, widthM });
  const b = sizeRoom({ name: 'B', lengthM: lengthM * 2, widthM: widthM * 2 });
  check('P6 scale', Math.abs(b.loadAtCoeff - 4 * a.loadAtCoeff) < 1e-6);
}

// P7: recommendation rules, including the profile chips from the demo.
check('P7 noise', recommendSystem({ areaM2: 90, noiseSensitiveBedrooms: true }).system === 'air-to-water');
check('P7 large', recommendSystem({ areaM2: 200 }).system === 'air-to-water');
check('P7 compact', recommendSystem({ areaM2: 90 }).system === 'vrf-hydronic');
check('P7 heating+light', recommendSystem({ areaM2: 58, heatingFirst: true, lightSleepers: true }).system === 'air-to-water');
check('P7 cooling-first flips', recommendSystem({ areaM2: 58, coolingFirst: true }).system === 'vrf-hydronic');
check('P7 pi', wToPi(2500) === 1);

// P8: every preset is loadable — rooms have positive dimensions and the
// sized home covers each room's design load at the default coefficient.
for (const preset of PRESETS) {
  check(`P8 preset ${preset.id} rooms`, preset.rooms.length >= 3);
  for (const r of preset.rooms) {
    check(`P8 preset ${preset.id} dims`, r.lengthM > 0 && r.widthM > 0 && typeof r.name === 'string' && r.name.length > 0);
  }
  const home = sizeHome(preset.rooms.map(r => ({ ...r })));
  for (const r of home.rooms) {
    check(`P8 preset ${preset.id} covers`, r.tierW >= r.loadAtCoeff - 1e-9, `room=${r.name}`);
  }
}

// P9: the export sheet is a faithful aggregation of sizeHome — same totals,
// unit counts add up, and the outdoor suggestion is carried through.
for (let i = 0; i < 200; i++) {
  const n = 1 + Math.floor(rand() * 6);
  const rooms = Array.from({ length: n }, (_, k) => ({
    name: `Room ${k}`,
    lengthM: 2 + rand() * 6,
    widthM: 2 + rand() * 5,
  }));
  const coeff = W_PER_M2_MIN + rand() * (W_PER_M2_MAX - W_PER_M2_MIN);
  const home = sizeHome(rooms, coeff);
  const sheet = exportSheetData(home, 'Test Co');
  check('P9 rows', sheet.rows.length === n);
  check('P9 area', Math.abs(sheet.totalArea - home.totalArea) < 1e-9);
  check('P9 load', Math.abs(sheet.totalLoadW - home.totalLoadAtCoeff) < 1e-9);
  check('P9 units', sheet.totalUnits === home.rooms.reduce((s, r) => s + r.unitCount, 0));
  check('P9 unitW', sheet.totalUnitW === home.totalTierW);
  check('P9 outdoor', sheet.outdoorSuggestedW === home.outdoorSuggestedW);
  check('P9 company', sheet.companyName === 'Test Co');
  for (let k = 0; k < n; k++) {
    check('P9 row load', Math.abs(sheet.rows[k].loadW - home.rooms[k].loadAtCoeff) < 1e-9);
    check('P9 row label', sheet.rows[k].unitLabel === home.rooms[k].tierLabel);
  }
}

// Sample-data sanity: the shipped demo must show exactly the values the
// video script, Devpost description, and blog post promise.
const sample = meterTruth(SAMPLE_READINGS);
check('SAMPLE dips', sample.dipCount === 2, `dips=${sample.dipCount}`);
check('SAMPLE delta', Math.abs(sample.deltaKwh - 132.4) < 1e-9, `delta=${sample.deltaKwh}`);
check('SAMPLE increase', Math.abs(sample.increaseKwh - 25242.8) < 1e-6, `inc=${sample.increaseKwh}`);

const at220 = sizeHome(SAMPLE_ROOMS, 220);
check('SAMPLE default coeff', W_PER_M2_DEFAULT === 220);
check('SAMPLE rooms', at220.rooms.length === 4);
check('SAMPLE living @220', at220.rooms[0].tierLabel === '2 × 25', `label=${at220.rooms[0].tierLabel}`);
check('SAMPLE master @220', at220.rooms[1].tierLabel === '36', `label=${at220.rooms[1].tierLabel}`);
check('SAMPLE second @220', at220.rooms[2].tierLabel === '28', `label=${at220.rooms[2].tierLabel}`);
check('SAMPLE study @220', at220.rooms[3].tierLabel === '22', `label=${at220.rooms[3].tierLabel}`);

const at190 = sizeHome(SAMPLE_ROOMS, 190);
check('SAMPLE living @190', at190.rooms[0].tierLabel === '2 × 22', `label=${at190.rooms[0].tierLabel}`);
check('SAMPLE master @190', at190.rooms[1].tierLabel === '32', `label=${at190.rooms[1].tierLabel}`);
check('SAMPLE second @190', at190.rooms[2].tierLabel === '25', `label=${at190.rooms[2].tierLabel}`);
check('SAMPLE study @190', at190.rooms[3].tierLabel === '18', `label=${at190.rooms[3].tierLabel}`);

if (failures > 0) {
  console.error(`\n${failures} propert${failures === 1 ? 'y' : 'ies'} failed.`);
  process.exit(1);
}
console.log('All WattStitch properties hold.');
console.log(`Sample meter: delta=${sample.deltaKwh.toFixed(1)} kWh, increase()=${sample.increaseKwh.toFixed(1)} kWh, ratio=${sample.ratio.toFixed(1)}x.`);
console.log(`Sample home @220: ${at220.rooms.map(r => `${r.name} ${r.tierLabel}`).join(' · ')}`);
console.log(`Sample home @190: ${at190.rooms.map(r => `${r.name} ${r.tierLabel}`).join(' · ')}`);
