/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const backend = process.env.VITE_API_PROXY_TARGET ?? "http://localhost:8000";

export default defineConfig({
  plugins: [tailwindcss(), react()],
  server: {
    // El frontend llama siempre a rutas relativas (/api, /admin...): en dev las reenvía Vite, en el contenedor nginx.
    proxy: { "/api": backend, "/admin": backend, "/static": backend, "/media": backend, "/oidc": backend },
    watch: process.env.VITE_WATCH_POLL ? { usePolling: true, interval: 300 } : undefined,
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    css: false,
  },
});
