---
inclusion: fileMatch
fileMatchPattern: "**/app-core.js"
---

# Domain rules — sizing & meter math

These rules encode field practice. Treat them as requirements, not tunables.

## Cooling-load sizing

- Design band: **180–220 W/m²** of conditioned floor area. Sizing defaults to
  **220 W/m²** (size for the hottest day — an undersized unit is the one
  customers call about in August); a slider re-sizes anywhere in the band for
  shaded or north-facing rooms (180 suits shaded middle-floor rooms).
- Standard single indoor tiers (W): 1800, 2200, 2500, 2800, 3200, 3600 — codes
  18/22/25/28/32/36. Pick the smallest tier covering the load at the selected
  coefficient. **3,600 W is the largest single unit**: a load above it splits
  into the fewest matched units that cover it (e.g. 4,576 W → 2 × 25). A load
  of exactly 3,600 W stays a single 36.
- Outdoor suggestion: connected indoor capacity × **0.85 simultaneity**, rounded up
  to the next common outdoor size.
- 1 匹 (pi) ≈ **2500 W** nominal cooling. Show pi alongside watts; customers think
  in pi, engineers in watts.

## Meter math

- For a cumulative kWh meter that never truly resets, energy = **last − first**
  (delta). This is the only correct total when the sensor dips.
- Prometheus increase() treats every decrease as a counter reset to zero, so
  it overcounts by exactly the sum of the readings just before each dip: the
  whole pre-dip total is re-counted as new consumption. Present it as the
  cautionary method, never as an alternative truth.
- Dips are sensor artifacts (recalibration, comms glitches), not negative
  consumption. Sample data must keep dips visible and labeled.

## System recommendation

- Air-to-water （天水地水） when: light sleepers / noise-sensitive bedrooms, OR
  heating-first profile, OR area ≥ 180 m², OR ≥ 3 floors. Otherwise (incl.
  cooling-first) VRF + hydronic floor （天氟地水）.
- Every recommendation ships with its reasons in customer language.
