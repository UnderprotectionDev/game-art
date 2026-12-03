import type { Meta, StoryObj } from "@storybook/react-vite";

import { AspectRatio } from "./aspect-ratio";

const meta = {
  title: "Components/Aspect Ratio",
  component: AspectRatio,
} satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <div className="w-64">
      <AspectRatio ratio={16 / 9}>
        <div className="bg-muted grid size-full place-items-center rounded-lg">
          16:9
        </div>
      </AspectRatio>
    </div>
  ),
};
