"use client";

import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
import { cva, type VariantProps } from "class-variance-authority";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { cn } from "../lib/utils";
import { Button } from "./button";

/*
 * Paper: Components · Navigation + menus › Card · Tabs, plus Components ·
 * Extra primitives › Card · Tabs counter / Tabs vertical / Scrollable tabs.
 * Paper has two tab systems, named after the shadcn variants:
 * - `line`: page tabs, the LOCATION recipe. No strip box; the current tab
 *   is a flat #333333 face (radius 6, 700 label), no ring, bevel or
 *   underline. Horizontal 36px triggers. Vertical is a 160px column of 40px
 *   triggers whose current tab is the active nav row (1px frame, 2px bevel).
 * - `default`: the view switcher for compact modes. Recessed #141414 well;
 *   the active segment is the raised #EBEBEB nav chip.
 */
function Tabs({
  className,
  orientation = "horizontal",
  ...props
}: TabsPrimitive.Root.Props) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      orientation={orientation}
      className={cn(
        "group/tabs flex gap-2 data-horizontal:flex-col data-[orientation=vertical]:gap-4",
        className
      )}
      {...props}
    />
  );
}

const tabsListVariants = cva(
  "group/tabs-list inline-flex w-fit items-center group-data-[orientation=vertical]/tabs:flex-col group-data-[orientation=vertical]/tabs:items-stretch",
  {
    variants: {
      variant: {
        default:
          "rounded-card border-pixel-edge bg-workbench-preview shadow-recessed gap-0.5 border p-0.5",
        line: "gap-1 group-data-[orientation=vertical]/tabs:w-40 group-data-[orientation=vertical]/tabs:shrink-0 group-data-[orientation=vertical]/tabs:gap-2",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

function TabsList({
  className,
  variant = "default",
  ...props
}: TabsPrimitive.List.Props & VariantProps<typeof tabsListVariants>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      data-variant={variant}
      className={cn(tabsListVariants({ variant }), className)}
      {...props}
    />
  );
}

/*
 * State selectors use plain attribute variants (`data-[active]`) so the
 * active face outranks the variant's inactive text. Counts sit inside the
 * trigger; style them with
 * `group-data-active/tabs-trigger:` (see tabs.stories.tsx).
 */
function TabsTrigger({ className, ...props }: TabsPrimitive.Tab.Props) {
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-trigger"
      className={cn(
        "group/tabs-trigger rounded-control text-data focus-visible:ring-workbench-focus focus-visible:ring-offset-workbench-background data-disabled:text-workbench-utility-disabled-text! relative inline-flex shrink-0 items-center gap-2 font-sans leading-5 font-medium whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-offset-2 data-disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        // line · horizontal: 36px trigger, #9E9E9E label; current is flat
        // #333333 with a #F2F2F2 700 label.
        "group-data-[variant=line]/tabs-list:text-workbench-label-text group-data-[variant=line]/tabs-list:data-[active]:bg-workbench-panel group-data-[variant=line]/tabs-list:data-[active]:text-workbench-text group-data-[variant=line]/tabs-list:h-9 group-data-[variant=line]/tabs-list:px-3 group-data-[variant=line]/tabs-list:data-[active]:font-bold",
        // line · vertical: 40px trigger, 15/18 #C9C9C9 500 label; current is
        // the active nav row material (1px frame, 2px lower bevel).
        "group-data-[orientation=vertical]/tabs:group-data-[variant=line]/tabs-list:text-action group-data-[orientation=vertical]/tabs:group-data-[variant=line]/tabs-list:text-workbench-muted-text group-data-[orientation=vertical]/tabs:group-data-[variant=line]/tabs-list:data-[active]:bg-workbench-nav-row-active group-data-[orientation=vertical]/tabs:group-data-[variant=line]/tabs-list:data-[active]:border-pixel-edge group-data-[orientation=vertical]/tabs:group-data-[variant=line]/tabs-list:data-[active]:shadow-active-nav-row group-data-[orientation=vertical]/tabs:group-data-[variant=line]/tabs-list:data-[active]:rounded-button group-data-[orientation=vertical]/tabs:group-data-[variant=line]/tabs-list:data-[active]:text-workbench-text group-data-[orientation=vertical]/tabs:group-data-[variant=line]/tabs-list:h-10 group-data-[orientation=vertical]/tabs:group-data-[variant=line]/tabs-list:border group-data-[orientation=vertical]/tabs:group-data-[variant=line]/tabs-list:border-transparent group-data-[orientation=vertical]/tabs:group-data-[variant=line]/tabs-list:px-4 group-data-[orientation=vertical]/tabs:group-data-[variant=line]/tabs-list:leading-[18px] group-data-[orientation=vertical]/tabs:group-data-[variant=line]/tabs-list:data-disabled:shadow-none! group-data-[orientation=vertical]/tabs:group-data-[variant=line]/tabs-list:data-[active]:pb-0.5",
        // default (view switcher): 30px segment; active is the nav chip.
        "group-data-[variant=default]/tabs-list:text-workbench-muted-text group-data-[variant=default]/tabs-list:data-[active]:bg-workbench-nav group-data-[variant=default]/tabs-list:data-[active]:text-workbench-nav-ink group-data-[variant=default]/tabs-list:data-[active]:border-pixel-edge group-data-[variant=default]/tabs-list:data-[active]:shadow-raised-nav group-data-[variant=default]/tabs-list:h-[30px] group-data-[variant=default]/tabs-list:border group-data-[variant=default]/tabs-list:border-transparent group-data-[variant=default]/tabs-list:px-3 group-data-[variant=default]/tabs-list:data-disabled:shadow-none! group-data-[variant=default]/tabs-list:data-[active]:pb-0.5 group-data-[variant=default]/tabs-list:data-[active]:font-bold",
        className
      )}
      {...props}
    />
  );
}

/*
 * Paper · Scrollable tabs: one recessed rail (the view switcher well) holds
 * both arrows and the clipped strip (no fade); the active tab is the raised
 * nav chip. Scroll by one tab with the arrows and keep a newly selected tab
 * in view. Base UI owns selection
 * and keyboard navigation; only the DOM's scroll position is tracked here.
 */
// Matches the strip's `px-1`: tabs scroll to the inner edge, not under the
// focus-ring padding.
const STRIP_INSET = 4;

function ScrollableTabsList({
  className,
  ...props
}: Omit<TabsPrimitive.List.Props, "ref">) {
  const listRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  const updateEdges = useCallback(() => {
    const list = listRef.current;
    if (!list) {
      return;
    }
    setEdges({
      start: list.scrollLeft <= 1,
      end: list.scrollLeft >= list.scrollWidth - list.clientWidth - 1,
    });
  }, []);

  const revealActive = useCallback(() => {
    const list = listRef.current;
    const active = list?.querySelector<HTMLElement>(
      '[role="tab"][data-active]'
    );
    if (!list || !active) {
      return;
    }
    const bounds = list.getBoundingClientRect();
    const inset = STRIP_INSET;
    const tab = active.getBoundingClientRect();
    if (tab.left < bounds.left + inset) {
      list.scrollLeft += tab.left - bounds.left - inset;
    } else if (tab.right > bounds.right - inset) {
      list.scrollLeft += tab.right - bounds.right + inset;
    }
  }, []);

  useEffect(() => {
    const list = listRef.current;
    const resize = new ResizeObserver(updateEdges);
    const selection = new MutationObserver(() => {
      revealActive();
      updateEdges();
    });
    if (list) {
      resize.observe(list);
      selection.observe(list, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ["data-active"],
      });
      revealActive();
      updateEdges();
    }
    return () => {
      resize.disconnect();
      selection.disconnect();
    };
  }, [updateEdges, revealActive]);

  function move(direction: -1 | 1) {
    const list = listRef.current;
    if (!list) {
      return;
    }
    const tabs = [...list.querySelectorAll<HTMLElement>('[role="tab"]')];
    const bounds = list.getBoundingClientRect();
    const inset = STRIP_INSET;
    const first = tabs.findIndex(
      (tab) => tab.getBoundingClientRect().right > bounds.left + inset + 1
    );
    const target =
      tabs[Math.max(0, Math.min(tabs.length - 1, first + direction))];
    if (target !== undefined) {
      list.scrollLeft +=
        target.getBoundingClientRect().left - bounds.left - inset;
    }
    updateEdges();
  }

  const arrowClass =
    "rounded-control size-[30px] [&_svg:not([class*='size-'])]:size-4";
  return (
    <div
      data-slot="scrollable-tabs-list"
      className={cn(
        "rounded-card border-pixel-edge bg-workbench-preview shadow-recessed flex h-10 min-w-0 items-center border p-1",
        className
      )}
    >
      <Button
        variant="secondary"
        size="icon"
        aria-label="Previous tab"
        disabled={edges.start}
        className={arrowClass}
        onClick={() => {
          move(-1);
        }}
      >
        <ChevronLeftIcon />
      </Button>
      <TabsList
        {...props}
        ref={listRef}
        variant="default"
        onScroll={updateEdges}
        // 4px of padding (cancelled by the negative margin) keeps the 2px
        // focus ring and its 2px gap inside the scroll box, so it isn't
        // clipped.
        className="no-scrollbar -my-1 min-w-0 flex-1 overflow-x-auto rounded-none border-0 bg-transparent px-1 py-1 shadow-none"
      />
      <Button
        variant="secondary"
        size="icon"
        aria-label="Next tab"
        disabled={edges.end}
        className={arrowClass}
        onClick={() => {
          move(1);
        }}
      >
        <ChevronRightIcon />
      </Button>
    </div>
  );
}

function TabsContent({ className, ...props }: TabsPrimitive.Panel.Props) {
  return (
    <TabsPrimitive.Panel
      data-slot="tabs-content"
      className={cn("flex-1 outline-none", className)}
      {...props}
    />
  );
}

export {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  ScrollableTabsList,
  tabsListVariants,
};
