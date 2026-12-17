import { resolve } from "node:path";

import tailwind from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";

export default defineConfig({
  main: {
    build: {
      externalizeDeps: false,
      rolldownOptions: {
        input: {
          index: resolve("src/main/index.ts"),
          worker: resolve("src/worker/index.ts"),
        },
        output: { format: "es", entryFileNames: "[name].mjs" },
      },
    },
  },
  preload: {
    build: {
      rolldownOptions: {
        input: resolve("src/preload/index.ts"),
        output: { format: "cjs", entryFileNames: "index.cjs" },
      },
    },
  },
  renderer: {
    root: "src/renderer",
    plugins: [
      react(),
      tailwind(),
      {
        name: "gameartcraft-dev-csp",
        apply: "serve",
        transformIndexHtml(html) {
          return html
            .replace("style-src 'self'", "style-src 'self' 'unsafe-inline'")
            .replace(
              "connect-src 'self'",
              "connect-src 'self' ws://localhost:*"
            );
        },
      },
    ],
    resolve: {
      dedupe: [
        "react",
        "react-dom",
        "@tanstack/store",
        "@tanstack/react-store",
      ],
    },
  },
});
