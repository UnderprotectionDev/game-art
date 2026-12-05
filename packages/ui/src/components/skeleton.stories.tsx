import type { Meta, StoryObj } from "@storybook/react-vite";

import { Skeleton } from "./skeleton";

/*
 * Paper: Components · Display + feedback › Card · Skeleton. Mirrors the
 * canonical asset card: 136px well with a 1px #0A0A0A edge, body padding 16,
 * 20px name bar, 18px meta bar, 24px tag reservation 10px below.
 */
const meta = {
  title: "Components/Skeleton",
  component: Skeleton,
} satisfies Meta<typeof Skeleton>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <div className="rounded-card bg-workbench-surface-quiet shadow-panel flex w-[372px] flex-col overflow-clip">
      <div className="rounded-t-card border-pixel-edge bg-workbench-preview flex h-[136px] items-center justify-center border">
        <Skeleton className="bg-workbench-background size-24" />
      </div>
      <div className="flex flex-col items-start gap-0.5 p-4">
        <Skeleton className="h-5 w-[140px]" />
        <Skeleton className="h-[18px] w-[100px]" />
        <div className="pt-2">
          <Skeleton className="h-6 w-[120px]" />
        </div>
      </div>
    </div>
  ),
};
