# Future Work register (frontend)

Items excluded from the feature freeze but useful for the Bachelor report **Future Work** section.

| ID | Component | Description | Motivation | Status | Why excluded |
| --- | --- | --- | --- | --- | --- |
| FW-FE-01 | `TrackImages/` | Wire circuit thumbnails in analytics session list or race control header | Visual polish for multi-track corpus | Assets present, no references | Would change UI layout |
| FW-FE-02 | `assets/f1-better-telemetry/` | Damage / component icons in live damage panel | Richer car health UI | Unused SVG set | Design not finalised |
| FW-FE-03 | `3dModel/fia_f1_2026_car.glb` | Remove or archive redundant GLB | Repo size | Runtime uses `_opt` only | Needs 3D toolchain confirmation |
| FW-FE-04 | Analytics bundle | Vite `manualChunks` / lazy routes for strategy page | Faster initial load | Single 659 kB chunk warning | Load-order change risk |
| FW-FE-05 | CDN → local | Vendor Three.js in repo | Offline demos, SRI | CDN import map | Network change for race control |
| FW-FE-06 | `TrackImages/Madring.png` | Rename to `Madrid.png` if backend normalises spelling | Filename typo | File on disk | Breaks any external link using current name |
| FW-FE-07 | E2E tests | Playwright against mock backend | Regression safety | Only unit tests today | New infra, not freeze scope |
| FW-FE-08 | npm audit | Upgrade devDependencies clearing 7 advisories | Supply chain hygiene | Documented in audit | Version churn before deadline |
| FW-FE-09 | Cross-browser | Formal Safari / Firefox QA on WebGL race control | Examiner laptops vary | Manual testing ad hoc | Time-boxed |
| FW-FE-10 | `parser-debug` | Document in root README nav | Discoverability | **Done** (README layout + Tests sections, PR #18) | — |
| FW-FE-11 | `api/client.ts` | Restore thin wrappers for `/api/race-engineer/prerace*` if a standalone prerace page is needed | Legacy backend routes still exist | Removed as dead code in deep pass | Would duplicate `PreRaceStrategyPage` planner flow |