# Inventory of removed or archived files

## Removed source files

**None.** No first-party source files were deleted on the cleanup branch. Feature-freeze rules required preserving runtime behaviour and academic artefacts.

## Files added (documentation and tooling only)

| Path | Purpose |
| --- | --- |
| `docs/audit/*` | Audit deliverables (this freeze) |
| `package.json` (repo root) | Aggregates `npm test`, `typecheck`, and `build:analytics` |
| `.github/workflows/ci.yml` | Automated validation on pull requests |

These additions do not alter runtime UI or API client contracts.

## Unreferenced static assets (retained, not archived)

Evidence: repository-wide reference search at baseline; no imports, URLs, or CSS references found.

| Asset group | Files | Notes |
| --- | --- | --- |
| `TrackImages/*.png` | 24 circuit images | Not wired in live or analytics UI; likely prepared for future track picker / report figures. **Kept** for academic submission. |
| `assets/f1-better-telemetry/**` | 7 SVGs | Legacy telemetry icon set; superseded by in-app SVG/CSS in race control. **Kept** pending owner decision to move to `docs/archive/`. |
| `3dModel/fia_f1_2026_car.glb` | 1 GLB | Runtime uses `fia_f1_2026_car_opt.glb` only. Full-resolution mesh retained as modelling reference. |

## Dependencies removed

**None.** All declared `analytics-dashboard` dependencies remain at baseline versions.

## Dependencies added

**None** (only npm `scripts`; no new packages).