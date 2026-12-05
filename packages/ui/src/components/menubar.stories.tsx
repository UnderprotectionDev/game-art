import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";

import { StorySection } from "../storybook/state-grid";
import {
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarSeparator,
  MenubarShortcut,
  MenubarSub,
  MenubarSubContent,
  MenubarSubTrigger,
  MenubarTrigger,
} from "./menubar";

/*
 * Paper: Components · Navigation + menus › Card · Menubar (Parked · use the
 * native macOS menu; still styled). Section OPEN · FILE renders the File menu
 * and its Open recent submenu open; Paper-highlighted rows are pinned with
 * Base UI's `data-highlighted` attribute.
 */
const meta = { title: "Components/Menubar", component: Menubar } satisfies Meta;
export default meta;
type Story = StoryObj;

/* Paper: version tags in the submenu are Atkinson Hyperlegible Mono 13/16. */
const metaClassName = "text-label";

function FileMenubar({
  open,
  openView,
}: {
  open?: boolean;
  openView?: boolean;
}) {
  return (
    <Menubar>
      <MenubarMenu defaultOpen={open} modal={false}>
        <MenubarTrigger>File</MenubarTrigger>
        <MenubarContent className="w-[296px]">
          <MenubarItem inset>
            New sprite
            <MenubarShortcut>⌘N</MenubarShortcut>
          </MenubarItem>
          <MenubarItem inset>
            Open asset…
            <MenubarShortcut>⌘O</MenubarShortcut>
          </MenubarItem>
          <MenubarSub defaultOpen={open}>
            <MenubarSubTrigger inset>Open recent</MenubarSubTrigger>
            <MenubarSubContent className="w-[236px]">
              <MenubarItem
                inset
                data-highlighted={open === true ? "" : undefined}
              >
                Fox Tinkerer
                <MenubarShortcut className={metaClassName}>v4</MenubarShortcut>
              </MenubarItem>
              <MenubarItem inset>
                Ember Lantern
                <MenubarShortcut className={metaClassName}>v2</MenubarShortcut>
              </MenubarItem>
              <MenubarItem inset>
                Forge Tiles
                <MenubarShortcut className={metaClassName}>
                  Draft
                </MenubarShortcut>
              </MenubarItem>
            </MenubarSubContent>
          </MenubarSub>
          <MenubarSeparator />
          <MenubarItem inset>
            Export…
            <MenubarShortcut>⌘S</MenubarShortcut>
          </MenubarItem>
          <MenubarItem inset>
            Duplicate asset
            <MenubarShortcut>⌘D</MenubarShortcut>
          </MenubarItem>
          <MenubarSeparator />
          <MenubarCheckboxItem defaultChecked>
            Autosave drafts
          </MenubarCheckboxItem>
          <MenubarCheckboxItem>Show onion skin</MenubarCheckboxItem>
          <MenubarSeparator />
          <MenubarItem inset disabled>
            Revert changes
            <MenubarShortcut>⌥⌘Z</MenubarShortcut>
          </MenubarItem>
        </MenubarContent>
      </MenubarMenu>
      <MenubarMenu modal={false}>
        <MenubarTrigger>Edit</MenubarTrigger>
        <MenubarContent>
          <MenubarItem>Undo</MenubarItem>
        </MenubarContent>
      </MenubarMenu>
      <MenubarMenu defaultOpen={openView} modal={false}>
        <MenubarTrigger>View</MenubarTrigger>
        <MenubarContent className="w-32 min-w-0">
          <MenubarItem data-highlighted={openView === true ? "" : undefined}>
            Show onion skin
          </MenubarItem>
        </MenubarContent>
      </MenubarMenu>
      <MenubarMenu modal={false}>
        <MenubarTrigger>Export</MenubarTrigger>
        <MenubarContent>
          <MenubarItem>Export…</MenubarItem>
        </MenubarContent>
      </MenubarMenu>
    </Menubar>
  );
}

export const Default: Story = {
  render: () => <FileMenubar />,
};

export const OpenFile: Story = {
  name: "Open · File",
  render: () => (
    <StorySection title="Open · File">
      <div className="min-h-[560px] min-w-[600px]">
        <FileMenubar open />
      </div>
    </StorySection>
  ),
};

/* Regression: a 36px single-line row must grow to 56px for two 20px
 * lines, preserving 8px inner padding on both edges. The View popup has an
 * explicit width so wrapping is not determined by platform font metrics. */
export const WrappedLabel: Story = {
  render: () => <FileMenubar openView />,
  play: async ({ canvasElement }) => {
    const item = await within(canvasElement.ownerDocument.body).findByRole(
      "menuitem",
      { name: "Show onion skin" }
    );
    await canvasElement.ownerDocument.fonts.ready;
    const style = getComputedStyle(item);
    await expect(item.offsetHeight).toBe(56);
    await expect(style.paddingTop).toBe("8px");
    await expect(style.paddingBottom).toBe("8px");
  },
};
