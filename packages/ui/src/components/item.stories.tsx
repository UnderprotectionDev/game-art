import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "./button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "./item";

const meta = { title: "Components/Item", component: Item } satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <Item variant="outline" className="w-80">
      <ItemContent>
        <ItemTitle>Example item</ItemTitle>
        <ItemDescription>Supporting details.</ItemDescription>
      </ItemContent>
      <ItemActions>
        <Button size="sm">Open</Button>
      </ItemActions>
    </Item>
  ),
};
