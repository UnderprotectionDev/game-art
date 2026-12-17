import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    dedupe: [
      "react",
      "react-dom",
      "@tanstack/react-query",
      "@tanstack/store",
      "@tanstack/react-store",
      "lucide-react",
    ],
  },
  test: {
    server: {
      deps: {
        inline: [
          /@tanstack\/react-(?:query|form|store|hotkeys|virtual)/u,
          /@ui-sdk\/react/u,
        ],
      },
    },
    include: [
      "scripts/desktop-affected.test.ts",
      "scripts/packaging-dependencies.test.ts",
      "packages/**/*.test.{ts,tsx}",
      "apps/**/*.test.{ts,tsx}",
    ],
    exclude: ["**/node_modules/**", "**/tests/*.e2e.test.ts"],
    coverage: { provider: "v8", reporter: ["text", "lcov"] },
  },
});
