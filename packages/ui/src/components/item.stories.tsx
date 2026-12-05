import type { Meta, StoryObj } from "@storybook/react-vite";
import { ChevronRightIcon, FlameIcon, Grid2x2Icon } from "lucide-react";
import { Fragment } from "react";

import fox from "../storybook/assets/fox-tinkerer.png";
import { StorySection } from "../storybook/state-grid";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from "./item";

/* Paper: Components · Display + feedback › Card · Item. */
const meta = { title: "Components/Item", component: Item } satisfies Meta<
  typeof Item
>;
export default meta;
type Story = StoryObj<typeof meta>;

const rows = [
  {
    title: "Fox Tinkerer",
    kind: "Character",
    size: "64 × 64",
    icon: Grid2x2Icon,
    sprite: fox,
  },
  {
    title: "Ember Lantern",
    kind: "Prop",
    size: "32 × 32",
    icon: FlameIcon,
    sprite: undefined,
    selected: true,
  },
  {
    title: "Forge Tiles",
    kind: "Tileset",
    size: "16 × 16",
    icon: Grid2x2Icon,
    sprite: undefined,
  },
];

export const Default: Story = {
  render: () => (
    <Item variant="muted" className="w-[372px]">
      <ItemMedia variant="image">
        <img src={fox} alt="" />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>Fox Tinkerer</ItemTitle>
        <ItemDescription>
          Character · <span className="font-mono">64 × 64</span>
        </ItemDescription>
      </ItemContent>
      <ItemActions className="size-8 justify-center">
        <ChevronRightIcon className="text-workbench-muted-text size-4" />
      </ItemActions>
    </Item>
  ),
};

/* Paper "ITEM GROUP": default rows and a selected row. */
export const Group: Story = {
  render: () => (
    <StorySection title="Item group">
      <ItemGroup className="w-[372px]">
        {rows.map((row, index) => (
          <Fragment key={row.title}>
            {index > 0 && <ItemSeparator />}
            <Item
              render={<li />}
              data-selected={row.selected === true ? "true" : undefined}
            >
              <ItemMedia variant={row.sprite === undefined ? "icon" : "image"}>
                {row.sprite === undefined ? (
                  <row.icon />
                ) : (
                  <img src={row.sprite} alt="" />
                )}
              </ItemMedia>
              <ItemContent>
                <ItemTitle>{row.title}</ItemTitle>
                <ItemDescription>
                  {row.kind} · <span className="font-mono">{row.size}</span>
                </ItemDescription>
              </ItemContent>
              <ItemActions className="size-8 justify-center">
                <ChevronRightIcon
                  className={
                    row.selected === true
                      ? "text-workbench-text size-4"
                      : "text-workbench-muted-text size-4"
                  }
                />
              </ItemActions>
            </Item>
          </Fragment>
        ))}
      </ItemGroup>
    </StorySection>
  ),
};
