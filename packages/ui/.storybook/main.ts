import type { StorybookConfig } from "@storybook/react-vite";
import tailwind from "@tailwindcss/vite";

const config: StorybookConfig = {
  stories: ["../src/**/*.stories.tsx"],
  addons: [
    "@storybook/addon-docs",
    "@storybook/addon-a11y",
    "@storybook/addon-vitest",
  ],
  framework: "@storybook/react-vite",
  viteFinal(viteConfig) {
    viteConfig.plugins = [...(viteConfig.plugins ?? []), tailwind()];
    viteConfig.resolve = {
      ...viteConfig.resolve,
      dedupe: [
        ...new Set([
          ...(viteConfig.resolve?.dedupe ?? []),
          "react",
          "react-dom",
          "@tanstack/react-store",
          "@tanstack/store",
        ]),
      ],
    };
    return viteConfig;
  },
};
export default config;
