---
inclusion: always
---

# Tech steering — WattStitch

- **Stack:** vanilla HTML/CSS/JS, ES modules, zero dependencies, no build step.
  Deploys to GitHub Pages as static files.
- **Separation:** all math lives in `app-core.js` as pure functions with no DOM
  access. `index.html` only renders and wires events. New calculations go in the
  core first, with a property test, then get UI.
- **Tests:** `node tests/run.mjs` — zero-dependency property tests with a seeded
  RNG. A change to core math is not done until properties pass and, where behavior
  changed, a property covers it.
- **Charts:** hand-built inline SVG. Do not add chart libraries or external assets;
  the page must work offline and from `file://`.
- **Style:** CSS variables in `:root`, system font stack, responsive down to
  phone widths. Keep the teal/amber energy palette.
