# Comment and documentation improvements

## README (`README.md`)

Unchanged on the cleanup branch (already accurate for installation, layout, and limitations). Testing and parser-debug pointers are documented in `docs/audit/AUDIT_REPORT.md` and the new root `package.json` scripts table below.

## New audit documentation (`docs/audit/`)

Full deliverables 1–12 for the frontend repository (see `AUDIT_REPORT.md` index).

## In-source comment edits

| Location | Before | After | Risk |
| --- | --- | --- | --- |
| `simulated_final/car3d.js` | Reference to missing `tools/glb-inspector.html` | States which GLB is loaded at runtime vs used for mesh naming | None |
| `parser-debug/index.html` | Two identical “Race Control / Simulated Final” links | Single race-control link | None (debug page only) |

## Intentionally retained verbose comments

- `race-radio.js`: Extensive inline documentation around speaker claims, talkback ordering, and fail-closed paths — supports regression test maintenance; not shortened.
- `simulated_final/pit-strategy.js`: Documents demo vs live strategy data sources; left unchanged.

## README additions recommended for owner (optional merge)

Not applied to avoid overlapping doc churn; content lives here:

- **Tests:** from repo root, `npm test` (Node 22+).
- **Parser debug:** `http://localhost:5173/parser-debug/` when the backend exposes `/api/parser-debug`.