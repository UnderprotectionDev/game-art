import type { Meta, StoryObj } from "@storybook/react-vite";
import { ChevronDownIcon, ChevronUpIcon } from "lucide-react";
import { useState } from "react";

import { StorySection } from "../storybook/state-grid";
import { Button } from "./button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "./collapsible";

/*
 * Paper: Components · Overlays + disclosure › Card · Collapsible. Collapsible
 * is an unstyled primitive; the rows, chip and trigger below are story
 * composition copied from the card. Only the trigger is raised: a 28px
 * Utility button with a chevron and a short label.
 */
const meta = {
  title: "Components/Collapsible",
  component: Collapsible,
} satisfies Meta<typeof Collapsible>;
export default meta;
type Story = StoryObj<typeof meta>;

const olderRevisions = [
  { id: "v4", file: "fox-tinkerer-v4.png", date: "Draft · Nov 18" },
  { id: "v2", file: "fox-tinkerer-v2.png", date: "Nov 08" },
  { id: "v1", file: "fox-tinkerer-v1.png", date: "Nov 03" },
];

function RevisionCollapsible({ defaultOpen }: { defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen ?? false);

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className="flex max-w-[596px] flex-col gap-2"
    >
      <div className="rounded-card bg-workbench-surface-quiet flex h-10 shrink-0 items-center gap-3 pr-2 pl-4">
        <span className="text-label text-workbench-text w-7 shrink-0 font-mono leading-[18px] font-semibold">
          v3
        </span>
        <span className="text-label text-workbench-text flex-1 font-mono leading-[18px]">
          fox-tinkerer-v3.png
        </span>
        <span className="rounded-tag bg-workbench-text/8 text-label text-workbench-muted-text flex h-6 items-center px-2 leading-4 font-semibold whitespace-pre">
          Active Revision
        </span>
        <CollapsibleTrigger
          render={
            <Button
              variant="secondary"
              size="sm"
              className="gap-[6px] pr-[10px] pl-2 leading-5 [&_svg:not([class*='size-'])]:size-4"
            />
          }
        >
          {open ? <ChevronUpIcon /> : <ChevronDownIcon />}
          {open ? "Hide" : "3 more"}
        </CollapsibleTrigger>
      </div>
      <CollapsibleContent className="flex flex-col gap-1 pl-6">
        {olderRevisions.map((revision) => (
          <div
            key={revision.id}
            className="rounded-card bg-workbench-surface-quiet flex h-9 shrink-0 items-center gap-3 px-4"
          >
            <span className="text-label text-workbench-text w-7 shrink-0 font-mono leading-[18px] font-semibold">
              {revision.id}
            </span>
            <span className="text-label text-workbench-text flex-1 font-mono leading-[18px]">
              {revision.file}
            </span>
            <span className="text-label text-workbench-faint-text w-[132px] shrink-0 text-right font-mono leading-[18px]">
              {revision.date}
            </span>
          </div>
        ))}
      </CollapsibleContent>
    </Collapsible>
  );
}

export const Default: Story = {
  render: () => <RevisionCollapsible />,
};

export const States: Story = {
  render: () => (
    <div className="flex flex-col gap-7">
      <StorySection title="Closed">
        <RevisionCollapsible />
      </StorySection>
      <StorySection title="Open">
        <RevisionCollapsible defaultOpen />
      </StorySection>
    </div>
  ),
};
