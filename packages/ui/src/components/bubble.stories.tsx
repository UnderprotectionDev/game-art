import type { Meta, StoryObj } from "@storybook/react-vite";

import { Bubble, BubbleContent, BubbleGroup } from "./bubble";

const meta = { title: "Components/Bubble", component: Bubble } satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <BubbleGroup className="w-80">
      <Bubble>
        <BubbleContent>Hello!</BubbleContent>
      </Bubble>
      <Bubble align="end" variant="secondary">
        <BubbleContent>Good morning.</BubbleContent>
      </Bubble>
    </BubbleGroup>
  ),
};
