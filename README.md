# F1 2025 Telemetry Frontend

Browser UI for live telemetry and post-session analytics.

## Structure

```text
Frontend/
├── index.html              # Live dashboard (static)
├── assets/
├── analytics/              # Built analytics app (npm run build)
└── analytics-dashboard/    # React/Vite source for analytics
```

## Run live dashboard (PowerShell / Windows)

```powershell
cd Frontend
python -m http.server 5173
```

Open [http://localhost:5173](http://localhost:5173). The backend API must be running on port 8000.

Or run `.\start-dev.ps1` from this folder (builds analytics if needed, then starts the static server).

## Analytics dashboard

```powershell
cd Frontend\analytics-dashboard
npm install
npm run build
```

Build output goes to `Frontend/analytics/`. Serve at [http://localhost:5173/analytics/](http://localhost:5173/analytics/).

For local development with hot reload:

```powershell
cd Frontend\analytics-dashboard
npm install
npm run dev
```

Dev server runs on port 5174 and proxies API calls to `http://127.0.0.1:8000`.

## Run (Git Bash / Linux / macOS)

```bash
cd Frontend
python -m http.server 5173
```
