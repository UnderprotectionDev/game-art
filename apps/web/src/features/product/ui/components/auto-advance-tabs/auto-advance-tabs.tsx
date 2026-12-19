import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { CustomEase } from "gsap/CustomEase";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { FocusEvent, KeyboardEvent, ReactNode } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";
import { cn } from "@/lib/utils";

gsap.registerPlugin(useGSAP, CustomEase);

/** Measured layout curve: cubic-bezier(0.4, 0, 0.2, 1). */
const SWAP_EASE = CustomEase.create("autoAdvanceSwap", "0.4,0,0.2,1");

export interface AutoAdvanceTabItem {
  id: string;
  title: ReactNode;
  description?: ReactNode;
  /** Visual shown in the item's column (the tab panel). */
  content: ReactNode;
}

export interface AutoAdvanceTabsProps {
  items: AutoAdvanceTabItem[];
  /** Accessible name of the tab list. */
  label: string;
  /** Seconds each item stays active before the next one. */
  duration?: number;
  /** Seconds for the column swap. */
  transitionDuration?: number;
  /** Column weight of the active item (others are 1fr). */
  activeWeight?: number;
  /** 0 = linear progress fill; n = fill in n discrete steps. */
  progressSteps?: number;
  defaultIndex?: number;
  onIndexChange?: (index: number) => void;
  className?: string;
  panelClassName?: string;
}

type PauseReason = "hover" | "focus" | "offscreen" | "hidden";

function columnsFor(count: number, active: number, weight: number) {
  return Array.from({ length: count }, (_, index) =>
    index === active ? `${weight}fr` : "1fr"
  ).join(" ");
}

