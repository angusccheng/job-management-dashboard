import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// In production nginx serves the build and proxies /api to the backend (same origin).
// For local hot-reload dev, `make dev-backend` publishes Django on :8000 and Vite proxies to it.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": "http://localhost:8000",
    },
  },
});
