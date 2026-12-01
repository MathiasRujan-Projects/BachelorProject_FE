# Comment and documentation improvements

## README (`README.md`)

Updated on the cleanup branch (not left unchanged):

| Section | Change |
| --- | --- |
| **Layout** | Added `parser-debug/` and `docs/audit/` to the tree diagram |
| **Tests** | New section documenting `npm test`, `npm run typecheck`, `npm run build:analytics`, Node 22+, and CI |

## New audit documentation (`docs/audit/`)

Full deliverables 1–12 for the frontend repository (see `AUDIT_REPORT.md` index).

## In-source comment edits

| Location | Before | After | Risk |
| --- | --- | --- | --- |
| `simulated_final/car3d.js` | Reference to missing `tools/glb-inspector.html`; JSDoc cited `fia_f1_2026_car.glb` | JSDoc and comments match runtime `fia_f1_2026_car_opt.glb`; mesh names still documented against full mesh | None |
| `parser-debug/index.html` | Two identical “Race Control / Simulated Final” links | Single race-control link | None (debug page only) |

## Intentionally retained verbose comments

- `race-radio.js`: Extensive inline documentation around speaker claims, talkback ordering, and fail-closed paths — supports regression test maintenance; not shortened.
- `simulated_final/pit-strategy.js`: Documents demo vs live strategy data sources; left unchanged.
- `simulated_final/car3d.js` / `simulated.js`: Domain comments (telemetry, pit animation, track map) retained.

## Console diagnostics retained

| Location | Message | Reason |
| --- | --- | --- |
| `race-radio.js` | `console.log` for urgent unknown radio kinds | Field diagnosis when backend sends new kinds |
| `simulated.js` | `console.warn` for 3D load failures | Surfaces GLB/CDN issues during demo |