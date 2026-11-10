import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

/** Served as http://localhost:5173/analytics/ via Python http.server from repo root */
export default defineConfig({
  base: "/analytics/",
  plugins: [react()],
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
      "/api": { target: "http://127.0.0.1:8000", changeOrigin: true },
      "/sessions": { target: "http://127.0.0.1:8000", changeOrigin: true },
      "/session": { target: "http://127.0.0.1:8000", changeOrigin: true },
      "/ml-readiness": { target: "http://127.0.0.1:8000", changeOrigin: true },
      "/telemetry": { target: "http://127.0.0.1:8000", changeOrigin: true },
    },
  },
});
