# Requirements — WattStitch

## Introduction

WattStitch is a single-page web application for HVAC salespeople and their customers.
It stitches together three tools that come up in real sales conversations:

1. **Room sizing** — estimate cooling load per room and pick indoor unit tiers.
2. **Meter truth** — show why naive cumulative-counter math overstates electricity use.
3. **System choice** — compare VRF + hydronic floor （天氟地水） with air-to-water （天水地水）
   and recommend one for a given home.

The app must work with zero setup: sample data is built in, there is no login, and no
build step. It deploys as static files (GitHub Pages).

## Requirement 1 — Room sizing

**User story:** As an HVAC salesperson standing in a customer's home, I want to enter
each room's dimensions and immediately see the cooling load and the indoor unit tier,
so the sizing conversation is grounded in numbers instead of guesses.

### Acceptance criteria

1. WHEN the user enters a room length and width in meters, THE SYSTEM SHALL compute
   the room area and a cooling-load range at 180–220 W/m².
2. WHEN a room's load range is computed, THE SYSTEM SHALL select the smallest standard
   indoor unit tier (1800–3600 W) covering the load at the selected coefficient
   (180–220 W/m², default 220 — size for the hottest day).
3. IF a room's load at the selected coefficient exceeds 3,600 W (the largest single
   unit), THEN THE SYSTEM SHALL split the room into the fewest matched units that
   cover it and mark the pick as a split (e.g. "2 × 25"). A load of exactly
   3,600 W remains a single 36.
4. WHEN rooms are added, removed, or edited, THE SYSTEM SHALL recompute totals:
   total area, total design load, and a suggested outdoor unit size using a 0.85
   simultaneity factor on connected indoor capacity.
5. THE SYSTEM SHALL ship with a 4-room sample home preloaded so the sizing view is
   meaningful before any input.

## Requirement 2 — Meter truth

**User story:** As a homeowner reviewing my electricity data, I want to see whether my
"consumption" number is real, so I do not chase savings against a measurement artifact.

### Acceptance criteria

1. WHEN the user provides cumulative kWh readings, THE SYSTEM SHALL compute energy as
   last − first (delta) and with Prometheus increase() semantics (each decrease
   treated as a counter reset to zero).
2. WHEN the series contains dips (a reading lower than its predecessor), THE SYSTEM
   SHALL report the dip count and the overcount (kWh and ratio) of increase()
   relative to delta.
3. THE SYSTEM SHALL visualize the cumulative series and mark each dip.
4. IF the series has no dips, THEN THE SYSTEM SHALL state that both methods agree.
5. THE SYSTEM SHALL ship with a desensitized sample week containing two sensor
   glitches (a reboot reporting 0.0 and a stale value) so the effect is visible
   without user data: delta 132.4 kWh vs increase() 25,242.8 kWh.

## Requirement 3 — System choice

**User story:** As a customer choosing between VRF + hydronic floor and air-to-water,
I want the trade-offs in plain language and a recommendation for my home, so I can
decide without a sales pitch.

### Acceptance criteria

1. THE SYSTEM SHALL present both systems side by side across: how it works, summer
   energy, winter noise, and best fit.
2. WHEN the user provides conditioned area, floor count, bedroom noise sensitivity,
   or a home profile (heating-first / light sleepers / cooling-first), THE SYSTEM
   SHALL recommend one system with explicit reasons.
3. IF bedrooms are noise-sensitive (light sleepers) OR the profile is heating-first
   OR area is at least 180 m² OR floors are at least 3, THEN THE SYSTEM SHALL
   recommend air-to-water; OTHERWISE (including cooling-first) it SHALL recommend
   VRF + hydronic floor.
4. THE SYSTEM SHALL prefill the area input from the sizing totals.

## Requirement 4 — Delivery constraints

**User story:** As a hackathon judge, I want to open one URL and see the product work,
so evaluation needs no accounts, installs, or instructions beyond the page itself.

### Acceptance criteria

1. THE SYSTEM SHALL run entirely client-side from static files with no build step.
2. THE SYSTEM SHALL require no login and no network calls beyond its own files.
3. THE SYSTEM SHALL render usefully on a phone-width viewport.
4. Core math SHALL live in a DOM-free module covered by property-based tests that run
   with plain Node.
