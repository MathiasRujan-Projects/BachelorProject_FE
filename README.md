# F1 26 Personal AI Race Engineer (frontend)

Browser surfaces for the academic race-engineer system: **live race control** (timing, 3D car, radio playback) and a **post-session analytics dashboard** (telemetry charts, sessions, ML readiness, driver profile, pre-race strategy planner UI).

Charts and profile numbers describe **stored telemetry**. They are **not** a pit instruction. Phase 5 box authority lives in the [backend](https://github.com/MathiasRujan-Projects/BachelorProject_BE).

**Related:** [Backend](https://github.com/MathiasRujan-Projects/BachelorProject_BE) ([`v1.0.0-thesis`](https://github.com/MathiasRujan-Projects/BachelorProject_BE/releases/tag/v1.0.0-thesis)) · [ElevenLabs-Radio clips](https://github.com/MathiasRujan-Projects/ElevenLabs-Radio)

## What this repository does

| Surface | URL (default host) | Responsibility |
| --- | --- | --- |
| **Live race control** | `http://localhost:5173/simulated_final/` | WebSocket telemetry, 3D car + track, pit-strategy card, team radio UI |
| **Analytics dashboard** | `http://localhost:5173/analytics/` | React app: charts, sessions, ML readiness, profile, strategy planner |
| **Parser debug** (dev) | `http://localhost:5173/parser-debug/` | UDP field inspector when backend exposes `/api/parser-debug` |
| **Root redirect** | `http://localhost:5173/` | `index.html` → race control |

| Concern | Where |
| --- | --- |
| Radio WAV playback, speaker claims | [`race-radio.js`](race-radio.js) (loaded by race control) |
| 3D car, wear/damage visualisation | [`simulated_final/car3d.js`](simulated_final/car3d.js), GLB under [`3dModel/`](3dModel/) |
| Track map + timing UI | [`simulated_final/simulated.js`](simulated_final/simulated.js) |
| Demo pit plan card | [`simulated_final/pit-strategy.js`](simulated_final/pit-strategy.js) |
| Analytics API client | [`analytics-dashboard/src/api/client.ts`](analytics-dashboard/src/api/client.ts) |
| Regression tests | [`race-radio.test.js`](race-radio.test.js), [`analytics-dashboard/raceEvents.coalesce.test.mjs`](analytics-dashboard/raceEvents.coalesce.test.mjs) |

## Architecture (`v1.0.0-thesis`)

```mermaid
flowchart LR
  Game[F1 26] -->|UDP| Be[Backend :8000]
  Be -->|WebSocket| Live[Race control]
  Be -->|REST| Dash[Analytics]
  Live -->|POST /api/radio/render| Be
  Live --> Radio[race-radio.js WAV playback]
```

- The browser **does not** call ElevenLabs or OpenAI. Speech is rendered on the backend.
- **Push-to-talk** is a separate backend desktop process; the dashboard only stores PTT preferences.
- Production analytics uses absolute API base `http://127.0.0.1:8000` when not on the Vite dev proxy; see `VITE_API_URL` in [`analytics-dashboard/src/api/client.ts`](analytics-dashboard/src/api/client.ts).

## Repository map

Tracked layout at `v1.0.0-thesis` (feature freeze: 1 Dec 2026). Full listing: [`docs/audit/REPOSITORY_TREES.md`](docs/audit/REPOSITORY_TREES.md).

```text
index.html                 redirect to race control
simulated_final/           live race control (HTML, CSS, ES modules)
race-radio.js              shared radio playback (race control)
3dModel/                   GLB car + Monza track mesh for WebGL
analytics-dashboard/       React 18 + TypeScript + Vite source
analytics/                 production build output (gitignored; npm run build)
parser-debug/              optional parser field viewer (static)
assets/                    team logos, steering wheel, legacy SVG set
TrackImages/               circuit PNGs (not wired in UI; academic assets)
Tyres_type/                compound icons (analytics + live UI)
start-dev.ps1              Python http.server on :5173; builds analytics if missing
package.json               npm test / typecheck / build:analytics aggregators
docs/audit/                build 2.3 audit bundle
docs/LOCAL_WORKSPACE.md    caches, editor excludes, cross-repo notes
.github/workflows/ci.yml   Node 22: typecheck, 43 tests, vite build
```

### Analytics dashboard views

Hash routes in [`analytics-dashboard/src/App.tsx`](analytics-dashboard/src/App.tsx):

| Hash | Page |
| --- | --- |
| `#/` (default) | Session charts, lap compare, track map |
| `#/ml` | ML readiness (session + corpus) |
| `#/sessions` | Session list / delete |
| `#/profile` | Driver profile, PTT settings, personalised model |
| `#/strategy` | Pre-race strategy planner (planner API) |

## Prerequisites

| Requirement | Version / note |
| --- | --- |
| **Node.js** | **22+** (root `package.json` `engines`; CI uses 22) |
| **Python** | 3.x for `python -m http.server` (`start-dev.ps1`) |
| **Backend** | [BachelorProject_BE](https://github.com/MathiasRujan-Projects/BachelorProject_BE) on **port 8000** |
| **Network (race control)** | jsDelivr CDN for Three.js **0.165.0**; Google Fonts (Titillium Web, JetBrains Mono) |

### External CDN and fonts (race control)

From [`simulated_final/index.html`](simulated_final/index.html):

- `https://cdn.jsdelivr.net/npm/three@0.165.0/build/three.module.js`
- `https://cdn.jsdelivr.net/npm/three@0.165.0/examples/jsm/` (GLTFLoader, BufferGeometryUtils)
- `https://fonts.googleapis.com/css2?family=Titillium+Web...&family=JetBrains+Mono...`

Analytics dev server (`npm run dev`, port **5174**) proxies API paths to `http://127.0.0.1:8000` per [`analytics-dashboard/vite.config.ts`](analytics-dashboard/vite.config.ts).

## Installation

```bash
cd analytics-dashboard
npm ci
npm run build
```

Build writes to `../analytics/` (gitignored). On Windows, from repo root:

```powershell
.\start-dev.ps1
```

builds analytics automatically when `analytics/index.html` is missing.

## Launch

| Mode | Command | URLs |
| --- | --- | --- |
| **Exhibitor default** | Backend first, then `.\start-dev.ps1` | Race control `:5173/simulated_final/`, analytics `:5173/analytics/` |
| **Analytics hot reload** | `cd analytics-dashboard && npm run dev` | Vite `:5174` with API proxy to `:8000` |

Race control API constants: `http://localhost:8000`, WebSocket `ws://localhost:8000/ws` in [`simulated_final/simulated.js`](simulated_final/simulated.js).

## Testing and build

From **repository root** (Node 22+):

```bash
npm test                 # 40 radio + 3 raceEvents tests
npm run typecheck        # analytics-dashboard tsc --noEmit
npm run build:analytics  # npm ci + vite build → analytics/
```

CI (see [`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs the same on pull requests (`validate` passed on `v1.0.0-thesis`, commit `d71bd85`). Prior live sessions were recorded before the 1 Dec 2026 feature freeze; the post-cleanup integrated live smoke test with the backend is **deferred** (not run or claimed passed).

## Radio communication (browser role)

[`race-radio.js`](race-radio.js) polls the backend feed, claims speakers, renders clips via `POST /api/radio/render`, and plays talkback with ordering rules covered by **40** unit tests. Unknown kinds with priority ≥ 30 may play; automatic lines never use the OS speech synthesis voice (tests enforce this).

## Backend integration summary

| Client | Typical endpoints |
| --- | --- |
| Race control | **`WebSocket` `ws://localhost:8000/ws`** for live frames ([`simulated.js`](simulated_final/simulated.js)); REST `/api/radio/*`, `/api/race-engineer/test-race`, pit brief when live |
| Analytics | `/api/*`, `/sessions`, `/session`, `/ml-readiness` via `client.ts`; **`GET /telemetry`** only on the **Vite dev proxy** ([`vite.config.ts`](analytics-dashboard/vite.config.ts), port 5174) |
| Parser debug | `GET /api/parser-debug` |

Do not change these contracts in the frontend during feature freeze without a coordinated backend release.

## Further documentation

| Document | Content |
| --- | --- |
| [`docs/audit/AUDIT_REPORT.md`](docs/audit/AUDIT_REPORT.md) | Build 2.3 cleanup audit index |
| [`docs/audit/FUTURE_WORK.md`](docs/audit/FUTURE_WORK.md) | Ideas **not** in freeze |
| [`docs/audit/KNOWN_ISSUES.md`](docs/audit/KNOWN_ISSUES.md) | Limitations and tooling notes |
| [`docs/audit/SUBMISSION_READINESS.md`](docs/audit/SUBMISSION_READINESS.md) | Merge-readiness verdict |
| [`docs/LOCAL_WORKSPACE.md`](docs/LOCAL_WORKSPACE.md) | `analytics/`, `node_modules`, editor excludes |

## Implemented vs limitations vs Future Work

**Implemented (submission scope):** Live race control with demo/live/test sources, WebGL car and track, browser radio playback, full analytics dashboard views listed above, 43 automated frontend tests.

**Known limitations:** Radio silence when clips missing; no in-browser PTT; shadow/operational pit calls not presented as live box authority; analytics bundle ~660 kB; Three.js and fonts require network on first load — details in [`docs/audit/KNOWN_ISSUES.md`](docs/audit/KNOWN_ISSUES.md).

**Future Work:** [`docs/audit/FUTURE_WORK.md`](docs/audit/FUTURE_WORK.md) — not implemented during feature freeze.

## Bachelor project context

Frontend for the VIA University College bachelor project submission (18 Dec 2026). Feature freeze took effect on **1 Dec 2026**; the frozen academic release is [**`v1.0.0-thesis`**](https://github.com/MathiasRujan-Projects/BachelorProject_FE/releases/tag/v1.0.0-thesis) (`d71bd85`, incorporating [PR #18](https://github.com/MathiasRujan-Projects/BachelorProject_FE/pull/18)). Strategy and Phase 5 pit authority remain in the [backend](https://github.com/MathiasRujan-Projects/BachelorProject_BE).