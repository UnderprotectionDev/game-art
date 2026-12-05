import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  DownloadIcon,
  ImageIcon,
  LayoutGridIcon,
  ListChecksIcon,
  PlusIcon,
} from "lucide-react";

import { StorySection } from "../storybook/state-grid";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "./command";
import { Kbd, KbdGroup } from "./kbd";

/*
 * Paper: Components · Navigation + menus › Card · Command (sections
 * DIALOG · RESULTS and EMPTY STATE). cmdk highlights the first result, which
 * is the Paper-highlighted row.
 */
const meta = { title: "Components/Command", component: Command } satisfies Meta;
export default meta;
type Story = StoryObj;

/*
 * Paper "dimensions": Atkinson Hyperlegible Mono 13/16 muted, in the
 * shortcut lane (which also hides cmdk's check slot).
 */
const dimensionClassName = "text-label";

function PaletteResults() {
  return (
    <>
      <CommandInput placeholder="Search assets and commands…">
        <KbdGroup>
          <Kbd>⌘</Kbd>
          <Kbd>K</Kbd>
        </KbdGroup>
      </CommandInput>
      <CommandList>
        <CommandEmpty>No assets or commands match.</CommandEmpty>
        <CommandGroup heading="Suggestions">
          <CommandItem>
            <PlusIcon />
            New sprite
            <CommandShortcut>⌘N</CommandShortcut>
          </CommandItem>
          <CommandItem>
            <ListChecksIcon />
            Check palette
            <CommandShortcut>⌘R</CommandShortcut>
          </CommandItem>
          <CommandItem>
            <DownloadIcon />
            Export sprite sheet
            <CommandShortcut>⌘E</CommandShortcut>
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Assets">
          <CommandItem>
            <ImageIcon />
            Fox Tinkerer
            <CommandShortcut className={dimensionClassName}>
              64 × 64
            </CommandShortcut>
          </CommandItem>
          <CommandItem>
            <ImageIcon />
            Ember Lantern
            <CommandShortcut className={dimensionClassName}>
              32 × 64
            </CommandShortcut>
          </CommandItem>
          <CommandItem>
            <LayoutGridIcon />
            Forge Tiles
            <CommandShortcut className={dimensionClassName}>
              16 tiles
            </CommandShortcut>
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </>
  );
}

export const Default: Story = {
  render: () => (
    <Command className="w-[480px]">
      <PaletteResults />
    </Command>
  ),
};

export const DialogResults: Story = {
  name: "Dialog · Results",
  render: () => (
    <StorySection title="Dialog · results">
      <Command className="w-[480px]">
        <PaletteResults />
      </Command>
    </StorySection>
  ),
};

export const EmptyState: Story = {
  render: () => (
    <StorySection title="Empty state">
      <Command className="w-[480px]">
        <CommandInput
          placeholder="Search assets and commands…"
          defaultValue="Iron golem"
        />
        <CommandList>
          <CommandEmpty>No assets or commands match.</CommandEmpty>
          <CommandGroup heading="Assets">
            <CommandItem>Fox Tinkerer</CommandItem>
            <CommandItem>Ember Lantern</CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </StorySection>
  ),
};

/* The palette inside its dialog, open (⌘K). */
export const Dialog: Story = {
  parameters: { docs: { story: { inline: false, iframeHeight: 560 } } },
  render: () => (
    <CommandDialog defaultOpen>
      <Command>
        <PaletteResults />
      </Command>
    </CommandDialog>
  ),
};
