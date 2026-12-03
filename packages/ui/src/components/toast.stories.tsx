import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "./button";
import { Toaster, toast } from "./toast";

const meta = { title: "Components/Toast", component: Toaster } satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <Toaster>
      <Button
        onClick={() => {
          toast.add({
            title: "Saved",
            description: "Example notification",
            type: "success",
          });
        }}
      >
        Show toast
      </Button>
    </Toaster>
  ),
};
