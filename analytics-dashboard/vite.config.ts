import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

function serveFrontendAssets(): Plugin {
  const routes: Record<string, { file: string; type: string }> = {
    "/pitwall/fia_f1_2026_car.glb": {
      file: path.join(frontendRoot, "pitwall", "fia_f1_2026_car.glb"),
      type: "model/gltf-binary",
    },
    "/3dModel/fia_f1_2026_car.glb": {
      file: path.join(frontendRoot, "3dModel", "fia_f1_2026_car.glb"),
      type: "model/gltf-binary",
    },
    "/models/fia_f1_2026_car.glb": {
      file: path.join(frontendRoot, "pitwall", "fia_f1_2026_car.glb"),
      type: "model/gltf-binary",
    },
  };
  return {
    name: "serve-frontend-assets",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split("?")[0] ?? "";
        const route = routes[url];
        if (!route || !fs.existsSync(route.file)) return next();
        res.setHeader("Content-Type", route.type);
        const stat = fs.statSync(route.file);
        res.setHeader("Content-Length", String(stat.size));
        res.setHeader("Access-Control-Allow-Origin", "*");
        if (req.method === "HEAD") {
          res.statusCode = 200;
          res.end();
          return;
        }
        fs.createReadStream(route.file).pipe(res);
      });
    },
  };
}

/** Served as http://localhost:5173/analytics/ via Python http.server from repo root */
export default defineConfig({
  base: "/analytics/",
  plugins: [react(), serveFrontendAssets()],
  build: {
    outDir: path.resolve(__dirname, "../analytics"),
    emptyOutDir: true,
  },
  server: {
    port: 5174,
    fs: {
      allow: [frontendRoot],
    },
    proxy: {
      "/sessions": { target: "http://127.0.0.1:8000", changeOrigin: true },
      "/session": { target: "http://127.0.0.1:8000", changeOrigin: true },
      "/ml-readiness": { target: "http://127.0.0.1:8000", changeOrigin: true },
      "/telemetry": { target: "http://127.0.0.1:8000", changeOrigin: true },
    },
  },
});
