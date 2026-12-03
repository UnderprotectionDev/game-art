import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    include: [
      "scripts/packaging-dependencies.test.ts",
      "packages/**/*.test.{ts,tsx}",
      "apps/**/*.test.{ts,tsx}",
    ],
    exclude: ["**/node_modules/**", "**/tests/*.e2e.test.ts"],
    coverage: { provider: "v8", reporter: ["text", "lcov"] },
  },
});
