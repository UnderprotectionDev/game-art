import { fileURLToPath } from "node:url";

import tailwind from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    tanstackStart({
      prerender: {
        enabled: true,
        crawlLinks: true,
        filter: ({ path }) => !path.endsWith(".png") && !path.endsWith(".zip"),
      },
    }),
    react(),
    tailwind(),
  ],
  resolve: {
    alias: { "@": fileURLToPath(new URL("src", import.meta.url)) },
    dedupe: ["react", "react-dom", "@tanstack/store", "@tanstack/react-store"],
  },
});
