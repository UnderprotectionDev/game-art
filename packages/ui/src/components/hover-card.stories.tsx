import type { Meta, StoryObj } from "@storybook/react-vite";

import { HoverCard, HoverCardContent, HoverCardTrigger } from "./hover-card";

const meta = {
  title: "Components/Hover Card",
  component: HoverCard,
} satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <HoverCard>
      <HoverCardTrigger>Hover here</HoverCardTrigger>
      <HoverCardContent>
        <p className="font-medium">Preview</p>
        <p className="text-muted-foreground text-sm">Additional information.</p>
      </HoverCardContent>
    </HoverCard>
  ),
};
