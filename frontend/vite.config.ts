import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// In production nginx serves the build and proxies /api to the backend (same origin).
// For local hot-reload dev, `make dev-backend` publishes Django on :8000 and Vite proxies to it.
export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            // Changes far less often than the app's own code, so browsers can keep it cached
            // across releases. It also keeps every file under Vite's 500 kB warning.
            {
              name: "react",
              test: /[\\/]node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/,
            },
          ],
        },
      },
    },
  },
  server: {
    proxy: {
      "/api": "http://localhost:8000",
    },
  },
});
