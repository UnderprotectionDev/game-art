import type { Meta, StoryObj } from "@storybook/react-vite";

import fox from "../storybook/assets/fox-tinkerer.png";
import { PreviewWell } from "./preview-well";

const meta = {
  title: "Components/Preview Well",
  component: PreviewWell,
} satisfies Meta<typeof PreviewWell>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { src: fox, alt: "Fox Tinkerer" },
};
