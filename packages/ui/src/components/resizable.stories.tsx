import type { Meta, StoryObj } from "@storybook/react-vite";
import { CheckIcon } from "lucide-react";
import type { ReactNode } from "react";
import { expect } from "storybook/test";

import { cn } from "../lib/utils";
import ember from "../storybook/assets/ember-lantern.png";
import forge from "../storybook/assets/forge-tiles.png";
import fox from "../storybook/assets/fox-tinkerer.png";
import chest from "../storybook/assets/market-chest.png";
import { StateGrid } from "../storybook/state-grid";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "./resizable";

/*
 * Paper: Components · Data + media › Card · Resizable. Editor shell
 * Library | Canvas | Inspector at 20% · 56% · 24%; the Canvas panel sits on
 * the #141414 preview surface. Panel content is story-local markup.
 */
const meta = {
  title: "Components/Resizable",
  component: ResizablePanelGroup,
} satisfies Meta;
export default meta;
type Story = StoryObj;

function PanelHeader({ children }: { children: ReactNode }) {
  return (
    <div className="border-workbench-divider bg-workbench-background text-body text-workbench-text flex h-11 shrink-0 items-center justify-between border-b px-4 leading-5 font-semibold">
      {children}
    </div>
  );
}

const assets = [
  { name: "Fox Tinkerer", sprite: fox },
  { name: "Ember Lantern", sprite: ember },
  { name: "Forge Tiles", sprite: forge },
  { name: "Market Chest", sprite: chest },
];

const inspector = [
  { label: "Animation", value: "Idle" },
  { label: "Size", value: "64 × 64", mono: true },
  { label: "Frames", value: "12 · 120 ms", mono: true },
  { label: "Palette", value: "Ember" },
];

function EditorShell() {
  return (
    <ResizablePanelGroup
      orientation="horizontal"
      className="rounded-card h-[340px]! w-[1264px] overflow-clip"
    >
      <ResizablePanel defaultSize="20%" className="bg-workbench-background">
        <PanelHeader>Library</PanelHeader>
        <div className="flex flex-col gap-0.5 p-2">
          {assets.map((asset, index) => (
            <div
              key={asset.name}
              className={cn(
                "rounded-tag text-body text-workbench-text flex h-10 shrink-0 items-center gap-[10px] px-2 leading-5 font-medium",
                index === 0 &&
                  "rounded-card bg-workbench-surface-quiet font-semibold shadow-[inset_0_0_0_2px_var(--color-workbench-selection-light)]"
              )}
            >
              <div className="rounded-tag bg-workbench-preview flex size-7 shrink-0 items-center justify-center">
                <img
                  src={asset.sprite}
                  alt=""
                  className="size-6 object-contain [image-rendering:pixelated]"
                />
              </div>
              {asset.name}
            </div>
          ))}
        </div>
      </ResizablePanel>
      <ResizableHandle withHandle />
      <ResizablePanel
        defaultSize="56%"
        className="bg-workbench-preview flex flex-col"
      >
        <PanelHeader>
          Canvas
          <span className="text-data text-workbench-faint-text font-mono leading-[18px] font-normal">
            fox_idle.png · 64 × 64 · 300%
          </span>
        </PanelHeader>
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <div className="border-workbench-divider flex size-[194px] items-center justify-center border border-dashed">
            <img
              src={fox}
              alt="Fox Tinkerer idle preview"
              className="size-48 object-contain [image-rendering:pixelated]"
              style={{
                background:
                  "repeating-conic-gradient(var(--color-canvas-checker-dark-alt) 0% 25%, var(--color-canvas-checker-dark) 0% 50%) 0 0 / 16px 16px",
              }}
            />
          </div>
        </div>
      </ResizablePanel>
      <ResizableHandle withHandle />
      <ResizablePanel defaultSize="24%" className="bg-workbench-background">
        <PanelHeader>Inspector</PanelHeader>
        <div className="flex flex-col gap-3 p-4">
          {inspector.map((row) => (
            <div
              key={row.label}
              className="flex h-6 shrink-0 items-center justify-between"
            >
              <div className="text-body text-workbench-muted-text leading-5">
                {row.label}
              </div>
              <div
                className={cn(
                  "text-workbench-text",
                  row.mono === true
                    ? "text-data font-mono leading-[18px]"
                    : "text-body leading-5 font-medium"
                )}
              >
                {row.value}
              </div>
            </div>
          ))}
          <div className="flex h-[26px] shrink-0 items-center justify-between">
            <div className="text-body text-workbench-muted-text leading-5">
              Status
            </div>
            <span className="rounded-tag bg-status-export-ready/14 text-status-export-ready inline-flex h-6 items-center pl-2">
              <CheckIcon className="size-[14px]" strokeWidth={2.25} />
              <span className="text-label px-2 leading-[18px] font-semibold">
                Export Ready
              </span>
            </span>
          </div>
        </div>
      </ResizablePanel>
    </ResizablePanelGroup>
  );
}

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const grips = canvasElement.querySelectorAll(
      "[data-slot=resizable-handle-grip]"
    );
    await expect(grips).toHaveLength(2);
    await Promise.all(
      Array.from(grips, async (grip) => {
        const style = getComputedStyle(grip);
        await expect(style.borderBottomWidth).toBe("1px");
        await expect(style.borderBottomColor).toBe("rgb(10, 10, 10)");
        await expect(style.boxShadow).toContain("rgb(41, 45, 51) 0px -2px");
      })
    );
  },
  render: () => (
    <div className="flex w-[1264px] flex-col gap-3">
      <div className="flex justify-between">
        <div className="text-label text-workbench-faint-text leading-[18px] font-semibold">
          Editor · Library | Canvas | Inspector
        </div>
        <div className="text-data text-workbench-faint-text font-mono leading-[18px]">
          20% · 56% · 24%
        </div>
      </div>
      <EditorShell />
    </div>
  ),
};

/* Handle states: rest and dragging ("pressed" pins the dragging grip). */
export const Handle: Story = {
  render: () => (
    <StateGrid states={["default", "pressed", "focus"]}>
      {() => (
        <ResizablePanelGroup
          orientation="horizontal"
          className="rounded-card bg-workbench-background h-[120px]! w-[160px]"
        >
          <ResizablePanel defaultSize="50%" />
          <ResizableHandle withHandle />
          <ResizablePanel defaultSize="50%" />
        </ResizablePanelGroup>
      )}
    </StateGrid>
  ),
};
