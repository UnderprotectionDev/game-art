import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import tailwind from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const siteRouteTree = fileURLToPath(
  new URL(".tanstack/routeTree.gen.ts", import.meta.url)
);

export default defineConfig(({ command, mode }) => {
  // The published site leaves the Lab out; the committed route tree keeps it.
  if (command === "build") {
    // Prerendering previews the build through this file without its mode.
    process.env.GAC_WEB_BUILD = mode === "production" ? "site" : "lab";
  }
  const isSite = process.env.GAC_WEB_BUILD === "site";
  return {
    build: {
      outDir: process.env.GAC_WEB_BUILD === "lab" ? "dist/lab" : "dist",
    },
    plugins: [
      {
        name: "gameartcraft-font-notice",
        apply: "build",
        generateBundle() {
          const file = "atkinsonhyperlegiblemono-OFL.txt";
          this.emitFile({
            type: "asset",
            fileName: `art/fonts/${file}`,
            source: readFileSync(
              new URL(
                `../../packages/ui/src/styles/fonts/${file}`,
                import.meta.url
              )
            ),
          });
        },
      },
      tanstackStart({
        prerender: {
          enabled: true,
          crawlLinks: true,
          filter: ({ path }) =>
            !path.endsWith(".png") && !path.endsWith(".zip"),
        },
        router: isSite
          ? {
              generatedRouteTree: siteRouteTree,
              routeFileIgnorePattern: "^lab",
            }
          : {},
      }),
      react(),
      tailwind(),
    ],
    resolve: {
      alias: [
        {
          find: "@",
          replacement: fileURLToPath(new URL("src", import.meta.url)),
        },
        ...(isSite
          ? [{ find: "./routeTree.gen", replacement: siteRouteTree }]
          : []),
      ],
      dedupe: [
        "react",
        "react-dom",
        "@tanstack/store",
        "@tanstack/react-store",
      ],
    },
  };
});
