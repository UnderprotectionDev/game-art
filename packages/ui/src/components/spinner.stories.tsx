import type { Meta, StoryObj } from "@storybook/react-vite";

import { Spinner } from "./spinner";

const meta = { title: "Components/Spinner", component: Spinner } satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <div className="flex items-center gap-3">
      <Spinner /> Loading...
    </div>
  ),
};