export function AutoAdvanceTabs({
  items,
  label,
  duration = 7,
  transitionDuration = 0.5,
  activeWeight = 2,
  progressSteps = 0,
  defaultIndex = 0,
  onIndexChange,
  className,
  panelClassName,
}: AutoAdvanceTabsProps) {
  const isStatic = useStaticMotion();
  const baseId = useId();
  const count = items.length;
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.min(Math.max(0, defaultIndex), Math.max(0, count - 1))
  );
  const index = Math.min(activeIndex, Math.max(0, count - 1));

  const scope = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const fillRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const progressTween = useRef<gsap.core.Tween | null>(null);
  const reasons = useRef(new Set<PauseReason>());
  const indexRef = useRef(index);
  const hasLaidOut = useRef(false);

  const select = useCallback(
    (next: number) => {
      if (next === indexRef.current) {
        return;
      }
      setActiveIndex(next);
      onIndexChange?.(next);
    },
    [onIndexChange]
  );

  const syncPause = useCallback(() => {
    const tween = progressTween.current;
    if (!tween) {
      return;
    }
    tween.paused(reasons.current.size > 0);
  }, []);

  const setReason = useCallback(
    (reason: PauseReason, isOn: boolean) => {
      if (isOn) {
        reasons.current.add(reason);
      } else {
        reasons.current.delete(reason);
      }
      syncPause();
    },
    [syncPause]
  );

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      setReason("offscreen", !(entry?.isIntersecting ?? true));
    });
    if (scope.current) {
      observer.observe(scope.current);
    }
    const onVisibility = () => {
      setReason("hidden", document.hidden);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [setReason]);

  // Pointer-only behaviour, wired natively: hovering the active item (panel or
  // tab) pauses it; clicking an inactive panel selects it. Keyboard users
  // get the same through the tabs.
  useEffect(() => {
    const root = scope.current;
    const itemIndexOf = (target: EventTarget | null) =>
      target instanceof HTMLElement && target.dataset.itemIndex !== undefined
        ? Number(target.dataset.itemIndex)
        : null;
    // pointerenter/leave do not bubble, so listen in the capture phase.
    const onEnter = (event: PointerEvent) => {
      if (itemIndexOf(event.target) === indexRef.current) {
        setReason("hover", true);
      }
    };
    const onLeave = (event: PointerEvent) => {
      if (itemIndexOf(event.target) !== null) {
        setReason("hover", false);
      }
    };
    const onClick = (event: MouseEvent) => {
      const panel =
        event.target instanceof Element
          ? event.target.closest('[role="tabpanel"]')
          : null;
      const itemIndex = itemIndexOf(panel);
      if (itemIndex !== null) {
        select(itemIndex);
      }
    };
    root?.addEventListener("pointerenter", onEnter, true);
    root?.addEventListener("pointerleave", onLeave, true);
    root?.addEventListener("click", onClick);
    return () => {
      root?.removeEventListener("pointerenter", onEnter, true);
      root?.removeEventListener("pointerleave", onLeave, true);
      root?.removeEventListener("click", onClick);
    };
  }, [select, setReason]);

  useGSAP(
    () => {
      indexRef.current = index;
      const grid = scope.current;
      if (!grid || count === 0) {
        return;
      }
      progressTween.current?.kill();
      progressTween.current = null;
      // Hover pause is per entry: a card that becomes active under a resting
      // pointer keeps running until the pointer re-enters it.
      reasons.current.delete("hover");
      const columns = columnsFor(count, index, activeWeight);
      const fills = fillRefs.current.filter(
        (node): node is HTMLSpanElement => node !== null
      );
      const activeFill = fillRefs.current[index];

      // First layout and static motion: no column tween, no auto-advance.
      if (isStatic || !hasLaidOut.current) {
        hasLaidOut.current = true;
        gsap.killTweensOf(grid);
        gsap.set(grid, { gridTemplateColumns: columns });
        gsap.set(fills, { scaleX: 0 });
        if (isStatic) {
          if (activeFill) {
            gsap.set(activeFill, { scaleX: 1 });
          }
          return;
        }
      } else {
        gsap.to(grid, {
          duration: transitionDuration,
          ease: SWAP_EASE,
          gridTemplateColumns: columns,
          overwrite: true,
        });
        gsap.set(fills, { scaleX: 0 });
      }
      if (!activeFill || count < 2) {
        return;
      }
      progressTween.current = gsap.fromTo(
        activeFill,
        { scaleX: 0 },
        {
          duration,
          ease: progressSteps > 0 ? `steps(${progressSteps})` : "none",
          onComplete: () => {
            select((indexRef.current + 1) % count);
          },
          paused: reasons.current.size > 0,
          scaleX: 1,
        }
      );
    },
    {
      dependencies: [
        index,
        isStatic,
        count,
        activeWeight,
        duration,
        transitionDuration,
        progressSteps,
        select,
      ],
      scope,
    }
  );

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const keys: Record<string, number> = {
      ArrowDown: index + 1,
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      ArrowUp: index - 1,
      End: count - 1,
      Home: 0,
    };
    const target = keys[event.key];
    if (target === undefined) {
      return;
    }
    event.preventDefault();
    const next = (target + count) % count;
    select(next);
    tabRefs.current[next]?.focus();
  };

  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setReason("focus", false);
    }
  };

  return (
    <div
      className={cn(
        "grid auto-cols-fr grid-flow-col grid-rows-[1fr_auto] gap-x-3 gap-y-4",
        className
      )}
      ref={scope}
    >
      {items.map((item, itemIndex) => {
        const isActive = itemIndex === index;
        return (
          <div
            aria-hidden={!isActive}
            aria-labelledby={`${baseId}-tab-${item.id}`}
            className={cn(
              "row-start-1 min-w-0 overflow-hidden rounded-lg border border-neutral-800",
              !isActive && "cursor-pointer",
              panelClassName
            )}
            id={`${baseId}-panel-${item.id}`}
            key={item.id}
            data-item-index={itemIndex}
            role="tabpanel"
            style={{ gridColumn: itemIndex + 1 }}
            tabIndex={isActive ? 0 : -1}
          >
            <div
              className={cn("size-full", !isActive && "pointer-events-none")}
              inert={!isActive}
            >
              {item.content}
            </div>
          </div>
        );
      })}
      <div
        aria-label={label}
        className="row-start-2 grid grid-cols-subgrid"
        onBlur={onBlur}
        onFocus={() => {
          setReason("focus", true);
        }}
        style={{ gridColumn: `1 / span ${count}` }}
        role="tablist"
      >
        {items.map((item, itemIndex) => {
          const isActive = itemIndex === index;
          return (
            <button
              aria-controls={`${baseId}-panel-${item.id}`}
              aria-selected={isActive}
              className="group min-w-0 cursor-pointer text-left outline-offset-4 focus-visible:outline-2 focus-visible:outline-current"
              id={`${baseId}-tab-${item.id}`}
              key={item.id}
              data-item-index={itemIndex}
              onClick={() => {
                select(itemIndex);
              }}
              onKeyDown={onKeyDown}
              ref={(node) => {
                tabRefs.current[itemIndex] = node;
              }}
              role="tab"
              tabIndex={isActive ? 0 : -1}
              type="button"
            >
              <span className="block truncate font-medium">{item.title}</span>
              <span className="relative mt-3 block h-px bg-current/20">
                <span
                  className="absolute inset-0 origin-left scale-x-0 bg-current"
                  ref={(node) => {
                    fillRefs.current[itemIndex] = node;
                  }}
                />
              </span>
              {item.description === undefined ? null : (
                <span
                  className={cn(
                    "mt-3 block text-sm transition-opacity duration-500 ease-[cubic-bezier(0.4,0,0.2,1)]",
                    !isActive && "opacity-50"
                  )}
                >
                  {item.description}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default AutoAdvanceTabs;
