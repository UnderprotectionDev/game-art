import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  CopyIcon,
  FolderInputIcon,
  ImageDownIcon,
  PencilIcon,
  TrashIcon,
} from "lucide-react";

import ember from "../storybook/assets/ember-lantern.png";
import { StorySection } from "../storybook/state-grid";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "./context-menu";

/*
 * Paper: Components · Navigation + menus › Card · Context Menu (section OPEN
 * ON SPRITE TILE). Right-click the 64px sprite well; `OpenOnSpriteTile`
 * opens the menu with a synthetic right-click where Paper places it (39px
 * right of the tile, 24px down) and pins the Paper-highlighted row through
 * Base UI's `data-highlighted` attribute. The sprite image is the original Paper fill.
 */
const meta = {
  title: "Components/Context Menu",
  component: ContextMenu,
} satisfies Meta;
export default meta;
type Story = StoryObj;

function SpriteTileMenu({ open }: { open?: boolean }) {
  return (
    <div className="flex items-start gap-2">
      <div className="flex shrink-0 flex-col gap-2">
        <ContextMenu>
          <ContextMenuTrigger
            aria-label="Ember Lantern"
            className="rounded-card border-pixel-edge bg-workbench-preview shadow-recessed flex size-16 items-center justify-center border"
          >
            <img
              src={ember}
              alt=""
              className="size-12 object-contain [image-rendering:pixelated]"
            />
          </ContextMenuTrigger>
          <ContextMenuContent className="w-[269px]">
            <ContextMenuItem data-highlighted={open === true ? "" : undefined}>
              <CopyIcon />
              Duplicate
              <ContextMenuShortcut>⌘D</ContextMenuShortcut>
            </ContextMenuItem>
            <ContextMenuItem>
              <PencilIcon />
              Rename
              <ContextMenuShortcut>F2</ContextMenuShortcut>
            </ContextMenuItem>
            <ContextMenuItem>
              <ImageDownIcon />
              Export as PNG
              <ContextMenuShortcut>⇧⌘E</ContextMenuShortcut>
            </ContextMenuItem>
            <ContextMenuSub>
              <ContextMenuSubTrigger>
                <FolderInputIcon />
                Move to…
              </ContextMenuSubTrigger>
              <ContextMenuSubContent className="w-[216px]">
                <ContextMenuItem>Ormancı Platformer</ContextMenuItem>
                <ContextMenuItem>Library</ContextMenuItem>
              </ContextMenuSubContent>
            </ContextMenuSub>
            <ContextMenuSeparator />
            <ContextMenuItem variant="destructive">
              <TrashIcon />
              Delete
              <ContextMenuShortcut>⌘⌫</ContextMenuShortcut>
            </ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>
        <div className="text-label flex flex-col gap-0.5 font-sans leading-[18px]">
          <span className="text-workbench-text font-medium">Ember Lantern</span>
          <span className="text-workbench-faint-text font-mono">32 × 64</span>
        </div>
      </div>
    </div>
  );
}

export const Default: Story = {
  render: () => <SpriteTileMenu />,
};

export const OpenOnSpriteTile: Story = {
  name: "Open on sprite tile",
  play: ({ canvasElement }) => {
    const tile = canvasElement.querySelector<HTMLElement>(
      "[data-slot=context-menu-trigger]"
    );
    if (!tile) {
      return;
    }
    const rect = tile.getBoundingClientRect();
    // The popup sits at the pointer, aligned 4px below it (alignOffset).
    tile.dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        button: 2,
        clientX: rect.right + 39,
        clientY: rect.top + 20,
      })
    );
  },
  render: () => (
    <StorySection title="Open on sprite tile">
      <div className="min-h-[300px]">
        <SpriteTileMenu open />
      </div>
    </StorySection>
  ),
};
