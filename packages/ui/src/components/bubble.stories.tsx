import type { Meta, StoryObj } from "@storybook/react-vite";

import { Bubble, BubbleContent, BubbleGroup, BubbleReactions } from "./bubble";

/* No Paper card; colours come from Paper role tokens. */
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

export const Variants: StoryObj = {
  render: () => (
    <BubbleGroup className="w-80 gap-6">
      {(
        ["default", "secondary", "outline", "ghost", "destructive"] as const
      ).map((variant) => (
        <Bubble key={variant} variant={variant}>
          <BubbleContent>{variant}</BubbleContent>
        </Bubble>
      ))}
      <Bubble variant="secondary">
        <BubbleContent>With reactions</BubbleContent>
        <BubbleReactions>👍 2</BubbleReactions>
      </Bubble>
    </BubbleGroup>
  ),
};
