# Summary of simplified implementations

No functional refactors or logic simplifications were applied on the cleanup branch.

Rationale:

- Live telemetry (`simulated_final/simulated.js`, `car3d.js`, `race-radio.js`) and analytics strategy pages touch backend contracts and regression-sensitive radio behaviour.
- The brief requires **zero observable behaviour change** during feature freeze.
- Existing characterisation tests (43 cases) already lock radio and chart coalescing behaviour.

## Documentation-only clarifications

| File | Change |
| --- | --- |
| `simulated_final/car3d.js` | Comment updated to note runtime loads `fia_f1_2026_car_opt.glb` while mesh group names reference the full `fia_f1_2026_car.glb`. |
| `parser-debug/index.html` | Duplicate nav link to race control removed (markup only). |

## Proposals not implemented (see Future Work register)

- Consolidate duplicate car GLB assets after owner confirms the non-optimised file is not required for tooling.
- Optional code-splitting for the analytics bundle (Vite advisory only; would change load timing).
- Archive `assets/f1-better-telemetry/` and unused `TrackImages/` if the report does not cite them.