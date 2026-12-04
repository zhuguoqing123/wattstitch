// WattStitch core logic — pure functions, no DOM.
// Shared by index.html (browser) and tests/run.mjs (Node).
// Domain rules live in .kiro/steering/sizing-rules.md; keep the two in sync.

// ---------- Room sizing ----------

export const W_PER_M2_MIN = 180;      // low end of the field sizing band
export const W_PER_M2_TYPICAL = 200;  // mid-band reference point
export const W_PER_M2_MAX = 220;      // high end (top-floor / west-facing rooms)
// Sizing defaults to the top of the band: size for the hottest day, because an
// undersized unit is the one customers call about in August. The UI slider
// lets the salesperson re-size anywhere in 180–220 for shaded rooms.
export const W_PER_M2_DEFAULT = W_PER_M2_MAX;

// Standard single indoor-unit tiers in watts (codes 18/22/25/28/32/36).
// 3,600 W is the largest single unit in this standard list; a room whose load
// exceeds it is split across two (or more) matched units rather than being
// silently clamped to an undersized pick.
export const INDOOR_TIERS_W = [1800, 2200, 2500, 2800, 3200, 3600];
export const MAX_SINGLE_UNIT_W = INDOOR_TIERS_W[INDOOR_TIERS_W.length - 1];

// Common VRF outdoor unit sizes in watts.
export const OUTDOOR_SIZES_W = [8000, 10000, 12000, 14000, 16000, 18000, 20000, 22400, 28000, 33500];

export const SIMULTANEITY = 0.85; // not every room peaks at the same moment

export function roomArea(lengthM, widthM) {
  return lengthM * widthM;
}

export function loadRangeW(areaM2) {
  return {
    min: areaM2 * W_PER_M2_MIN,
    typical: areaM2 * W_PER_M2_TYPICAL,
    max: areaM2 * W_PER_M2_MAX,
  };
}

export function clampCoefficient(wPerM2) {
  const c = Number.isFinite(wPerM2) ? wPerM2 : W_PER_M2_DEFAULT;
  return Math.min(W_PER_M2_MAX, Math.max(W_PER_M2_MIN, c));
}

// Smallest single tier that covers the load; clamps to the largest tier.
// (pickUnits is the entry point that handles loads above one unit.)
export function pickTier(loadW) {
  for (const t of INDOOR_TIERS_W) {
    if (t >= loadW) return t;
  }
  return MAX_SINGLE_UNIT_W;
}

// Pick indoor units for a load: one unit while the load fits the standard
// list, otherwise split into the fewest matched units that cover it.
// A load of exactly 3,600 W stays a single 36; 3,600.01 W splits.
export function pickUnits(loadW) {
  const load = Math.max(0, loadW || 0);
  const count = Math.max(1, Math.ceil(load / MAX_SINGLE_UNIT_W));
  const tierW = pickTier(load / count);
  const tierCode = Math.round(tierW / 100);
  return {
    count,
    tierW,
    tierCode,
    totalW: count * tierW,
    label: count > 1 ? `${count} × ${tierCode}` : `${tierCode}`,
    split: count > 1,
  };
}

export function pickOutdoor(loadW) {
  for (const s of OUTDOOR_SIZES_W) {
    if (s >= loadW) return s;
  }
  return OUTDOOR_SIZES_W[OUTDOOR_SIZES_W.length - 1];
}

// 1 匹 (pi) ≈ 2500 W of nominal cooling capacity.
export function wToPi(w) {
  return w / 2500;
}

export function sizeRoom({ name, lengthM, widthM }, wPerM2 = W_PER_M2_DEFAULT) {
  const coeff = clampCoefficient(wPerM2);
  const area = roomArea(lengthM, widthM);
  const range = loadRangeW(area);
  const loadAtCoeff = area * coeff;
  const units = pickUnits(loadAtCoeff);
  return {
    name,
    lengthM,
    widthM,
    area,
    coeffWPerM2: coeff,
    loadMin: range.min,
    loadTypical: range.typical,
    loadMax: range.max,
    loadAtCoeff,
    unitCount: units.count,
    unitTierW: units.tierW,
    tierCode: units.tierCode,
    tierLabel: units.label,
    split: units.split,
    tierW: units.totalW, // total connected capacity for this room
    coversMax: units.totalW >= range.max,
  };
}

