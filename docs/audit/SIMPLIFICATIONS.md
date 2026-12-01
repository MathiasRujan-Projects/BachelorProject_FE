# Summary of simplified implementations

Low-risk dead code removal and export narrowing after a full read of the large first-party modules. **No** radio logic, thresholds, fetch URLs for active features, or test assertions were changed.

## Removed symbols (grep: zero references outside definition)

| Symbol | File | Justification |
| --- | --- | --- |
| `setEnabled` | `simulated_final/pit-strategy.js` | Deprecated alias; all callers use `setMode` |
| `fetchPrerace`, `calculatePrerace`, `submitGameStrategy` | `analytics-dashboard/src/api/client.ts` | Superseded by planner endpoints used in `PreRaceStrategyPage`; backend routes still exist |
| `PreraceStint`, `PreracePlan`, `PreraceDocument`, `PreraceSnapshot` | `client.ts` | Types only used by removed wrappers |
| `DAMAGE_TINT_GRADIENT` export | `simulated_final/car3d.js` | Never imported; internal `DAMAGE_TINT_STOPS` unchanged |

## Export scope narrowed (same runtime bundle)

| Symbol | File | Notes |
| --- | --- | --- |
| `deltaWording` | `ComparisonPanel.tsx` | File-local helper |
| `ROLE_COLOR` | `StrategySequence.tsx` | File-local constant |
| `DISPLAY_MAX` | `chartDecimate.ts` | File-local constant |

## Documentation-only clarifications

| File | Change |
| --- | --- |
| `simulated_final/car3d.js` | JSDoc load path uses `fia_f1_2026_car_opt.glb` |
| `parser-debug/index.html` | Duplicate nav link removed |

## Not simplified (behaviour / risk)

- `race-radio.js` state machine length — regression tests lock semantics
- `car3d.js` rendering and pit animation — WebGL complexity justified
- `PreRaceStrategyPage.tsx` — mirrors backend planner; splitting UI is HIGH risk
- `console.log` / `console.warn` in live paths — operational diagnostics

## Proposals not implemented (see `FUTURE_WORK.md`)

- Bundle splitting, static asset archive, GLB deduplication, dependency upgrades, E2E tests
- Re-introduce dedicated prerace document UI wired to `/api/race-engineer/prerace*` if product needs it outside planner page (FW-FE-11)