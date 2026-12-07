import type { Meta, StoryObj } from "@storybook/react-vite";
import { Redo2Icon, RotateCcwIcon, Undo2Icon } from "lucide-react";
import { expect, within } from "storybook/test";

import { StorySection } from "../storybook/state-grid";
import { Button } from "./button";
import { ButtonGroup, ButtonGroupSeparator } from "./button-group";

/*
 * Paper: Components · Forms + inputs › Card · Button Group › Joined ·
 * Secondary. The Forge split button on the same card is a domain component
 * and is not part of ui/button-group.
 */
const meta = {
  title: "Components/Button Group",
  component: ButtonGroup,
} satisfies Meta;
export default meta;
type Story = StoryObj;

function Joined({ resetDisabled = true }: { resetDisabled?: boolean }) {
  return (
    <ButtonGroup aria-label="History">
      <Button variant="secondary" size="compact">
        <Undo2Icon />
        Undo
      </Button>
      <ButtonGroupSeparator />
      <Button variant="secondary" size="compact">
        <Redo2Icon />
        Redo
      </Button>
      <ButtonGroupSeparator />
      <Button variant="secondary" size="compact" disabled={resetDisabled}>
        <RotateCcwIcon />
        Reset
      </Button>
    </ButtonGroup>
  );
}

export const Default: Story = {
  render: () => <Joined resetDisabled={false} />,
};

export const JoinedSecondary: Story = {
  name: "Joined · Secondary",
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const first = getComputedStyle(
      canvas.getByRole("button", { name: "Undo" })
    );
    const last = getComputedStyle(
      canvas.getByRole("button", { name: "Reset" })
    );
    await expect(first.borderTopLeftRadius).toBe("7px");
    await expect(first.borderRightWidth).toBe("0px");
    await expect(last.borderLeftWidth).toBe("0px");
    await expect(last.borderTopRightRadius).toBe("7px");
    await Promise.all(
      canvas.getAllByRole("separator").map(async (line) => {
        await expect(getComputedStyle(line).width).toBe("1px");
      })
    );
  },
  render: () => (
    <StorySection title="Joined · Secondary">
      <Joined />
      <div className="text-label text-workbench-muted-text leading-[18px]">
        Reset is disabled until the frame has edits.
      </div>
    </StorySection>
  ),
};
