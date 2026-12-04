import type { Preview } from "@storybook/react-vite";
import { create } from "storybook/theming";

import "@gameartcraft/ui/styles.css";

const preview: Preview = {
  tags: ["autodocs"],
  parameters: {
    docs: {
      theme: create({
        base: "light",
        fontBase: "var(--font-sans)",
        fontCode: "var(--font-mono)",
      }),
    },
  },
};
export default preview;
