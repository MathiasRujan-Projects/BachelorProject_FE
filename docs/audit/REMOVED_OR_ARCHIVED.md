# Inventory of removed or archived files

## Removed source files

**None.** No paths deleted from git. Cleanup removed **unreferenced symbols** inside existing files (see `SIMPLIFICATIONS.md`).

## Files added (documentation and tooling)

| Path | Purpose |
| --- | --- |
| `docs/audit/*` | Audit deliverables |
| `package.json` (repo root) | `npm test`, `typecheck`, `build:analytics`, `engines.node` |
| `.github/workflows/ci.yml` | CI on Node 22 |

## Removed / narrowed code (not separate files)

| Kind | Count | Detail |
| --- | ---: | --- |
| Dead methods | 1 | `PitStrategyCard.setEnabled` |
| Dead API client functions | 3 | Legacy prerace fetch/post helpers |
| Dead type definitions | 4 interfaces | Prerace* types tied to removed helpers |
| Dead exports | 4 | `DAMAGE_TINT_GRADIENT`; narrowed exports on 3 module-private symbols |

## Unreferenced static assets (retained, not archived)

| Asset group | Files | Notes |
| --- | --- | --- |
| `TrackImages/*.png` | 24 | Not wired in UI; kept for academic submission |
| `assets/f1-better-telemetry/**` | 7 | Legacy SVG set |
| `3dModel/fia_f1_2026_car.glb` | 1 | Runtime uses `_opt` variant |

## Dependencies removed

**None.**

## Dependencies added

**None** (scripts and `engines` metadata only).