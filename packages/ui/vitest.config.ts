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
      "@base-ui/react/avatar",
      "@base-ui/react/button",
      "@base-ui/react/checkbox",
      "@base-ui/react/collapsible",
      "@base-ui/react/context-menu",
      "@base-ui/react/dialog",
      "@base-ui/react/direction-provider",
      "@base-ui/react/drawer",
      "@base-ui/react/input",
      "@base-ui/react/menu",
      "@base-ui/react/menubar",
      "@base-ui/react/merge-props",
      "@base-ui/react/navigation-menu",
      "@base-ui/react/popover",
      "@base-ui/react/preview-card",
      "@base-ui/react/progress",
      "@base-ui/react/radio",
      "@base-ui/react/radio-group",
      "@base-ui/react/scroll-area",
      "@base-ui/react/select",
      "@base-ui/react/separator",
      "@base-ui/react/slider",
      "@base-ui/react/switch",
      "@base-ui/react/tabs",
      "@base-ui/react/toast",
      "@base-ui/react/toggle",
      "@base-ui/react/toggle-group",
      "@base-ui/react/tooltip",
      "@base-ui/react/use-render",
      "@shadcn/react/message-scroller",
      "@shadcn/react/questionnaire",
      "@tanstack/react-form",
      "@tanstack/react-table",
      "class-variance-authority",
      "cmdk",
      "cn/config",
      "embla-carousel-react",
      "input-otp",
      "lucide-react",
      "react",
      "react-day-picker",
      "react-resizable-panels",
      "react/jsx-dev-runtime",
      "recharts",
      "shiki/core",
      "shiki/engine/javascript",
      "sonner",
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
