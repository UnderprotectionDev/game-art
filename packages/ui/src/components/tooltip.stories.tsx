import type { Meta, StoryObj } from "@storybook/react-vite";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "./tooltip";

const meta = { title: "Components/Tooltip", component: Tooltip } satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger>Hover or focus</TooltipTrigger>
        <TooltipContent>Example tooltip</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  ),
};
