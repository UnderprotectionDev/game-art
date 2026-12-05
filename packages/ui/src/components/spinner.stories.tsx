import type { Meta, StoryObj } from "@storybook/react-vite";

import { StorySection } from "../storybook/state-grid";
import { Button } from "./button";
import { Spinner } from "./spinner";

/* Paper: Components · Display + feedback › Card · Spinner. */
const meta = { title: "Components/Spinner", component: Spinner } satisfies Meta<
  typeof Spinner
>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <div className="flex flex-col gap-7">
      <StorySection title="In text">
        <div className="text-data text-workbench-muted-text flex items-center gap-2 leading-5">
          <Spinner />
          Loading Revisions…
        </div>
        <div className="text-workbench-text flex items-center gap-4">
          <Spinner />
          <Spinner className="size-5" />
          <Spinner className="size-6" />
          <span className="text-label text-workbench-faint-text font-mono leading-[18px]">
            16 · 20 · 24
          </span>
        </div>
      </StorySection>
      <StorySection title="In button">
        <div className="flex items-center gap-3">
          <Button
            variant="secondary"
            className="px-4 has-[>svg:first-child]:pl-4"
          >
            <Spinner />
            Saving
          </Button>
          <Button
            variant="secondary"
            className="px-4 has-[>svg:first-child]:pl-4"
          >
            <Spinner />
            Checking palette
          </Button>
        </div>
      </StorySection>
    </div>
  ),
};
