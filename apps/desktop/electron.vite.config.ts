import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import tailwind from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";
import type { Plugin } from "vite";
import { z } from "zod";

const descriptor = z.object({ name: z.string(), version: z.string() });
function inventory(part: string): Plugin {
  return {
    name: "gameartcraft-bundle-inventory",
    apply: "build",
    generateBundle(_, bundle) {
      if (part === "renderer") {
        const fonts = "../../packages/ui/src/styles/fonts";
        for (const [name, path] of [
          ["mitr", fonts],
          ["atkinsonhyperlegiblemono", fonts],
          ["opensans", "src/renderer/features/ui-kits/ui/nine-slice"],
        ] as const) {
          const file = `${name}-OFL.txt`;
          this.emitFile({
            type: "asset",
            fileName: `licenses/${file}`,
            source: readFileSync(resolve(path, file)),
          });
        }
      }
      const directories = new Set<string>();
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== "chunk") {
          continue;
        }
        for (const id of Object.keys(chunk.modules)) {
          // Audit builds skip renderer inventory. Catch accidental direct imports
          // before test fixtures can be inlined into a production chunk.
          if (
            /\/(?:apps\/desktop\/(?:src\/renderer\/features\/_states|tests)|\.claude\/skills)\//u.test(
              id.replaceAll("\\", "/")
            )
          ) {
            throw new Error(`Test module in ${part} bundle: ${id}`);
          }
          const match = /^(?<dir>.*\/node_modules\/(?:@[^/]+\/)?[^/]+)\//u.exec(
            id
          );
          if (match?.groups?.dir === undefined || id.startsWith("\0")) {
            continue;
          }
          directories.add(match.groups.dir);
        }
      }
      const packages = [...directories].map((dir) => {
        const { name, version } = descriptor.parse(
          JSON.parse(readFileSync(resolve(dir, "package.json"), "utf-8"))
        );
        return `${name}@${version}`;
      });
      mkdirSync("dist/inventory", { recursive: true });
      writeFileSync(
        `dist/inventory/${part}.txt`,
        `${[...new Set(packages)].toSorted().join("\n")}\n`
      );
    },
  };
}

export default defineConfig(({ mode }) => ({
  main: {
    plugins: [inventory("main")],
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
    plugins: [inventory("preload")],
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
      mode !== "ux-audit" && inventory("renderer"),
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
