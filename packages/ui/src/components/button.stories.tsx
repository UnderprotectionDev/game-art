import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  DownloadIcon,
  EllipsisIcon,
  InfoIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react";
import { expect, within } from "storybook/test";

import { StateGrid, StorySection } from "../storybook/state-grid";
import { Button } from "./button";
import { Spinner } from "./spinner";

/*
 * Paper: Components · Foundations + actions › Card · Button and
 * Components · Button states (Primary action, Secondary, Quiet, Danger).
 */
const meta = {
  title: "Components/Button",
  component: Button,
  args: { children: "Button" },
} satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Variants: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await Promise.all(
      ["New project", "Compare", "Import PNG", "Edit locally", "Delete"].map(
        async (name) => {
          const face = getComputedStyle(canvas.getByRole("button", { name }));
          await expect(face.borderTopWidth).toBe("1px");
          await expect(face.borderTopColor).toBe("rgb(10, 10, 10)");
          await expect(face.borderRadius).toBe("7px");
          await expect(face.boxShadow).toContain("0px -2px");
        }
      )
    );
    await Promise.all(
      ["Dismiss", "View all assets"].map(async (name) => {
        await expect(
          getComputedStyle(canvas.getByRole("button", { name })).borderTopWidth
        ).toBe("0px");
      })
    );
  },
  render: () => (
    <StorySection title="Variants">
      <div className="flex flex-wrap items-center gap-2">
        <Button>New project</Button>
        <Button variant="secondary">
          <DownloadIcon />
          Export
        </Button>
        <Button variant="secondary">Compare</Button>
        <Button variant="secondary">Cancel</Button>
        <Button variant="quiet">
          <UploadIcon />
          Import PNG
        </Button>
        <Button variant="quiet">Edit locally</Button>
        <Button variant="quiet" className="text-workbench-danger-soft">
          Reject
        </Button>
        <Button variant="ghost">Dismiss</Button>
        <Button variant="destructive">
          <Trash2Icon />
          Delete
        </Button>
        <Button variant="link">View all assets</Button>
      </div>
    </StorySection>
  ),
};

export const Sizes: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const controls = [
      ...canvas.getAllByRole("button", { name: "More" }),
      canvas.getByRole("button", { name: "Small button" }),
      canvas.getByRole("button", { name: "Compact" }),
    ];
    await Promise.all(
      controls.map(async (control) => {
        const rect = control.getBoundingClientRect();
        await expect(getComputedStyle(control, "::before").height).toBe("44px");
        await expect(
          Number(getComputedStyle(control, "::before").width.replace("px", ""))
        ).toBeGreaterThanOrEqual(44);
        // Probe inside the 44px hit region, outside the painted face.
        await expect(
          document.elementFromPoint(
            rect.x + rect.width / 2,
            rect.y + rect.height / 2 - 21
          )
        ).toBe(control);
      })
    );
  },
  render: () => (
    <StorySection title="Sizes · small 28 · compact 36 · standard 44 · icon 36 × 36">
      <div className="flex flex-wrap items-center gap-4">
        <Button variant="secondary" size="icon-sm" aria-label="More">
          <EllipsisIcon />
        </Button>
        <Button variant="secondary" size="sm">
          Small button
        </Button>
        <Button variant="secondary" size="compact">
          Compact
        </Button>
        <Button variant="secondary">Standard</Button>
        <Button variant="secondary" size="icon" aria-label="More">
          <EllipsisIcon />
        </Button>
      </div>
    </StorySection>
  ),
};

const roles = [
  { variant: "default", label: "Create", title: "Primary action" },
  { variant: "secondary", label: "Open", title: "Secondary (Utility)" },
  { variant: "quiet", label: "Edit locally", title: "Quiet" },
  { variant: "destructive", label: "Delete", title: "Danger" },
] as const;

export const States: Story = {
  play: async ({ canvasElement }) => {
    await Promise.all(
      [...canvasElement.querySelectorAll("button:disabled")].map(
        async (control) => {
          await expect(getComputedStyle(control).paddingBottom).toBe("0px");
        }
      )
    );
  },
  render: () => (
    <div className="flex flex-col gap-8">
      {roles.map((role) => (
        <StorySection key={role.variant} title={role.title}>
          <StateGrid>
            {(state) => (
              <Button
                variant={role.variant}
                disabled={state === "disabled"}
                className="w-[120px]"
              >
                {role.label}
              </Button>
            )}
          </StateGrid>
        </StorySection>
      ))}
    </div>
  ),
};

export const PendingAndDisabledReason: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-4">
      <Button>
        <Spinner />
        Exporting…
      </Button>
      <Button disabled aria-describedby="button-disabled-reason">
        Disabled
      </Button>
      <span
        id="button-disabled-reason"
        className="text-caption text-workbench-muted-text flex items-center gap-1.5 leading-4"
      >
        <InfoIcon className="size-3.5" />
        Codex is offline · local tools still work
      </span>
    </div>
  ),
};
