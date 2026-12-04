# WattStitch — HVAC sizing + meter-truth lab

Three tools HVAC salespeople actually need, stitched into one page:

1. **Room sizing** — enter room dimensions, drag the 180–220 W/m² coefficient
   slider, and get standard indoor unit picks (rooms over 3,600 W split into two
   matched units), plus a suggested outdoor unit.
2. **Meter truth** — paste cumulative kWh readings and toggle between Prometheus
   increase() (25,242.8 kWh on the glitchy sample week) and delta (132.4 kWh —
   the truth) to see how reset correction invents consumption after sensor
   glitches.
3. **System choice** — VRF + hydronic floor （天氟地水） vs air-to-water （天水地水）,
   compared on summer energy, winter noise, and fit, with a rule-based
   recommendation for your home.

**Live demo:** https://zhuguoqing123.github.io/wattstitch/ · **Video:** https://www.youtube.com/watch?v=xmu4DhUCDqA

Built spec-first with [Kiro](https://kiro.dev) for Kiroween 2026 (Frankenstein
track): requirements, design, and tasks live in [`.kiro/specs/wattstitch`](.kiro/specs/wattstitch),
and steering docs in [`.kiro/steering`](.kiro/steering) encode the field sizing
rules the code follows.

## Run it

No build step, no dependencies. Open `index.html` in a browser, or serve the
folder:

```bash
npx serve .
```

Sample data is preloaded — sizing, meter analysis, and the recommendation all
work before you type anything. No login required.

## Tests

Core math is property-tested with plain Node (zero dependencies, seeded RNG):

```bash
node tests/run.mjs
# or
npm test
```

Properties cover unit coverage/fewest-units (incl. the 3,600 W boundary), room
and home totals, the increase()-vs-delta reset-correction identity,
monotonic-series agreement, scaling, the recommendation rules, and the exact
sample values the demo video shows. Each property maps to a correctness property in
`.kiro/specs/wattstitch/design.md`.

## Structure

- `index.html` — UI and wiring (presentation only)
- `app-core.js` — pure domain logic shared by the page and the tests
- `tests/run.mjs` — property-based tests
- `.kiro/` — Kiro specs (requirements → design → tasks) and steering docs

## License

MIT — see [LICENSE](LICENSE).
