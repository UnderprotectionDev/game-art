import type { Meta, StoryObj } from "@storybook/react-vite";
import { ImageIcon, UploadIcon } from "lucide-react";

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
        {/* Paper next step: orange icon face joined to a Utility label face. */}
        <div className="flex">
          <Button
            size="icon"
            aria-label="Import assets"
            className="size-11 rounded-r-none"
          >
            <UploadIcon />
          </Button>
          <Button
            variant="secondary"
            className="border-l-pixel-utility-low rounded-l-none border-l pr-[15px] pl-4"
          >
            Import assets
          </Button>
        </div>
      </EmptyContent>
    </Empty>
  ),
};
