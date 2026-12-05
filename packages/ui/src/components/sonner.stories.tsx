import type { Meta, StoryObj } from "@storybook/react-vite";
import { DownloadIcon } from "lucide-react";
import { useEffect } from "react";
import { toast } from "sonner";

import { Button } from "./button";
import { Toaster } from "./sonner";

/* Paper: Components · Display + feedback › Card · Sonner. */
const meta = { title: "Components/Sonner", component: Toaster } satisfies Meta<
  typeof Toaster
>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <>
      <Toaster />
      <Button
        variant="secondary"
        onClick={() => {
          toast.success("Project saved");
        }}
      >
        Show notification
      </Button>
    </>
  ),
};

/* The three Paper toasts, open and expanded without interaction. */
function PaperToasts() {
  useEffect(() => {
    toast.error("Import failed", {
      description: "ember-lantern.png lost connection",
      action: {
        label: "Retry",
        onClick: () => {
          toast.dismiss();
        },
      },
      duration: Infinity,
    });
    toast.success("Project saved", { duration: Infinity });
    toast("Export started", {
      description: "Night market · 12 assets, PNG sprite sheets",
      icon: <DownloadIcon className="size-4" strokeWidth={2.4} />,
      duration: Infinity,
    });
    return () => {
      toast.dismiss();
    };
  }, []);
  return <Toaster expand visibleToasts={3} />;
}

export const Types: Story = {
  render: () => <PaperToasts />,
};
