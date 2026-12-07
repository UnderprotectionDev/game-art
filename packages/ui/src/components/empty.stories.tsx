import type { Meta, StoryObj } from "@storybook/react-vite";
import { ImageIcon, UploadIcon } from "lucide-react";
import { expect, within } from "storybook/test";

import { Button } from "./button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "./empty";

/* Paper: Components · Display + feedback › Card · Empty. */
const meta = { title: "Components/Empty", component: Empty } satisfies Meta<
  typeof Empty
>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Empty className="w-[372px]">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <ImageIcon />
        </EmptyMedia>
        <EmptyTitle>No assets yet</EmptyTitle>
        <EmptyDescription>
          Import a PNG or sprite sheet to start Ormancı Platformer.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        {/* Paper next step: one primary action with a leading icon. */}
        <Button>
          <UploadIcon />
          Import assets
        </Button>
      </EmptyContent>
    </Empty>
  ),
  play: async ({ canvasElement }) => {
    // The next step is one primary action, not a two-tone split.
    const buttons = within(canvasElement).getAllByRole("button");
    await expect(buttons).toHaveLength(1);
    await expect(buttons[0]).toHaveAccessibleName("Import assets");
  },
};
