# Bachelor Project Frontend — Comprehensive Audit Report

**Repository:** [Tiaszz-03/BachelorProject_FE](https://github.com/Tiaszz-03/BachelorProject_FE)  
**Frozen baseline:** tag `build-2.3` · `d4356d7bdd1cb060106e9b1081354e67c9ed838f` · branch `feature/race-engineer-ui-baseline`  
**Cleanup branch:** `cleanup/build-2.3-audit`  
**Audit date:** 2026-12-01  
**API contracts:** unchanged (no edits to request paths, payloads, or WebSocket usage)

---

## Deliverable index (brief §16)

| # | Deliverable | Document |
| --- | --- | --- |
| 1 | Comprehensive codebase audit | This file (§§2–5) |
| 2 | Cleaned repository on dedicated branch | `cleanup/build-2.3-audit` |
| 3 | Original and revised directory trees | `REPOSITORY_TREES.md`, `DIRECTORY_TREE_BASELINE.txt`, `DIRECTORY_TREE_FINAL.txt` |
| 4 | Removed or archived files | `REMOVED_OR_ARCHIVED.md` |
| 5 | Simplified implementations | `SIMPLIFICATIONS.md` |
| 6 | Comment and documentation improvements | `COMMENT_DOC_CHANGES.md` |
| 7 | Dependency and security audit | `DEPENDENCY_SECURITY.md` |
| 8 | Baseline vs final validation | `VALIDATION_RESULTS.md` |
| 9 | Independent review | `INDEPENDENT_REVIEW.md` |
| 10 | Future Work register | `FUTURE_WORK.md` |
| 11 | Known issues and limitations | `KNOWN_ISSUES.md` |
| 12 | Academic readiness | `SUBMISSION_READINESS.md` (see also `ACADEMIC_READINESS.md`) |
| 13 | Pull request | Owner inspects; not merged by agent |

---

## 1. Executive summary

The frontend repository delivers two examiner-facing surfaces: **race control** (static HTML/JS + Three.js) and the **analytics dashboard** (React 18 + Vite). The codebase is already coherently split; the dominant risks are radio playback ordering and backend API coupling—not structural chaos.

This cleanup pass **did not change runtime behaviour**. It adds reproducible CI, root-level test aggregation, audit documentation, and minor non-functional comment/markup fixes. Verified dead asset groups are **documented**, not deleted, to preserve academic evidence.

**Tests:** 43/43 pass before and after (40 radio + 3 race-event coalescing).  
**Typecheck and production build:** pass before and after.

---

## 2. Architecture (baseline)

```mermaid
flowchart TB
  subgraph browser [Browser]
    RC[simulated_final/ race control]
    AN[analytics/ dashboard build]
    PD[parser-debug/ optional]
    RR[race-radio.js]
  end
  BE[Backend :8000]
  RC -->|WebSocket live| BE
  RC --> RR
  RR -->|POST /api/radio/render| BE
  AN -->|REST /api/* etc.| BE
  PD -->|GET /api/parser-debug| BE
```

| Area | Entry | Key modules | LOC (`.ts/.tsx/.js/.mjs`) |
| --- | --- | --- | ---: |
| Analytics source | `analytics-dashboard/src/main.tsx` | `App.tsx`, `api/client.ts`, hooks, charts | ~6,095 |
| Race control | `simulated_final/index.html` | `simulated.js`, `car3d.js`, `pit-strategy.js` | ~3,779 |
| Shared radio | `race-radio.js` | Speaker claim, talkback ordering | included in total |
| Root tests | `race-radio.test.js` | Characterisation | ~1,707 (test file) |
| **First-party source total** | | | **~11,581** |

**Tracked files (git):** 113 at baseline; 131 after audit, CI, presentation pass (see [`REPOSITORY_TREES.md`](REPOSITORY_TREES.md)).

**Total lines** in tracked `.ts/.tsx/.js/.mjs/.css/.html/.ps1`: ~15,301 (includes CSS/HTML; measured `git ls-files` + `wc -l` on cleanup branch).

---

## 3. Inspection findings by category

### 3.1 AI / over-engineering patterns

| Pattern | Location | Assessment | Action |
| --- | --- | --- | --- |
| Long radio state machine | `race-radio.js` | Justified by regression tests and talkback ordering | **No change** |
| Large dashboard component | `AnalyticsDashboard.tsx` | Session charts + overlays; readable sections | **No change** |
| Pre-race strategy UI | `PreRaceStrategyPage.tsx` | Complex but mirrors backend planner API | **No change** |
| Thin wrappers in `client.ts` | Analytics API | Consistent fetch/error handling for REST | **No change** |

### 3.2 Dead code and legacy

| Item | Evidence | Action |
| --- | --- | --- |
| `TrackImages/*` | Zero code references | Retain; list in `REMOVED_OR_ARCHIVED.md` |
| `assets/f1-better-telemetry/*` | Zero references | Retain; Future Work FW-FE-02 |
| `fia_f1_2026_car.glb` | `simulated.js` loads `_opt` only | Retain; Future Work FW-FE-03 |
| `parser-debug/` | Only self-linked; backend API | Retain; document |
| Team logos not in `TEAM` map | Extra files under `assets/logos/` | Retain (grid completeness) |

**Second-pass removals (grep-verified, zero importers):** deprecated `PitStrategyCard.setEnabled`; unused export `DAMAGE_TINT_GRADIENT` in `car3d.js`; legacy prerace client helpers (`fetchPrerace`, `calculatePrerace`, `submitGameStrategy`) and associated TypeScript interfaces superseded by the planner API used in `PreRaceStrategyPage`. Backend routes are unchanged; only dead frontend wrappers were removed.

Remaining `client.ts` exports are referenced from components or hooks.

### 3.3 Critical component protection

| Component | Files | Review outcome |
| --- | --- | --- |
| Live telemetry render | `simulated.js` | Unchanged |
| 3D car + track | `car3d.js` | JSDoc fix; removed unused export only |
| Radio | `race-radio.js` + tests | Unchanged |
| Pit strategy card | `pit-strategy.js` | Removed dead `setEnabled` only |
| Analytics API | `client.ts` | Removed unused prerace wrappers; planner calls unchanged |
| Chart race events | `raceEvents.ts` | Unchanged; tests pass |

### 3.4 Repository organisation

Structure matches README (`simulated_final/`, `analytics-dashboard/`, assets, models). No file moves (import path churn risk). Root clutter is minimal: `index.html` redirect, `start-dev.ps1`, tests at root for race radio.

### 3.5 Test suite

| Suite | Count | Role |
| --- | ---: | --- |
| `race-radio.test.js` | 40 | Radio claims, talkback, preemption, no OS voice |
| `raceEvents.coalesce.test.mjs` | 3 | Formation lap period merging |

No duplicate or obsolete tests removed.

### 3.6 Dependencies and security

See `DEPENDENCY_SECURITY.md`. Summary: lean runtime deps; transitive npm audit findings in dev tooling only; no upgrades applied.

---

## 4. Quantitative comparison

| Metric | Baseline (`build-2.3`) | Final (`cleanup/build-2.3-audit`) |
| --- | ---: | ---: |
| Git-tracked files | 113 | 131 |
| First-party source LOC (`.ts/.tsx/.js/.mjs`) | 11,581 | 11,492 |
| Removed source files | — | 0 (symbols removed inside files) |
| Removed npm dependencies | — | 0 |
| Automated tests pass | 43/43 | 43/43 |
| GitHub Actions CI | none | 1 workflow |

---

## 5. Controlled changes implemented

| Category | Changes |
| --- | --- |
| CI / DX | `.github/workflows/ci.yml`, root `package.json` (+ `engines.node`), `analytics-dashboard` `test` + `typecheck` scripts |
| Documentation | `docs/audit/*` (deliverables 1–12); self-review + external review section |
| Dead code | `client.ts` prerace wrappers; `pit-strategy.setEnabled`; `DAMAGE_TINT_GRADIENT` export; narrowed `export` on module-private helpers |
| Comments / markup | `car3d.js` JSDoc; `parser-debug` nav dedup |

**Explicitly not implemented** (proposals only): dependency upgrades, bundle splitting, deleting unused PNG/SVG/GLB, renaming `Madring.png`, ESLint introduction, E2E Playwright.

---

## 6. How to reproduce validation

```bash
# From repository root (Node 22+)
npm test
npm run typecheck
npm run build:analytics
```

PowerShell quick start unchanged: `.\start-dev.ps1` → `http://localhost:5173`.

---

## 7. Sign-off

The cleanup branch is suitable for owner review and merge **after** CI green and manual spot-check of live race control with the backend. The agent did **not** merge per coordinator rules.