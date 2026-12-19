import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    // only for local development (npm run dev); in docker nginx does this
    proxy: {
      "/api": "http://localhost:8000",
    },
  },
});
