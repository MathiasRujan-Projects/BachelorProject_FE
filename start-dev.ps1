# Start the static frontend server (:5173 — live dashboard + /analytics/).
# Usage: .\start-dev.ps1

$ErrorActionPreference = "Stop"
$Frontend = $PSScriptRoot
$Analytics = Join-Path $Frontend "analytics-dashboard"
$AnalyticsIndex = Join-Path $Frontend "analytics\index.html"

if (Test-Path (Join-Path $Analytics "package.json")) {
    if (-not (Test-Path $AnalyticsIndex)) {
        Write-Host "Building analytics -> Frontend\analytics (npm install + build)..." -ForegroundColor Yellow
        Push-Location $Analytics
        try {
            if (-not (Test-Path "node_modules")) { npm install }
            npm run build
        }
        finally {
            Pop-Location
        }
    }
}

Write-Host "=== FRONTEND :5173  ( / = Classic, /simulated_final/ = Race control, /analytics/ = dashboard ) ===" -ForegroundColor Green
Set-Location -LiteralPath $Frontend
python -m http.server 5173
