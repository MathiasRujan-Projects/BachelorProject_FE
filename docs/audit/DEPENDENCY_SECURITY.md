# Dependency and security audit (frontend)

Scope: `analytics-dashboard/package.json` and lockfile. Race control loads **Three.js r0.165.0** from jsDelivr (not npm).

## Declared runtime dependencies (shipped in Vite bundle)

| Package | Version (range) | In production `index-*.js` |
| --- | --- | --- |
| react | ^18.3.1 | Yes |
| react-dom | ^18.3.1 | Yes |
| recharts | ^2.15.0 | Yes |

## Dev toolchain (not in browser bundle)

| Package | Role | Reaches examiners? |
| --- | --- | --- |
| vite ^6.0.1 | Build | Only if they run `npm run dev` |
| typescript ~5.6.2 | Typecheck / compile | No |
| @vitejs/plugin-react | Build | No |

## npm audit — seven advisories (2026-12-01, `npm ci` in `analytics-dashboard/`)

**No upgrades applied** (feature freeze). Exposure is **build-time / dev-server** for all rows below; the committed production artefact hash is unchanged from baseline (see `VALIDATION_RESULTS.md`).

| # | Package | Max severity | Direct? | Dev chain? | Shipped browser bundle? | Dev server (`vite`, port 5174)? | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `vite` | high | **yes** | — | **No** (build tool) | **Yes** (serves HMR) | GHSA-587h-7wmj-h5pm et al.; patch would bump Vite |
| 2 | `@babel/core` | low | no | via `@vitejs/plugin-react` | No | Indirect (compile) | Arbitrary file read via source map URL (dev/build) |
| 3 | `baseline-browser-mapping` | moderate | no | via `browserslist` | No | No | DoS on invalid input in tooling |
| 4 | `browserslist` | high | no | via Vite/Babel | No | No | Memory / crash in **tooling** when updating browser data |
| 5 | `nanoid` | high | no | via `postcss` → Vite CSS | No | No | Non-secure generator edge cases at build |
| 6 | `postcss` | high | no | via Vite | No | No | Multiple CSS parser advisories at build |
| 7 | `source-map-js` | high | no | transitive | No | No | build/source-map handling |

**Examiner risk summary:** Reviewers who only open the static site via `python -m http.server` and prebuilt `analytics/` do **not** execute Vite or npm at runtime. Risk is confined to developers running `npm install` / `npm run dev` / `npm run build` on a trusted machine.

## Secrets and configuration

- No `.env` tracked; optional `analytics-dashboard/*.local` gitignored.
- API: `VITE_API_URL` optional override; default production absolute host is `http://127.0.0.1:8000` in `client.ts` (not a secret).
- Race control uses `http://localhost:8000` and `ws://localhost:8000/ws` (local dev convention).
- No ElevenLabs/OpenAI keys in this repository.

## CDN supply chain (race control)

Three.js and Google Fonts loaded from CDN (documented in root README). No Subresource Integrity tags in freeze build.

## Git ignore

| Pattern | Purpose |
| --- | --- |
| `analytics-dashboard/node_modules/` | Dependencies |
| `analytics-dashboard/dist/` | Alternate dist |
| `analytics/` | Production build output |