export function sizeHome(rooms, wPerM2 = W_PER_M2_DEFAULT) {
  const coeff = clampCoefficient(wPerM2);
  const sized = rooms.map((r) => sizeRoom(r, coeff));
  const totalArea = sized.reduce((s, r) => s + r.area, 0);
  const totalLoadTypical = sized.reduce((s, r) => s + r.loadTypical, 0);
  const totalLoadAtCoeff = sized.reduce((s, r) => s + r.loadAtCoeff, 0);
  const totalTierW = sized.reduce((s, r) => s + r.tierW, 0);
  const outdoorSuggestedW = pickOutdoor(totalTierW * SIMULTANEITY);
  return { rooms: sized, coeffWPerM2: coeff, totalArea, totalLoadTypical, totalLoadAtCoeff, totalTierW, outdoorSuggestedW };
}

// ---------- Meter truth ----------
// A cumulative kWh meter should never go down. Real sensors glitch and dip
// (a rebooting device briefly reports 0 or a stale value). Delta (last −
// first) is the truth for such a meter. Prometheus increase() assumes every
// decrease is a counter reset to zero, so after each dip it counts the whole
// climb back — including the entire pre-dip total — as fresh consumption.

export function deltaKwh(readings) {
  if (!readings || readings.length < 2) return 0;
  return readings[readings.length - 1] - readings[0];
}

// Prometheus increase() semantics (without extrapolation): each rise adds
// its difference; each decrease is treated as a reset, so the value after
// the drop counts in full as consumption since the "reset".
export function increaseStyleKwh(readings) {
  if (!readings || readings.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < readings.length; i++) {
    const d = readings[i] - readings[i - 1];
    total += d > 0 ? d : readings[i];
  }
  return total;
}

export function dipDepths(readings) {
  const dips = [];
  if (!readings) return dips;
  for (let i = 1; i < readings.length; i++) {
    const d = readings[i] - readings[i - 1];
    if (d < 0) dips.push({ index: i, depth: -d, before: readings[i - 1], after: readings[i] });
  }
  return dips;
}

export function meterTruth(readings) {
  const delta = deltaKwh(readings);
  const inc = increaseStyleKwh(readings);
  const dips = dipDepths(readings);
  const overcountKwh = inc - delta;
  const overcountPct = delta > 0 ? (overcountKwh / delta) * 100 : 0;
  const ratio = delta > 0 ? inc / delta : 0;
  return {
    samples: readings ? readings.length : 0,
    deltaKwh: delta,
    increaseKwh: inc,
    overcountKwh,
    overcountPct,
    ratio,
    dipCount: dips.length,
    dips,
  };
}

// ---------- System recommendation ----------
// 天氟地水 (VRF + hydronic floor): refrigerant direct-expansion cooling,
// water floor heating via hydro module. Fast, efficient cooling; refrigerant
// flow can be audible in bedrooms on winter nights.
// 天水地水 (air-to-water): water carries both cooling (fan coils) and floor
// heating. No refrigerant in rooms, quieter and gentler; slower response,
// shines in larger homes.

