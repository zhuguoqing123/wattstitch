# Implementation plan — WattStitch

- [x] 1. Core sizing math (`app-core.js`): load band, tier picking, home totals
  - `loadRangeW`, `pickTier`, `pickOutdoor`, `sizeRoom`, `sizeHome`, `wToPi`
  - _Requirements: 1.1, 1.2, 1.4_
- [x] 2. Meter-truth math: delta vs increase()-style accounting
  - `deltaKwh`, `increaseStyleKwh`, `dipDepths`, `meterTruth`
  - _Requirements: 2.1, 2.2_
- [x] 3. System recommendation rules
  - `recommendSystem` with explicit reason strings
  - _Requirements: 3.2, 3.3_
- [x] 4. Property-based tests for the core (`tests/run.mjs`)
  - P1–P7 plus shipped-sample sanity checks; seeded RNG for reproducibility
  - _Requirements: 4.4_
- [x] 5. Sizing UI: editable room rows, results table, summary stats
  - Add/remove rooms, 4-room sample loader, tier-check flags
  - _Requirements: 1.3, 1.5_
- [x] 6. Meter UI: readings input, comparison bars, SVG chart with dip markers
  - Sample month loader; agreement message when no dips
  - _Requirements: 2.3, 2.4, 2.5_
- [x] 7. Comparison cards and verdict form
  - Area prefilled from sizing totals; reasons rendered with the pick
  - _Requirements: 3.1, 3.4_
- [x] 8. Responsive pass and static-delivery check
  - Phone-width layout; no external assets; opens from `file://` and Pages
  - _Requirements: 4.1, 4.2, 4.3_
- [x] 8b. Demo-copy alignment: coefficient slider (default 220), split picks over
  3,600 W, Prometheus reset-correction meter math with the glitchy sample week,
  profile chips; sample values pinned by tests to the video-script numbers
  - _Requirements: 1.2, 1.3, 2.1, 2.5, 3.2, 3.3_
- [x] 9. Publish: public GitHub repo + MIT license + GitHub Pages
  - Verify `/.kiro` is tracked (not gitignored) and the Pages URL opens clean
  - Done 2026-12-02: https://github.com/zhuguoqing123/wattstitch · https://zhuguoqing123.github.io/wattstitch/
- [ ] 10. Submission assets: <3 min demo video, Devpost description, blog post
