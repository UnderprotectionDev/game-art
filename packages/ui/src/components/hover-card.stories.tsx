import type { Meta, StoryObj } from "@storybook/react-vite";
import { CalendarIcon } from "lucide-react";

import { HoverCard, HoverCardContent, HoverCardTrigger } from "./hover-card";

/*
 * Paper: Components · Overlays + disclosure › Card · Hover Card (Parked).
 * `Default` renders open. The avatar and text are story composition copied
 * from the card (neutral #50545B avatar, 36 × 36, radius 8).
 */
const meta = {
  title: "Components/Hover Card",
  component: HoverCard,
  parameters: { docs: { story: { inline: false, iframeHeight: 300 } } },
} satisfies Meta<typeof HoverCard>;
export default meta;
type Story = StoryObj<typeof meta>;

function RevisionHoverCard({ defaultOpen }: { defaultOpen?: boolean }) {
  return (
    <div className="min-h-[240px]">
      <HoverCard defaultOpen={defaultOpen}>
        <HoverCardTrigger
          href="#"
          className="text-action-compact leading-doc-body text-workbench-muted-text inline-flex h-9 items-center"
        >
          Revision v3 approved · 2 days ago
        </HoverCardTrigger>
        <HoverCardContent>
          <div className="rounded-card bg-workbench-utility text-caption text-workbench-text flex size-9 shrink-0 items-center justify-center leading-5 font-bold">
            RV
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-[6px]">
            <div className="flex flex-col gap-1">
              <div className="text-data text-workbench-text leading-5 font-semibold">
                Rowan Vale
              </div>
              <div className="text-label text-workbench-muted-text font-mono leading-[18px]">
                @tinkerer
              </div>
            </div>
            <p className="text-data text-workbench-muted-text leading-5">
              Pixel artist. Keeps the Fox Tinkerer canon and the Night market
              tile set.
            </p>
            <div className="text-label text-workbench-muted-text flex items-center gap-2 pt-0.5 leading-[18px]">
              <CalendarIcon className="text-workbench-faint-text size-4" />
              Joined March 2025
            </div>
          </div>
        </HoverCardContent>
      </HoverCard>
    </div>
  );
}

export const Default: Story = {
  render: () => <RevisionHoverCard defaultOpen />,
};

export const Interactive: Story = {
  render: () => <RevisionHoverCard />,
};
