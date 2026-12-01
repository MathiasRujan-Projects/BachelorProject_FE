# Remaining known issues and limitations

## Product / academic limitations (documented, unchanged)

- Radio playback requires backend clip render; missing clips are silent in the browser.
- Push-to-talk is not implemented in-browser (backend talkback process).
- Shadow / operational pit strategy is not presented as a live pit call on race control.
- Analytics reflects stored telemetry only; not a real-time strategy engine.

## Technical limitations

| Issue | Severity | Detail |
| --- | --- | --- |
| No E2E UI tests | Medium | Coverage is unit-level (radio + raceEvents). Layout regressions rely on manual QA. |
| Large analytics JS bundle | Low | ~660 kB minified; Vite warns >500 kB. Acceptable for local/academic hosting. |
| `analytics/` not in git | Low | Built artefact; examiners must run `npm run build` or `start-dev.ps1`. |
| Windows-first dev script | Low | `start-dev.ps1` is PowerShell; Linux users use `python -m http.server 5173` manually. |
| Parser-debug hard-coded API host | Low | `http://localhost:8000` only; same as other static pages. |
| Three.js from CDN | Low | Requires network or cached CDN on first load of race control. |

## Open defects

No new defects introduced on the cleanup branch. No baseline test failures to fix.

## Backend coupling

All REST paths are centralized in `analytics-dashboard/src/api/client.ts` and duplicated fetch patterns in `simulated_final/*.js`. Contract changes require coordinated backend releases (out of scope for this PR).