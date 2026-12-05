import type { Preview } from "@storybook/react-vite";
import { create } from "storybook/theming";

import "./storybook.css";

const preview: Preview = {
  tags: ["autodocs"],
  decorators: [
    // Paper draws every component on the #232323 workspace surface; docs
    // blocks get the same surface so stories compare 1:1 with Paper cards.
    (Story) => (
      <div className="bg-background text-body leading-body text-foreground p-6 font-sans">
        <Story />
      </div>
    ),
  ],
  parameters: {
    layout: "fullscreen",
    backgrounds: { disable: true },
    docs: {
      // Paper defines a single dark theme (Foundations · Color).
      theme: create({
        base: "dark",
        fontBase: "var(--font-sans)",
        fontCode: "var(--font-mono)",
      }),
    },
  },
};
export default preview;
