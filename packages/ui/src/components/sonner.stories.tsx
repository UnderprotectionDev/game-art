import type { Meta, StoryObj } from "@storybook/react-vite";
import { toast } from "sonner";

import { Button } from "./button";
import { Toaster } from "./sonner";

const meta = { title: "Components/Sonner", component: Toaster } satisfies Meta;
export default meta;
export const Default: StoryObj = {
  render: () => (
    <>
      <Toaster />
      <Button
        onClick={() => {
          toast.success("Saved successfully");
        }}
      >
        Show notification
      </Button>
    </>
  ),
};
