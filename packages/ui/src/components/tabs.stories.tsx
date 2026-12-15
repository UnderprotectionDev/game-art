import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { StateGrid, StorySection } from "../storybook/state-grid";
import {
  ScrollableTabsList,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "./tabs";

/*
 * Paper: Components · Navigation + menus › Card · Tabs (sections LINE and
 * DEFAULT) and Components · Extra primitives › Card · Tabs counter, Card ·
 * Tabs vertical, Card · Scrollable tabs.
 * Variant mapping: Paper page tabs (location recipe) = `line`; Paper view
 * switcher (recessed list with the nav chip) = `default`.
 */
const meta = { title: "Components/Tabs", component: Tabs } satisfies Meta;
export default meta;
type Story = StoryObj;

const docTextClassName =
  "font-sans text-action-compact leading-doc-body text-workbench-muted-text";

/*
 * Card · Tabs: the count is plain Atkinson Hyperlegible Mono 13/18, faint,
 * muted on the current tab (nav ink muted on the view-switcher chip).
 */
function Count({ children }: { children: ReactNode }) {
  return (
    <span className="text-label text-workbench-faint-text group-data-[active]/tabs-trigger:text-workbench-muted-text group-data-[variant=default]/tabs-list:group-data-[active]/tabs-trigger:text-workbench-nav-ink-muted font-mono leading-[18px]">
      {children}
    </span>
  );
}

/*
 * Card · Tabs counter: the count is a flat 22px chip (8% text tint, radius
 * 4, min width 32) in Atkinson Hyperlegible Mono 13/16.
 */
function CountChip({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-tag bg-workbench-text/8 text-label text-workbench-faint-text group-data-[active]/tabs-trigger:text-workbench-muted-text flex h-[22px] min-w-8 items-center justify-center font-mono leading-4">
      {children}
    </span>
  );
}

export const Default: Story = {
  render: () => (
    <Tabs defaultValue="revisions">
      <TabsList variant="line">
        <TabsTrigger value="overview">Overview</TabsTrigger>
        <TabsTrigger value="revisions">Revisions</TabsTrigger>
        <TabsTrigger value="animations">Animations</TabsTrigger>
      </TabsList>
      <TabsContent value="revisions" className={docTextClassName}>
        Fox Tinkerer has 4 Revisions. v3 is the Active Revision.
      </TabsContent>
    </Tabs>
  ),
};

export const Line: Story = {
  render: () => (
    <StorySection title="Line">
      <Tabs defaultValue="revisions" className="gap-3">
        <TabsList variant="line">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="revisions" aria-label="Revisions, 4">
            Revisions<Count>4</Count>
          </TabsTrigger>
          <TabsTrigger value="animations" aria-label="Animations, 3">
            Animations<Count>3</Count>
          </TabsTrigger>
          <TabsTrigger value="lineage" aria-label="Lineage, 12">
            Lineage<Count>12</Count>
          </TabsTrigger>
          <TabsTrigger value="export" disabled>
            Export
          </TabsTrigger>
        </TabsList>
        <TabsContent value="revisions" className={docTextClassName}>
          Fox Tinkerer has 4 Revisions. v3 is the Active Revision.
        </TabsContent>
      </Tabs>
    </StorySection>
  ),
  play: async ({ canvasElement }) => {
    // Line tabs sit on the page: no strip box behind the triggers.
    const list = within(canvasElement).getByRole("tablist");
    await expect(getComputedStyle(list).backgroundColor).toBe(
      "rgba(0, 0, 0, 0)"
    );
  },
};

export const ViewSwitcher: Story = {
  name: "Default (view switcher)",
  render: () => (
    <StorySection title="Default">
      <Tabs defaultValue="animations">
        <TabsList>
          <TabsTrigger value="animations" aria-label="Animations, 3">
            Animations<Count>3</Count>
          </TabsTrigger>
          <TabsTrigger value="revisions" aria-label="Revisions, 4">
            Revisions<Count>4</Count>
          </TabsTrigger>
          <TabsTrigger value="palettes" aria-label="Palettes, 2">
            Palettes<Count>2</Count>
          </TabsTrigger>
        </TabsList>
      </Tabs>
    </StorySection>
  ),
};

export const Counter: Story = {
  name: "Tabs counter",
  render: () => (
    <StorySection title="Tabs counter">
      <div className="flex flex-col gap-5">
        <Tabs defaultValue="revisions" className="gap-5">
          <TabsList variant="line">
            <TabsTrigger value="revisions" aria-label="Revisions, 4">
              Revisions<CountChip>4</CountChip>
            </TabsTrigger>
            <TabsTrigger value="files" aria-label="Files, 12">
              Files<CountChip>12</CountChip>
            </TabsTrigger>
            <TabsTrigger value="comments" aria-label="Comments, 0">
              Comments<CountChip>0</CountChip>
            </TabsTrigger>
          </TabsList>
          <p className={docTextClassName}>
            Left and Right move between tabs. Accessible name reads
            &quot;Revisions, 4&quot;.
          </p>
        </Tabs>
        <div className="bg-workbench-divider h-px" />
        <Tabs defaultValue={null} className="gap-5">
          <TabsList variant="line">
            <TabsTrigger value="reviews" aria-label="Reviews, more than 99">
              Reviews<CountChip>99+</CountChip>
            </TabsTrigger>
          </TabsList>
          <p className={docTextClassName}>
            Counts above 99 read 99+ in the same minimum 32 px box. Accessible
            name reads &quot;Reviews, more than 99&quot;.
          </p>
        </Tabs>
      </div>
    </StorySection>
  ),
};

export const Vertical: Story = {
  name: "Tabs vertical",
  render: () => (
    <StorySection title="Tabs vertical">
      <Tabs defaultValue="general" orientation="vertical" className="w-[560px]">
        <TabsList variant="line">
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="export-defaults">Export defaults</TabsTrigger>
          <TabsTrigger value="ai-connection">AI connection</TabsTrigger>
        </TabsList>
        <TabsContent
          value="general"
          className="rounded-card bg-workbench-background shadow-panel flex flex-col gap-2 p-5"
        >
          <span className="text-subhead leading-doc-body text-workbench-text font-sans font-semibold">
            General
          </span>
          <span className={docTextClassName}>
            Project folder, default target size and the palette new Candidates
            start from.
          </span>
        </TabsContent>
      </Tabs>
    </StorySection>
  ),
};

export const VerticalInteraction: Story = {
  render: Vertical.render,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("tablist")).toHaveAttribute(
      "aria-orientation",
      "vertical"
    );
    await userEvent.click(canvas.getByRole("tab", { name: "General" }));
    await userEvent.keyboard("{ArrowDown}");
    await expect(
      canvas.getByRole("tab", { name: "Export defaults" })
    ).toHaveFocus();
    const active = getComputedStyle(
      canvas.getByRole("tab", { name: "General" })
    );
    await expect(active.borderTopWidth).toBe("1px");
    await expect(active.borderTopColor).toBe("rgb(10, 10, 10)");
    await expect(active.boxShadow).toContain("rgb(41, 45, 51) 0px -2px");
  },
};

