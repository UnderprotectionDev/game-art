import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useMemo } from "react";

import { StorySection } from "../storybook/state-grid";
import { Button } from "./button";
import {
  Toaster,
  ToastList,
  ToastProvider,
  ToastViewport,
  createToastManager,
  toast,
} from "./toast";

/*
 * Paper: Components · Display + feedback › Card · Sonner. Base UI toast
 * surface styled to the same Paper toast as `sonner.tsx`.
 */
const meta = { title: "Components/Toast", component: Toaster } satisfies Meta<
  typeof Toaster
>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Toaster>
      <Button
        variant="secondary"
        onClick={() => {
          toast.add({
            title: "Project saved",
            type: "success",
          });
        }}
      >
        Show toast
      </Button>
    </Toaster>
  ),
};

type ToastOptions = Parameters<ReturnType<typeof createToastManager>["add"]>[0];

/* One open toast rendered in place (not portalled) for side-by-side review. */
function StaticToast({ options }: { options: ToastOptions }) {
  const manager = useMemo(() => createToastManager(), []);
  useEffect(() => {
    manager.add({ timeout: 0, ...options });
  }, [manager, options]);
  return (
    <ToastProvider toastManager={manager}>
      <ToastViewport className="pointer-events-auto relative inset-auto mx-0 h-(--toast-frontmost-height) w-[372px] max-w-none sm:right-auto sm:left-auto sm:w-[372px]">
        <ToastList />
      </ToastViewport>
    </ToastProvider>
  );
}

const paperToasts: { label: string; options: ToastOptions }[] = [
  {
    label: "Loading",
    options: {
      title: "Export started",
      description: "Night market · 12 assets, PNG sprite sheets",
      type: "loading",
    },
  },
  { label: "Success", options: { title: "Project saved", type: "success" } },
  {
    label: "Error with action",
    options: {
      title: "Import failed",
      description: "ember-lantern.png lost connection",
      type: "error",
      actionProps: { children: "Retry" },
    },
  },
];

export const Types: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      {paperToasts.map((item) => (
        <StorySection key={item.label} title={item.label}>
          <StaticToast options={item.options} />
        </StorySection>
      ))}
    </div>
  ),
};
