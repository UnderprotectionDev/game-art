import path from "node:path";

import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    storybookTest({ configDir: path.join(import.meta.dirname, ".storybook") }),
  ],
  // Prebundle the catalog's static story imports before the browser starts.
  // Lazy dependency discovery reloads active Vitest browser sessions.
  optimizeDeps: {
    entries: ["src/**/*.stories.tsx"],
    include: [
      "@base-ui/react",
      "@base-ui/react/accordion",
      "@base-ui/react/alert-dialog",
      "@base-ui/react/checkbox",
      "@base-ui/react/dialog",
      "@base-ui/react/input",
      "@base-ui/react/menu",
      "@base-ui/react/menubar",
      "@base-ui/react/merge-props",
      "@base-ui/react/navigation-menu",
      "@base-ui/react/separator",
      "@base-ui/react/tooltip",
      "@base-ui/react/use-render",
      "@shadcn/react/message-scroller",
      "@shadcn/react/questionnaire",
      "@tanstack/react-form",
      "@tanstack/react-table",
      "lucide-react",
      "recharts",
      "storybook/test",
      "storybook/theming",
    ],
  },
  resolve: {
    dedupe: ["react", "react-dom", "@tanstack/react-store", "@tanstack/store"],
  },
  test: {
    name: "storybook",
    browser: {
      enabled: true,
      headless: true,
      provider: playwright({}),
      instances: [{ browser: "chromium" }],
    },
  },
});
