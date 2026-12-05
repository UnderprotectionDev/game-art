import type { Meta, StoryObj } from "@storybook/react-vite";
import { ArrowLeftRightIcon, DownloadIcon } from "lucide-react";

import { Button } from "./button";
import { Kbd, KbdGroup } from "./kbd";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "./tooltip";

/* Paper: Components · Display + feedback › Card · Tooltip. */
const meta = { title: "Components/Tooltip", component: Tooltip } satisfies Meta<
  typeof Tooltip
>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <TooltipProvider>
      <div className="pt-16">
        <Tooltip>
          <TooltipTrigger
            render={
              <Button variant="secondary" size="icon" aria-label="Compare" />
            }
          >
            <ArrowLeftRightIcon />
          </TooltipTrigger>
          <TooltipContent>Compare</TooltipContent>
        </Tooltip>
      </div>
    </TooltipProvider>
  ),
};

/*
 * Both Paper frames, open without interaction: hover with a shortcut, and
 * keyboard focus (the trigger shows the Paper focus ring).
 */
export const Open: Story = {
  render: () => (
    <TooltipProvider>
      <div className="flex items-end gap-[220px] px-24 pt-16">
        <Tooltip open>
          <TooltipTrigger
            render={
              <Button
                variant="secondary"
                size="icon"
                aria-label="Export sprite sheet"
              />
            }
          >
            <DownloadIcon className="size-4" />
          </TooltipTrigger>
          <TooltipContent>
            Export sprite sheet
            <KbdGroup>
              <Kbd>⌘</Kbd>
              <Kbd>E</Kbd>
            </KbdGroup>
          </TooltipContent>
        </Tooltip>
        <Tooltip open>
          <span data-preview-state="focus">
            <TooltipTrigger
              render={
                <Button variant="secondary" size="icon" aria-label="Compare" />
              }
            >
              <ArrowLeftRightIcon className="size-4" />
            </TooltipTrigger>
          </span>
          <TooltipContent>Compare</TooltipContent>
        </Tooltip>
      </div>
    </TooltipProvider>
  ),
};
