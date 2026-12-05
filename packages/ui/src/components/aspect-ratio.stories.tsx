import type { Meta, StoryObj } from "@storybook/react-vite";

import fox from "../storybook/assets/fox-tinkerer.png";
import nightMarket from "../storybook/assets/night-market.png";
import { AspectRatio } from "./aspect-ratio";

/*
 * Paper: Components · Display + feedback › Card · Aspect Ratio. Preview
 * frames are recessed #141414 wells (1px #0A0A0A edge, radius 8); the
 * artwork is taken from the Paper fills.
 */
const meta = {
  title: "Components/Aspect Ratio",
  component: AspectRatio,
} satisfies Meta<typeof AspectRatio>;
export default meta;
type Story = StoryObj<typeof meta>;

const well =
  "flex items-center justify-center overflow-clip rounded-card border border-pixel-edge bg-workbench-preview shadow-recessed";

export const Default: Story = {
  args: { ratio: 16 / 9 },
  render: () => (
    <div className="flex items-end gap-[14px]">
      <div className="flex w-[228px] flex-col gap-2">
        <AspectRatio ratio={16 / 9} className={well}>
          <img
            src={nightMarket}
            alt="Night market scene"
            className="size-full object-cover"
          />
        </AspectRatio>
        <div className="text-label text-workbench-muted-text font-mono leading-[18px]">
          16 / 9 · Scene preview
        </div>
      </div>
      <div className="flex w-[128px] flex-col gap-2">
        <AspectRatio ratio={1} className={well}>
          <img
            src={fox}
            alt="Fox Tinkerer"
            className="size-16 object-contain [image-rendering:pixelated]"
          />
        </AspectRatio>
        <div className="text-label text-workbench-muted-text font-mono leading-[18px]">
          1 / 1 · Sprite
        </div>
      </div>
    </div>
  ),
};
