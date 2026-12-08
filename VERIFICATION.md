# 0.3.52 — 2026-12-08

UI regression covers returning to the same tour stop after reviewing target details and altitude, including the route through chart positioning. Android touch and outdoor pointing still need physical testing.

# 0.3.50 — 2026-12-06

UI regression covers first/last boundaries, forward and reverse navigation, no autoplay, explicit station narration, stop on change and chart target identity. Physical audio and outdoor pointing remain unverified.

# 0.3.49 — 2026-12-05

UI regression checks daylight suppression, magnitude and altitude boundaries, compass-sector diversity, clockwise ordering, explicit playback and stopping on close. Device voice quality, pauses and interruptions need physical testing.

# 0.3.48 — 2026-12-04

UI regression covers explicit playback, target text, note exclusion and stop on navigation. Audio output and installed Chinese voice compatibility require a physical Android device.

# 0.3.47 verification — 2026-12-03

The planner regression checks all 144 sample intervals against the solar and lunar altitude predicates and covers polar day. Android notification delivery, the native share chooser and AR pointing accuracy still require physical-device verification.

# Starlight 0.3.46 verification — 2026-11-25

The release workflow runs 34 Node test scripts, camera preview geometry and reminder policy Java checks, then builds and verifies the signed Android APK.

Moon coverage checks phase geometry, cached source reads, emissive bodies, minified high-frequency averaging, and the first-quarter lit limb. Label coverage checks wide-field name limits and lunar place-name density. Runtime coverage checks the default 32 ms budget and an optional 16 ms interaction budget.

Package: org.starlight.free, version 0.3.46 / 58, minimum API 26, target API 35. CI verifies the fixed release certificate and bundled assets. Signing uses the existing STARLIGHT_SIGNING_BUNDLE secret.

Desktop raster checks do not replace a physical Android device. No phone or tablet was used for this revision, so frame time, power, and the installed moon image still need to be confirmed on device.
