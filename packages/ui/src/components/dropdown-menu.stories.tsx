import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  ChevronUpIcon,
  DownloadIcon,
  GitCompareIcon,
  SquarePenIcon,
  StarIcon,
  TrashIcon,
} from "lucide-react";
import { expect, within } from "storybook/test";

import { StorySection } from "../storybook/state-grid";
import { Button } from "./button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "./dropdown-menu";

/*
 * Paper: Components · Navigation + menus › Card · Dropdown Menu (sections
 * OPEN and RADIO ITEMS). Menus render open; the Paper-highlighted row is
 * pinned with Base UI's own `data-highlighted` attribute.
 */
const meta = {
  title: "Components/Dropdown Menu",
  component: DropdownMenu,
} satisfies Meta;
export default meta;
type Story = StoryObj;

/* Paper "dimensions": Atkinson Hyperlegible Mono 13/16 muted. */
const dimensionClassName =
  "ml-auto font-mono text-label leading-4 text-workbench-muted-text";

/*
 * Paper draws only the open trigger: it sinks into the #141414 well with a
 * 1px #0A0A0A edge. The closed trigger is not defined on the card.
 */
const openTriggerClassName =
  "flex h-9 items-center gap-2 rounded-card border border-pixel-edge bg-workbench-preview pr-3 pl-4 font-sans text-data leading-5 font-semibold text-workbench-text shadow-recessed outline-none [&_svg]:size-4";

function AssetMenu({ open }: { open?: boolean }) {
  return (
    <DropdownMenu defaultOpen={open} modal={false}>
      <DropdownMenuTrigger className={openTriggerClassName}>
        Fox Tinkerer
        <ChevronUpIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-[296px]">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="justify-between">
            Fox Tinkerer
            <span className="text-label text-workbench-muted-text font-mono leading-4 font-normal">
              64 × 64
            </span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem>
          <SquarePenIcon />
          Open in editor
          <DropdownMenuShortcut>⌘O</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem data-highlighted="">
          <GitCompareIcon />
          Compare Revisions
          <DropdownMenuShortcut>⌥⌘C</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem>
          <DownloadIcon />
          Export sprite sheet
          <DropdownMenuShortcut>⌘E</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem>
          <StarIcon />
          Approve as Revision
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive">
          <TrashIcon />
          Delete asset
          <DropdownMenuShortcut>⌘⌫</DropdownMenuShortcut>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export const Default: Story = {
  render: () => (
    <div className="min-h-[360px]">
      <AssetMenu />
    </div>
  ),
};

export const Open: Story = {
  render: () => (
    <StorySection title="Open">
      <div className="min-h-[400px]">
        <AssetMenu open />
      </div>
    </StorySection>
  ),
  play: async ({ canvasElement }) => {
    // Menu highlight is a flat #444444 row: no ring, one step above the
    // #333333 location face.
    const item = await within(canvasElement.ownerDocument.body).findByRole(
      "menuitem",
      { name: /Compare Revisions/u }
    );
    const style = getComputedStyle(item);
    await expect(style.backgroundColor).toBe("rgb(68, 68, 68)");
    await expect(style.boxShadow).toBe("none");
  },
};

function radioIndicator(item: HTMLElement) {
  const span = item.querySelector("span");
  if (!span) {
    throw new TypeError("Radio item indicator is missing");
  }
  return getComputedStyle(span);
}

export const RadioItems: Story = {
  render: () => (
    <StorySection title="Radio items">
      <div className="min-h-[240px]">
        <DropdownMenu defaultOpen modal={false}>
          <DropdownMenuTrigger
            render={<Button variant="secondary" size="compact" />}
          >
            Export scale
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-[296px]">
            <DropdownMenuRadioGroup defaultValue="2x">
              <DropdownMenuLabel>Export scale</DropdownMenuLabel>
              <DropdownMenuRadioItem value="1x">
                1×<span className={dimensionClassName}>64 px</span>
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="2x">
                2×<span className={dimensionClassName}>128 px</span>
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="4x">
                4×<span className={dimensionClassName}>256 px</span>
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </StorySection>
  ),
  play: async ({ canvasElement }) => {
    // Unchecked radio items show nothing; the checked one is the raised
    // RadioGroup chip (nav face, #0A0A0A edge).
    const body = within(canvasElement.ownerDocument.body);
    const [unchecked, checked] = await Promise.all([
      body.findByRole("menuitemradio", { name: /1×/u }),
      body.findByRole("menuitemradio", { name: /2×/u }),
    ]);
    await expect(radioIndicator(unchecked).backgroundColor).toBe(
      "rgba(0, 0, 0, 0)"
    );
    await expect(radioIndicator(checked).backgroundColor).toBe(
      "rgb(235, 235, 235)"
    );
    await expect(radioIndicator(checked).borderTopColor).toBe(
      "rgb(10, 10, 10)"
    );
  },
};
