import type { Meta, StoryObj } from "@storybook/react-vite";
import { SearchIcon } from "lucide-react";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxSeparator,
  ComboboxStatus,
  useComboboxFilteredItems,
} from "./combobox";
import { InputGroupAddon } from "./input-group";

/*
 * Paper: Components · Forms + inputs › Card · Combobox. Match highlighting,
 * sizes and the result count are story markup copied from the card.
 */
const meta = {
  title: "Components/Combobox",
  component: Combobox,
} satisfies Meta;
export default meta;
type Story = StoryObj;

interface Asset {
  value: string;
  label: string;
  size: string;
}

const assets: Asset[] = [
  { value: "fox", label: "Fox Tinkerer", size: "64 × 64" },
  { value: "forge", label: "Forge Tiles", size: "32 × 32" },
  { value: "fountain", label: "Night market fountain", size: "64 × 64" },
  { value: "lantern-post", label: "Lantern post", size: "32 × 32" },
  // Nonmatching fixtures make the Paper example's 3 of 14 count real.
  { value: "ember", label: "Ember Lantern", size: "32 × 64" },
  { value: "golem", label: "Iron Golem", size: "64 × 64" },
  { value: "market", label: "Night Market", size: "64 × 64" },
  { value: "brick", label: "Brick wall", size: "32 × 32" },
  { value: "chest", label: "Treasure chest", size: "32 × 32" },
  { value: "sword", label: "Iron sword", size: "32 × 32" },
  { value: "shield", label: "Wooden shield", size: "32 × 32" },
  { value: "gate", label: "Stone gate", size: "64 × 64" },
  { value: "barrel", label: "Wooden barrel", size: "32 × 32" },
  { value: "crystal", label: "Crystal shard", size: "32 × 32" },
];

function Highlight({ text, query }: { text: string; query: string }) {
  const index = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (index < 0) {
    return text;
  }
  return (
    <>
      {text.slice(0, index)}
      <span className="font-bold">
        {text.slice(index, index + query.length)}
      </span>
      {text.slice(index + query.length)}
    </>
  );
}

function FilterStatus({ query }: { query: string }) {
  const matches = useComboboxFilteredItems<Asset>();
  if (!query || matches.length === 0) {
    return null;
  }
  return (
    <>
      <ComboboxSeparator />
      <ComboboxStatus>
        {matches.length} of {assets.length} assets
      </ComboboxStatus>
    </>
  );
}

function AssetCombobox({
  defaultInputValue,
  defaultValue,
  open,
}: {
  defaultInputValue?: string;
  defaultValue?: Asset;
  open?: boolean;
}) {
  const [query, setQuery] = useState(defaultInputValue ?? "");
  return (
    <Combobox
      items={assets}
      defaultInputValue={defaultInputValue}
      onInputValueChange={setQuery}
      autoHighlight
      defaultValue={defaultValue}
      defaultOpen={open}
      itemToStringLabel={(item: Asset) => item.label}
    >
      <ComboboxInput
        placeholder="Search assets"
        aria-label="Base asset"
        showTrigger={false}
        showClear
        className="w-full"
      >
        <InputGroupAddon align="inline-start">
          <SearchIcon />
        </InputGroupAddon>
      </ComboboxInput>
      <ComboboxContent>
        <ComboboxEmpty>
          <span>No assets match “{query}”</span>
          <span className="text-label text-workbench-faint-text leading-[18px]">
            Check the spelling or search all projects.
          </span>
        </ComboboxEmpty>
        <ComboboxList>
          {(item: Asset) => (
            <ComboboxItem key={item.value} value={item}>
              <span className="flex-1">
                <Highlight text={item.label} query={query} />
              </span>
              <span className="text-label text-workbench-faint-text group-data-highlighted/combobox-item:text-workbench-muted-text font-mono leading-4 font-normal">
                {item.size}
              </span>
            </ComboboxItem>
          )}
        </ComboboxList>
        <FilterStatus query={query} />
      </ComboboxContent>
    </Combobox>
  );
}

export const Default: Story = {
  render: () => (
    <div className="w-[372px]">
      <AssetCombobox />
    </div>
  ),
};

/* Card "Base asset": typed "fo", Fox Tinkerer selected, list open. */
export const Open: Story = {
  play: async ({ canvasElement }) => {
    const popup = within(canvasElement.ownerDocument.body);
    const first = await popup.findByRole("option", { name: /Fox Tinkerer/u });
    await userEvent.hover(first);
    await expect(first).toHaveAttribute("data-highlighted");
    await expect(await popup.findByRole("status")).toHaveTextContent(
      "3 of 14 assets"
    );
  },
  render: () => (
    <div className="flex w-[372px] flex-col gap-2 pb-[200px]">
      <div className="text-data text-workbench-text leading-5 font-medium">
        Base asset
      </div>
      <AssetCombobox defaultInputValue="fo" defaultValue={assets[0]} open />
    </div>
  ),
};

/* Card "No results": typed "lantrn". */
export const NoResults: Story = {
  render: () => (
    <div className="flex w-[372px] flex-col gap-2 pb-[120px]">
      <AssetCombobox defaultInputValue="lantrn" open />
    </div>
  ),
};
