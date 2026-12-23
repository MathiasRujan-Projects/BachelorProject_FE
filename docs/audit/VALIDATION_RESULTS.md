# Baseline versus final validation results

**Frozen baseline:** tag `build-2.3` · commit `d4356d7bdd1cb060106e9b1081354e67c9ed838f`  
**Cleanup branch:** `cleanup/build-2.3-audit` (off baseline)  
**Second pass:** dead-code removal; tests/build unchanged (43/43)

## Automated tests (Node built-in test runner)

| Suite | Location | Baseline (build-2.3) | Final (cleanup branch) |
| --- | --- | --- | --- |
| Race radio regression | `race-radio.test.js` | 40 pass / 0 fail | 40 pass / 0 fail |
| Formation lap coalescing | `analytics-dashboard/raceEvents.coalesce.test.mjs` | 3 pass / 0 fail | 3 pass / 0 fail |
| **Total** | | **43 / 43** | **43 / 43** |

No skipped or cancelled tests. No test files or assertions were changed on the cleanup branch.

## TypeScript

| Check | Baseline | Final |
| --- | --- | --- |
| `tsc --noEmit` in `analytics-dashboard/` | pass (exit 0) | pass (exit 0) |

## Production build

| Check | Baseline | Final |
| --- | --- | --- |
| `npm ci` + `npm run build` (`analytics-dashboard/`) | pass | pass |
| Output directory | `analytics/` (gitignored artefact) | same |

Build emitted the standard Vite chunk-size advisory (>500 kB bundle); unchanged from baseline.

**Production bundle identity (external verification):** `analytics/assets/index-Cp3jXYbu.js` has identical SHA-256 on baseline tag `build-2.3`, cleanup head `1438853c`, and presentation head **`9d5d154`** (re-verified after presentation pass):

`f1899e4c7d38cbec71546d3216e0ced69a697bad34bb648d7238d0d410d787de`

Dead-code removals affect TypeScript surface only; subsequent doc-only commits did not change the shipped analytics bundle bytes.

## Live / integration validation

Not run in this audit environment (no backend on port 8000, no F1 26 UDP feed). Race control and analytics behaviour were validated indirectly via unchanged runtime sources and passing characterisation tests.

## Static analysis

No ESLint or Prettier configuration exists in the repository. No before/after static-analysis delta.

## CI

Baseline: no GitHub Actions workflow in the repository.  
Final: `.github/workflows/ci.yml` runs typecheck, both test suites, and analytics production build on Node 22.

## Academic presentation pass (docs-only)

Recorded without committing helper scripts.

| Check | Result |
| --- | --- |
| **Executable diff** vs `e87b6010` | No changes under `*.js`, `*.ts`, `*.tsx`, `*.mjs`, `*.css`, `*.html` except none expected |
| **Production bundle** | `analytics/assets/index-Cp3jXYbu.js` SHA-256 `f1899e4c7d38cbec71546d3216e0ced69a697bad34bb648d7238d0d410d787de` (unchanged; rebuild not required for doc pass) |
| **Tests** | `npm test` → 43/43 (run at push) |
| **README link check** | All relative `README.md` links resolve on disk (0 broken) |
| **Secrets scan** | No `sk-`, `API_KEY=`, or tracked `.env` files; localhost URL literals only |
| **npm audit exposure** | 7 advisories documented in `DEPENDENCY_SECURITY.md` (dev/build only) |

Files touched in presentation pass: `README.md`, `docs/LOCAL_WORKSPACE.md`, `.vscode/settings.json`, `docs/audit/*` (metrics, trees, readiness).