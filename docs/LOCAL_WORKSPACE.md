# Local workspace notes (not runtime)

## Generated and ignored folders

Git ignores build output and dependencies per root [`.gitignore`](../.gitignore):

| Path | Role |
| --- | --- |
| `analytics-dashboard/node_modules/` | npm install target |
| `analytics-dashboard/dist/` | Unused Vite dist (production build writes `../analytics/`) |
| `analytics/` | Production dashboard build (`npm run build` in `analytics-dashboard/`) |

Examiners must run `npm ci` and `npm run build` once, or use `start-dev.ps1` on Windows, before `/analytics/` serves the React app.

## Editor clutter

Committed [`.vscode/settings.json`](../.vscode/settings.json) hides `node_modules`, `analytics/`, and `dist` in the explorer **locally only**. It does not change imports, tests, or CI.

## Cross-repo layout

The [backend](https://github.com/Tiaszz-03/BachelorProject_BE/tree/cleanup/build-2.3-audit) and this frontend are separate clones. Start the API on port **8000** first, then the frontend static server on **5173** (`start-dev.ps1`).

Optional: clone [ElevenLabs-Radio](https://github.com/Tiaszz-03/ElevenLabs-Radio) beside the backend when testing full clip assembly (not required to build this repo).

## Safe cleanup

Do **not** delete `TrackImages/`, `3dModel/`, `docs/audit/`, or test fixtures to “tidy” the tree. Remove only untracked copies under ignored paths (e.g. stale `analytics/` after a branch switch) if you are sure they are regenerable.