import tailwind from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    tanstackStart({ prerender: { enabled: true, crawlLinks: true } }),
    react(),
    tailwind(),
  ],
  resolve: {
    dedupe: ["react", "react-dom", "@tanstack/store", "@tanstack/react-store"],
  },
});
