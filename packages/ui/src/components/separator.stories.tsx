import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Grid3x3Icon,
  Redo2Icon,
  Undo2Icon,
  ZoomInIcon,
  ZoomOutIcon,
} from "lucide-react";

import { StorySection } from "../storybook/state-grid";
import { Separator } from "./separator";

/* Paper: Components · Display + feedback › Card · Separator. */
const meta = {
  title: "Components/Separator",
  component: Separator,
} satisfies Meta<typeof Separator>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <div className="flex w-[324px] flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <div className="text-data text-workbench-text leading-5 font-semibold">
          Fox Tinkerer
        </div>
        <div className="text-label text-workbench-muted-text leading-[18px]">
          Active Revision · R4
        </div>
      </div>
      <Separator />
      <div className="text-data text-workbench-text flex h-5 items-center gap-3 leading-5">
        Idle
        <Separator orientation="vertical" className="h-4 self-auto" />
        Walk
        <Separator orientation="vertical" className="h-4 self-auto" />
        Attack
      </div>
    </div>
  ),
};

/*
 * Paper "VERTICAL · TOOLBAR": on the #141414 toolbar well the divider uses
 * #555555 (border-strong) at 20px. Toolbar slots are drawn placeholders.
 */
function Slot({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-control text-workbench-text flex size-8 shrink-0 items-center justify-center [&_svg]:size-4">
      {children}
    </span>
  );
}

export const Vertical: Story = {
  render: () => (
    <StorySection title="Vertical · toolbar">
      <div className="rounded-card bg-workbench-preview flex w-fit items-center gap-1 p-1 shadow-[inset_0_0_0_1px_var(--color-pixel-edge)]">
        <Slot>
          <Undo2Icon />
        </Slot>
        <Slot>
          <Redo2Icon className="text-workbench-faint-text" />
        </Slot>
        <Separator
          orientation="vertical"
          className="bg-workbench-border-strong h-5 self-auto"
        />
        <Slot>
          <ZoomOutIcon />
        </Slot>
        <span className="text-label text-workbench-text flex w-[52px] shrink-0 justify-center font-mono leading-[18px]">
          400%
        </span>
        <Slot>
          <ZoomInIcon />
        </Slot>
        <Separator
          orientation="vertical"
          className="bg-workbench-border-strong h-5 self-auto"
        />
        <span className="rounded-control border-pixel-edge bg-workbench-nav text-workbench-nav-ink shadow-raised-nav flex size-8 shrink-0 items-center justify-center border pb-0.5 [&_svg]:size-4">
          <Grid3x3Icon />
        </span>
      </div>
    </StorySection>
  ),
};
