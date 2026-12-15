import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  BadgeCheckIcon,
  BanIcon,
  CheckIcon,
  CircleDashedIcon,
  CircleHelpIcon,
  FlagIcon,
  LoaderCircleIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { expect, within } from "storybook/test";

import { StorySection } from "../storybook/state-grid";
import { Badge } from "./badge";
import { Button } from "./button";

/*
 * Paper: Components · Display + feedback › Card · Badge, Components ·
 * Foundations + actions › Status recipe, Components · Extra primitives ›
 * Card · Badge overflow.
 */
const meta = {
  title: "Components/Badge",
  component: Badge,
  args: { children: "Draft" },
} satisfies Meta<typeof Badge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Variants: Story = {
  render: () => (
    <div className="flex flex-wrap gap-12">
      <StorySection title="Variants">
        <div className="flex items-center gap-2">
          <Badge>Draft</Badge>
          <Badge>Active Revision</Badge>
        </div>
      </StorySection>
      <StorySection title="Meta">
        <div className="flex items-center gap-2">
          <Badge variant="meta">64 × 64</Badge>
          <Badge variant="meta">PNG</Badge>
          <Badge variant="count">+3</Badge>
        </div>
      </StorySection>
      <StorySection title="Outline · Card tags">
        <div className="flex items-center gap-[6px]">
          <Badge>
            <BadgeCheckIcon />
            Revision active
          </Badge>
          <Badge variant="outline">Exported · E-02</Badge>
        </div>
      </StorySection>
    </div>
  ),
};

/* Paper Card · Badge › Status row. */
export const Status: Story = {
  render: () => (
    <StorySection title="Status">
      <div className="rounded-card bg-workbench-surface-quiet shadow-panel flex flex-wrap items-center gap-3 px-4 py-[14px]">
        <Badge variant="export-ready">
          <CheckIcon />
          Export Ready
        </Badge>
        <Badge variant="warning">
          <TriangleAlertIcon />2 missing
        </Badge>
        <Badge variant="blocked">
          <BanIcon />
          Blocked
        </Badge>
        <Badge variant="not-assessed">
          <CircleHelpIcon />
          Not Assessed
        </Badge>
        <Badge variant="ready-with-waivers">
          <FlagIcon />
          Ready with Waivers
        </Badge>
        <Badge variant="processing">
          <LoaderCircleIcon />
          Processing
        </Badge>
        <Badge variant="success">
          <CheckIcon />
          Signed in
        </Badge>
        <Badge variant="info">
          <CheckIcon />
          Verify on first job
        </Badge>
      </div>
    </StorySection>
  ),
};

/* Paper Foundations + actions › Status recipe row. */
export const StatusRecipe: Story = {
  render: () => (
    <div className="rounded-card bg-workbench-surface-quiet shadow-panel flex flex-wrap items-center gap-4 px-5 py-4">
      <div className="text-data text-workbench-text w-[126px] shrink-0 leading-5 font-semibold">
        Status tags
      </div>
      <Badge variant="export-ready">
        <CheckIcon />
        Export Ready
      </Badge>
      <Badge variant="ready-with-waivers">
        <FlagIcon />
        Ready with Waivers
      </Badge>
      <Badge variant="not-assessed">
        <CircleHelpIcon />
        Not Assessed
      </Badge>
      <Badge variant="blocked">
        <BanIcon />
        Blocked
      </Badge>
      <Badge variant="working-draft">
        <CircleDashedIcon />
        Working Draft
      </Badge>
      <Badge variant="warning">
        <TriangleAlertIcon />2 missing
      </Badge>
      <div className="text-label text-workbench-muted-text leading-[18px]">
        Aggregate warning, not a readiness status
      </div>
    </div>
  ),
};

/*
 * Paper Extra primitives › Card · Badge overflow. Tags are Badge chips; +N
 * is its own raised Utility button (28 face, 44 × 44 hit area) whose
 * accessible name lists the hidden tags.
 */
function OverflowButton({ count, hidden }: { count: number; hidden: string }) {
  return (
    <Button
      variant="secondary"
      size="sm"
      aria-label={`${count} more tags: ${hidden}`}
      className="min-w-10 px-2 font-mono leading-4"
    >
      +{count}
    </Button>
  );
}

export const Overflow: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const button = canvas.getByRole("button", {
      name: "3 more tags: Attack, Idle, Run",
    });
    const rect = button.getBoundingClientRect();
    await expect(getComputedStyle(button, "::before").height).toBe("44px");
    await expect(getComputedStyle(button, "::before").width).toBe("44px");
    await expect(
      document.elementFromPoint(
        rect.x + rect.width / 2,
        rect.y + rect.height / 2 - 21
      )
    ).toBe(button);
  },
  render: () => (
    <div className="flex w-[373px] flex-col gap-4">
      <div className="flex min-h-11 items-center gap-2">
        <Badge>Character</Badge>
        <Badge>Walk</Badge>
        <Badge>8 dir</Badge>
        <OverflowButton count={3} hidden="Attack, Idle, Run" />
      </div>
      <div className="text-action-compact leading-doc-body text-workbench-muted-text">
        +3 is its own button; its accessible name lists the hidden tags: Attack,
        Idle, Run.
      </div>
      <div className="bg-workbench-divider h-px" />
      <div className="flex min-h-11 items-center gap-2">
        <Badge>Character</Badge>
        <OverflowButton
          count={6}
          hidden="Walk, 8 dir, Attack, Idle, Run, Jump"
        />
        <div className="text-data text-workbench-faint-text leading-5">
          Narrow lane
        </div>
      </div>
    </div>
  ),
};
