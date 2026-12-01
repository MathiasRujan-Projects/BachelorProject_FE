# Dependency and security audit (frontend)

Scope: `analytics-dashboard/package.json` and lockfile. Race control loads **Three.js r0.165.0** from jsDelivr CDN (not npm-managed).

## Declared runtime dependencies

| Package | Version (range) | Role | Used |
| --- | --- | --- | --- |
| react | ^18.3.1 | Analytics UI | yes |
| react-dom | ^18.3.1 | Analytics UI | yes |
| recharts | ^2.15.0 | Charts | yes |

## Dev dependencies

| Package | Role |
| --- | --- |
| typescript ~5.6.2 | Typecheck / Vite TS |
| vite ^6.0.1 | Build tool |
| @vitejs/plugin-react | React HMR / build |
| @types/react, @types/react-dom | Types |

No unused direct dependencies identified.

## Duplicate / transitive notes

- Single lockfile (`package-lock.json`); no duplicate React versions in tree.
- Vite bundles Recharts + React for production; no separate server-side dependency surface.

## npm audit (analytics-dashboard, 2026-12-01)

`npm audit` reported **7 vulnerabilities** (1 low, 1 moderate, 5 high), all in **transitive** build-tool chain (`@babel/core`, `browserslist`, `nanoid`, etc.).

**Action taken:** None (feature freeze — no dependency upgrades).

**Recommendation:** After submission, run `npm audit` and apply patch-level updates in a dedicated maintenance PR with full test + build validation. None of the reported issues affect production runtime bundles served to browsers under normal use (devDependency / build-time tools).

## Secrets and configuration

- No `.env` files are tracked (`.gitignore` excludes `analytics-dashboard/*.local`).
- API base URLs: analytics dev server proxies to `http://127.0.0.1:8000`; race control and parser-debug use same host in fetch calls (unchanged).
- No API keys in frontend source (ElevenLabs and DB credentials remain backend-only per README).

## CDN supply chain (race control)

Three.js and addons load from `cdn.jsdelivr.net` with import map and modulepreload in `simulated_final/index.html`. Pinning version `0.165.0` is intentional. Future work: vendor locally or Subresource Integrity if offline/air-gapped demo is required.

## Git ignore

| Pattern | Purpose |
| --- | --- |
| `analytics-dashboard/node_modules/` | Dependencies |
| `analytics-dashboard/dist/` | Vite dist (unused; build targets `../analytics/`) |
| `analytics/` | Production build output |