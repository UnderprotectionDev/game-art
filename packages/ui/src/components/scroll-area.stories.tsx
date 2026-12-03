import type { Meta, StoryObj } from "@storybook/react-vite";

import { ScrollArea } from "./scroll-area";

const meta = {
  title: "Components/Scroll Area",
  component: ScrollArea,
} satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <ScrollArea className="h-40 w-64 rounded border">
      <div className="grid gap-3 p-3">
        {["One", "Two", "Three", "Four", "Five", "Six", "Seven"].map((item) => (
          <div key={item}>{item}</div>
        ))}
      </div>
    </ScrollArea>
  ),
};
