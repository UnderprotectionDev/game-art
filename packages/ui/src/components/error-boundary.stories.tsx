import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";

import { ErrorBoundary } from "./error-boundary";

function Broken(): never {
  throw new Error("A part that fails");
}

const meta = {
  title: "Components/Error boundary",
  component: ErrorBoundary,
} satisfies Meta<typeof ErrorBoundary>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Failed: Story = {
  args: {
    children: <Broken />,
    fallback: <p role="alert">This part stopped working.</p>,
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("alert")).toHaveTextContent(
      "This part stopped working."
    );
  },
};

export const Working: Story = {
  args: { children: <p>All good</p>, fallback: <p role="alert">Failed</p> },
};
