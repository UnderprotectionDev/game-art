import { resolve } from "node:path";

import tailwind from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";

export default defineConfig(({ mode }) => ({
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
    ...(mode === "ux-audit" && {
      build: { outDir: resolve("out/renderer-audit") },
    }),
    plugins: [
      react(),
      tailwind(),
      {
        name: "gameartcraft-dev-csp",
        apply: "serve",
        transformIndexHtml(html) {
          return html.replace(
            "connect-src 'self'",
            "connect-src 'self' ws://localhost:*"
          );
        },
      },
    ],
    resolve: {
      alias:
        mode === "ux-audit"
          ? [
              {
                find: "#ux-audit",
                replacement: resolve(
                  "src/renderer/features/_states/audit-entry.ts"
                ),
              },
            ]
          : [],
      dedupe: [
        "react",
        "react-dom",
        "@tanstack/store",
        "@tanstack/react-store",
      ],
    },
  },
}));
