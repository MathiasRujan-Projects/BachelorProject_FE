# Academic submission readiness assessment (frontend)

> Superseded for merge verdict by [`SUBMISSION_READINESS.md`](SUBMISSION_READINESS.md) (aligned with backend PR #111). This file retains the original assessment narrative.

**Verdict: Ready for examiner review** with the documented build step for analytics.

## Strengths

- Clear separation: live race control (`simulated_final/`) vs React analytics (`analytics-dashboard/` → `analytics/`).
- README explains purpose, architecture, install, and limitations without overstating ML/strategy authority.
- Substantial regression suite for race radio (`race-radio.test.js`, 40 tests) demonstrating safety-critical playback rules.
- TypeScript analytics code typechecks cleanly; hooks and API client are grouped by domain.
- Related backend and radio repos linked for cross-repository examination.

## Gaps examiners should know

1. Run `cd analytics-dashboard && npm ci && npm run build` before opening `/analytics/` (or use `start-dev.ps1` on Windows).
2. Live demo needs backend on port 8000 and optionally game UDP via backend.
3. Unused `TrackImages/` and `f1-better-telemetry` assets are included but not shown in UI — cite only if appendices reference them.

## Evidence preserved

- Test files at repo root and under `analytics-dashboard/`.
- Git tag `build-2.3` marks feature freeze.
- This audit folder documents baseline metrics and deliberate non-changes.

## Recommended submission artefacts

| Artefact | Location |
| --- | --- |
| Feature-freeze commit | Tag `build-2.3` |
| Cleanup PR | `cleanup/build-2.3-audit` → `feature/race-engineer-ui-baseline` |
| Audit report | `docs/audit/AUDIT_REPORT.md` |
| Test command | `npm test` (Node 22+) |

## Sign-off criteria (frontend)

| Criterion | Met |
| --- | --- |
| Navigable structure | Yes |
| No observable behaviour change | Yes (dead, unreferenced code removed) |
| Tests match baseline | Yes (43/43) |
| Future work documented | Yes (`FUTURE_WORK.md`) |
| Secrets not in repo | Yes |