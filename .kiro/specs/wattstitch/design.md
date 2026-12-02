# Design — WattStitch

## Overview

WattStitch is a static single-page app with three sections (sizing, meter truth,
system choice). All computation lives in `app-core.js`, a DOM-free ES module of pure
functions. `index.html` owns presentation and wiring only. This split lets the same
math run in the browser and under Node property tests, and keeps the door open to
reusing the core in a future mini-program or quoting tool.

## Architecture

```
index.html ──imports──▶ app-core.js ◀──imports── tests/run.mjs (Node)
   │                        │
   ├─ sizing UI             ├─ sizeRoom / sizeHome / pickTier / pickOutdoor
   ├─ meter UI + SVG chart  ├─ deltaKwh / increaseStyleKwh / meterTruth
   └─ comparison + verdict  └─ recommendSystem
```

- No framework, no bundler: ES modules are served as-is by GitHub Pages.
- State is a plain `rooms` array in the page; every edit re-renders results.
- The meter chart is hand-built SVG (polyline + dip markers), no chart library.

## Components and interfaces

### Sizing (`sizeRoom`, `sizeHome`)

- Input: `{ name, lengthM, widthM }` per room.
- `loadRangeW(area)` → `{ min, typical, max }` at 180/200/220 W/m².
- `pickUnits(loadW)` → fewest matched standard units covering the load:
  `{ count, tierW, tierCode, totalW, label, split }`. One unit up to 3,600 W;
  above that, split (exactly 3,600 W stays a single 36).
- `sizeRoom(room, coeff)` / `sizeHome(rooms, coeff)` size at the selected
  coefficient (180–220, default 220); `sizeHome` adds totals and
  `pickOutdoor(totalTierW × 0.85)`.

### Meter truth (`deltaKwh`, `increaseStyleKwh`, `meterTruth`)

- `deltaKwh` = last − first.
- `increaseStyleKwh` implements Prometheus increase() reset correction: rises
  add their difference; a decrease counts the post-drop value in full (the
  counter is assumed to have reset to zero and climbed back).
- `meterTruth` bundles both totals, overcount (kWh, %, ratio), dip count and
  dip depths.

### Recommendation (`recommendSystem`)

- Rule-based: light sleepers / noise-sensitive bedrooms, heating-first profile,
  area ≥ 180 m², or floors ≥ 3 → air-to-water with reasons; otherwise
  (including cooling-first) VRF + hydronic floor with reasons.

## Data models

- Room: `{ name: string, lengthM: number, widthM: number }`
- SizedRoom: Room + `{ area, coeffWPerM2, loadMin, loadTypical, loadMax,
  loadAtCoeff, unitCount, unitTierW, tierCode, tierLabel, split, tierW,
  coversMax }`
- MeterTruth: `{ samples, deltaKwh, increaseKwh, overcountKwh, overcountPct,
  ratio, dipCount, dips: [{ index, depth, before, after }] }`
- Recommendation: `{ system, label, reasons: string[] }`

## Correctness properties

Each property is enforced by `tests/run.mjs` (seeded RNG, 100–500 cases each).

- **P1 — Unit coverage, fewest units, boundary.** For any load, `pickUnits`
  total capacity ≥ load, uses the fewest units, picks the smallest tier covering
  the per-unit share, and is monotone; exactly 3,600 W is one 36, above splits.
  _(Req 1.2, 1.3)_
- **P2 — Room math.** `area = L × W`; `loadAtCoeff = area × coeff`; picked units
  cover the coefficient load; split iff load > 3,600 W; band loads ordered.
  _(Req 1.1, 1.2)_
- **P3 — Home totals.** Total area and connected capacity equal the sums over rooms;
  suggested outdoor size covers `totalTierW × 0.85`. _(Req 1.4)_
- **P4 — Meter gap identity.** For any series, `increase() − delta` equals the
  sum of the readings just before each drop (reset correction), hence
  increase() never undercounts delta. _(Req 2.1, 2.2)_
- **P5 — Monotonic agreement.** On a non-decreasing series both methods agree
  exactly. _(Req 2.4)_
- **P6 — Scaling.** Doubling both room dimensions quadruples the design load.
  _(Req 1.1)_
- **P7 — Recommendation rules.** Light sleepers / heating-first / ≥180 m² →
  air-to-water; cooling-first and compact quiet homes → VRF + hydronic.
  _(Req 3.3)_
- **Sample sanity.** The shipped sample week yields delta 132.4 kWh and
  increase() 25,242.8 kWh with 2 glitches; sample picks at 220 W/m² are
  2 × 25 · 36 · 28 · 22 and at 190 W/m² are 2 × 22 · 32 · 25 · 18 — the exact
  values the video script and submission copy promise. _(Req 1.5, 2.5)_

## Error handling

- Non-numeric or negative dimensions are clamped to 0; zero-area rooms render with
  zero load instead of breaking totals.
- Meter input parsing ignores empty tokens and non-numeric junk; fewer than two
  readings yields a prompt instead of a chart.
- Loads above the largest single unit (3,600 W) split across matched units;
  the pick is labeled (e.g. "2 × 25") and flagged `split` in the UI.

## Testing strategy

- Property-based tests over the pure core (this file's P1–P7), zero dependencies,
  runnable as `node tests/run.mjs` in CI or locally.
- Manual browser pass at phone and desktop widths before submission: sizing edits,
  sample loads, meter analysis, verdict changes.
- The demo video exercises the same paths the tests cover, so what judges see is
  what the properties guarantee.
