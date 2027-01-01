import { defineConfig } from "vite";

// Serve only the already-prerendered static distribution, not the Start server.
export default defineConfig({
  appType: "mpa",
  build: { outDir: "dist/client" },
});
