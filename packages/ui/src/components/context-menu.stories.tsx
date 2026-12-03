import type { Meta, StoryObj } from "@storybook/react-vite";

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "./context-menu";

const meta = {
  title: "Components/Context Menu",
  component: ContextMenu,
} satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <ContextMenu>
      <ContextMenuTrigger className="grid h-28 w-64 place-items-center rounded-lg border border-dashed">
        Right-click here
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem>Open</ContextMenuItem>
        <ContextMenuItem>Copy</ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  ),
};