/* Card · Scrollable tabs: real overflow and keyboard selection. */
export const Scrollable: Story = {
  name: "Scrollable tabs",
  render: () => (
    <StorySection title="Scrollable tabs">
      <Tabs defaultValue="ember-lantern" className="w-[480px] gap-4">
        <ScrollableTabsList>
          <TabsTrigger value="ember-lantern">Ember Lantern</TabsTrigger>
          <TabsTrigger value="forge-tiles">Forge Tiles</TabsTrigger>
          <TabsTrigger value="night-market">Night Market</TabsTrigger>
          <TabsTrigger value="fox-tinkerer">Fox Tinkerer</TabsTrigger>
          <TabsTrigger value="iron-golem">Iron Golem</TabsTrigger>
        </ScrollableTabsList>
      </Tabs>
    </StorySection>
  ),
};

export const ScrollableInteraction: Story = {
  render: Scrollable.render,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const list = canvas.getByRole("tablist");
    const rail = list.parentElement;
    if (!rail) {
      throw new TypeError("Scrollable tabs rail is missing");
    }
    // One recessed rail frames the arrows and the strip; the strip itself
    // draws no second frame and the active tab is the raised nav chip.
    await expect(getComputedStyle(rail).borderTopColor).toBe("rgb(10, 10, 10)");
    await expect(getComputedStyle(list).borderTopWidth).toBe("0px");
    // The strip keeps 4px around the triggers so the focus ring isn't clipped.
    await expect(getComputedStyle(list).paddingTop).toBe("4px");
    await expect(getComputedStyle(list).paddingLeft).toBe("4px");
    const active = canvas.getByRole("tab", { name: "Ember Lantern" });
    await expect(getComputedStyle(active).backgroundColor).toBe(
      "rgb(235, 235, 235)"
    );
    await expect(
      canvas.getByRole("button", { name: "Previous tab" })
    ).toBeDisabled();
    await userEvent.click(canvas.getByRole("button", { name: "Next tab" }));
    await expect(list.scrollLeft).toBeGreaterThan(0);
    await userEvent.click(canvas.getByRole("tab", { name: "Forge Tiles" }));
    await userEvent.keyboard("{End}");
    await expect(canvas.getByRole("tab", { name: "Iron Golem" })).toHaveFocus();
    // Scroll edge state is updated by the scroll event / observer after focus.
    await waitFor(async () => {
      await expect(
        canvas.getByRole("button", { name: "Next tab" })
      ).toBeDisabled();
    });
  },
};

/* Focus follows the shared Paper focus recipe; disabled is Card · Tabs › Export. */
export const States: Story = {
  render: () => (
    <div className="flex flex-col gap-8">
      <StorySection title="Line trigger">
        <StateGrid states={["default", "focus", "disabled"]}>
          {(state) => (
            <Tabs defaultValue={null}>
              <TabsList variant="line">
                <TabsTrigger value="lineage" disabled={state === "disabled"}>
                  Lineage
                </TabsTrigger>
              </TabsList>
            </Tabs>
          )}
        </StateGrid>
      </StorySection>
      <StorySection title="Default trigger">
        <StateGrid states={["default", "focus"]}>
          {() => (
            <Tabs defaultValue={null}>
              <TabsList>
                <TabsTrigger value="revisions">Revisions</TabsTrigger>
              </TabsList>
            </Tabs>
          )}
        </StateGrid>
      </StorySection>
    </div>
  ),
};
