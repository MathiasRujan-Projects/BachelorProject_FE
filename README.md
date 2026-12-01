# F1 26 Race Engineer — Frontend

Browser views for the [F1 26 AI Race Engineer](https://github.com/Tiaszz-03/BachelorProject_BE). One page is the live race control view. The other is the post-session analytics dashboard.

This is an academic prototype. Charts and profile numbers describe stored telemetry. They are not a pit instruction.

[Backend](https://github.com/Tiaszz-03/BachelorProject_BE) · [Radio library](https://github.com/Tiaszz-03/ElevenLabs-Radio)

## Overview

The live view is a static page. It opens a WebSocket to the backend and plays radio WAVs that the backend renders from recorded clips. The analytics app is a React and Vite project. Its production build is served from `analytics/`.

| View | Address | What it shows |
| --- | --- | --- |
| Race control | `/simulated_final/` | Live car, timing, and radio |
| Analytics | `/analytics/` | Charts, sessions, ML readiness, driver profile |

## Features

- Race control reads the live backend snapshot and plays `lap_radio`, damage, and track clips through `POST /api/radio/render`.
- Charts for throttle and brake, lap comparison, the track map, and the chase map.
- Session list with circuit, sample count, and a delete action.
- Weather summary on a stored session.
- ML readiness checks for a session and for the stored corpus.
- Driver profile, engineer preferences, radio-button binding, and the personalised model panel: calibrate, select, and activate.

The dashboard does not export a file. Session data stays in the API responses. The Profile page stores Hold or Toggle to Talk, the wheel button, and the open and close sounds with the driver preferences. The voice-talkback process applies them. The dashboard does not capture the microphone itself.

## Architecture

```mermaid
flowchart LR
  Game[F1 26] -->|UDP| Api[Backend]
  Api --> Pg[(PostgreSQL)]
  Api -->|WebSocket| Live[Race control]
  Api -->|REST| Dash[Analytics dashboard]
  Live -->|clip plan| Radio[Radio render]
  Radio --> Wav[WAV playback]
```

The browser never calls ElevenLabs. Speech is rendered by the backend. Push-to-talk on the desktop is a separate process. It is not a control on these pages.

## Technology

| Piece | Role |
| --- | --- |
| Static HTML and JavaScript | Race control, including `race-radio.js` |
| React 18 and Vite 6 | Analytics source in `analytics-dashboard/` |
| Recharts | Session charts |
| TypeScript | Analytics source |

## Installation

Race control needs Python only as a static file server. Analytics needs Node.

```powershell
cd analytics-dashboard
npm install
npm run build
```

The build writes `../analytics/`. `start-dev.ps1` runs that build when `analytics/index.html` is missing.

## Quick start

Start the backend first, on port 8000. Then, from this directory:

```powershell
.\start-dev.ps1
```

Open `http://localhost:5173`. The root page redirects to `/simulated_final/`. Analytics is `http://localhost:5173/analytics/`.

Hot reload for the dashboard:

```powershell
cd analytics-dashboard
npm run dev
```

That server is port 5174 and proxies API calls to `http://127.0.0.1:8000`.

## Layout

```text
index.html                 redirect to the live view
simulated_final/           race control
3dModel/                   car model used by race control
analytics-dashboard/       React source
analytics/                 built dashboard
parser-debug/              backend parser field inspector (dev)
start-dev.ps1              static server on port 5173
docs/audit/                feature-freeze audit deliverables
```

## Tests

Node **22+** (built-in test runner and TypeScript strip for one analytics test):

```bash
npm test              # race-radio (40) + raceEvents coalesce (3)
npm run typecheck     # analytics-dashboard tsc --noEmit
npm run build:analytics
```

CI runs the same checks on pull requests (see `.github/workflows/ci.yml`).

## Limitations

- Radio playback depends on the backend and on the recorded clips. A missing clip is silence, not a spoken fallback in the browser.
- The desktop push-to-talk button is not part of this UI. Use the backend talkback process.
- Shadow strategy is not drawn as an operational pit call.
- No screenshot is stored in this repository. The pages above are the ones the source implements.

## Bachelor project

This repository is the part an examiner can look at without reading the strategy code. The live page is the driver's radio. The analytics page is the record of what the car did and of the personalised model. Decisions stay in the [backend](https://github.com/Tiaszz-03/BachelorProject_BE).

## Related repositories

| Repository | What it holds |
| --- | --- |
| [BachelorProject_BE](https://github.com/Tiaszz-03/BachelorProject_BE) | Telemetry, Phase 5 decisions, talkback |
| [ElevenLabs-Radio](https://github.com/Tiaszz-03/ElevenLabs-Radio) | Source recordings the backend turns into WAV |