export function recommendSystem({
  areaM2,
  noiseSensitiveBedrooms = false,
  floors = 1,
  heatingFirst = false,
  lightSleepers = false,
  coolingFirst = false,
}) {
  const reasons = [];
  if (lightSleepers || noiseSensitiveBedrooms) {
    reasons.push('Light sleepers: no refrigerant lines in the bedroom means no winter flow noise at night.');
  }
  if (heatingFirst && !coolingFirst) {
    reasons.push('Heating-first home: water-fed floor heating is the gentlest, most even heat, and the same loop covers cooling.');
  }
  if (areaM2 >= 180) {
    reasons.push('Large floor area: a water loop distributes heat evenly across many rooms and floors.');
  }
  if (floors >= 3) {
    reasons.push('Three or more floors: hydronic distribution handles vertical runs gracefully.');
  }
  if (reasons.length > 0) {
    return { system: 'air-to-water', label: 'Air-to-water （天水地水）', reasons };
  }
  return {
    system: 'vrf-hydronic',
    label: 'VRF + hydronic floor （天氟地水）',
    reasons: [
      coolingFirst
        ? 'Cooling-first home: refrigerant direct-expansion pulls rooms down fastest and sips power in summer.'
        : 'Compact home: refrigerant direct-expansion cools fast and sips power in summer.',
      'Floor heating still comes from water, so winter comfort is the same underfoot.',
    ],
  };
}

// ---------- Sample data (desensitized, from field patterns) ----------

// Floor-plan presets for on-site demos: typical room sizes, editable after
// loading. Room names are Chinese because the sheet goes to customers.
export const PRESETS = [
  {
    id: 'two-bed',
    label: '两室一厅',
    rooms: [
      { name: '客厅', lengthM: 4.5, widthM: 3.6 },
      { name: '主卧', lengthM: 3.8, widthM: 3.3 },
      { name: '次卧', lengthM: 3.2, widthM: 2.9 },
    ],
  },
  {
    id: 'three-bed',
    label: '三室两厅',
    rooms: [
      { name: '客厅', lengthM: 5.2, widthM: 4.0 },
      { name: '主卧', lengthM: 4.5, widthM: 3.6 },
      { name: '次卧', lengthM: 3.8, widthM: 3.2 },
      { name: '书房', lengthM: 3.2, widthM: 2.8 },
    ],
  },
  {
    id: 'four-bed',
    label: '四室两厅',
    rooms: [
      { name: '客厅', lengthM: 5.6, widthM: 4.2 },
      { name: '主卧', lengthM: 4.8, widthM: 3.8 },
      { name: '次卧', lengthM: 3.8, widthM: 3.2 },
      { name: '儿童房', lengthM: 3.4, widthM: 3.0 },
      { name: '书房', lengthM: 3.2, widthM: 2.8 },
    ],
  },
];

// One-page sizing sheet data for the customer export. Pure aggregation of a
// sizeHome() result; totals must always match the sizing table exactly.
export function exportSheetData(home, companyName = '') {
  const rows = home.rooms.map((r) => ({
    name: r.name,
    area: r.area,
    loadW: r.loadAtCoeff,
    unitLabel: r.tierLabel,
    unitCount: r.unitCount,
    unitW: r.tierW,
    pi: wToPi(r.tierW),
  }));
  return {
    companyName,
    coeffWPerM2: home.coeffWPerM2,
    rows,
    totalArea: home.totalArea,
    totalLoadW: home.totalLoadAtCoeff,
    totalUnits: rows.reduce((s, r) => s + r.unitCount, 0),
    totalUnitW: home.totalTierW,
    outdoorSuggestedW: home.outdoorSuggestedW,
  };
}

export const SAMPLE_ROOMS = [
  { name: 'Living room', lengthM: 5.2, widthM: 4.0 },
  { name: 'Master bedroom', lengthM: 4.5, widthM: 3.6 },
  { name: 'Second bedroom', lengthM: 3.8, widthM: 3.2 },
  { name: 'Study', lengthM: 3.2, widthM: 2.8 },
];

// One week of cumulative kWh readings with two sensor glitches:
// Day 3 the reporting device reboots and briefly reports 0.0 before
// recovering; Day 5 it emits a stale value (12,545.0) once, then recovers.
// True consumption (delta) = 132.4 kWh. Prometheus increase() reports
// 25,242.8 kWh — about 191× the truth.
export const SAMPLE_READINGS = [
  12480.0, 12499.2, 12517.8, 12536.1, 0.0, 12538.4,
  12556.9, 12574.3, 12545.0, 12577.6, 12595.1, 12612.4,
];
