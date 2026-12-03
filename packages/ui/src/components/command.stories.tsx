import type { Meta, StoryObj } from "@storybook/react-vite";

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "./command";

const meta = { title: "Components/Command", component: Command } satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <Command className="w-72 rounded-lg border">
      <CommandInput placeholder="Search" />
      <CommandList>
        <CommandEmpty>No results.</CommandEmpty>
        <CommandGroup heading="Suggestions">
          <CommandItem>Open</CommandItem>
          <CommandItem>Save</CommandItem>
        </CommandGroup>
      </CommandList>
    </Command>
  ),
};
