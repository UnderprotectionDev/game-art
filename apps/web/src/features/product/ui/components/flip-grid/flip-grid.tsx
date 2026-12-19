import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { Flip } from "gsap/Flip";
import type { ReactNode } from "react";
import { useId, useRef, useState } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";
import { cn } from "@/lib/utils";

// Re-layout with Flip (https://gsap.com/docs/v3/Plugins/Flip/): the state
// is captured before React changes the layout or filter, then Flip.from
// animates every item from the old box to the new one. Items that are
// filtered out stay mounted with `display: none`, so onEnter/onLeave can
// scale them in and out, as in the plugin's filter demo.

gsap.registerPlugin(useGSAP, Flip);

export interface FlipGridItem {
  id: string;
  /** Group used by the filter; `null` filter shows every item. */
  group?: string;
  content: ReactNode;
}

export interface FlipGridLayout {
  id: string;
  label: string;
  /** Tailwind classes for the container (grid, columns, gap…). */
  className: string;
}

export interface FlipGridProps {
  items: FlipGridItem[];
  layouts: FlipGridLayout[];
  /** Groups offered as filters; empty hides the filter controls. */
  groups?: string[];
  duration?: number;
  /** Discrete steps for the move; 0 uses a smooth ease. */
  steps?: number;
  allLabel?: string;
  className?: string;
  itemClassName?: string;
}

const NO_GROUPS: string[] = [];

export function FlipGrid({
  items,
  layouts,
  groups = NO_GROUPS,
  duration = 0.6,
  steps = 0,
  allLabel = "All",
  className,
  itemClassName,
}: FlipGridProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const flipState = useRef<Flip.FlipState | null>(null);
  const [layoutId, setLayoutId] = useState(layouts[0]?.id ?? "");
  const [group, setGroup] = useState<string | null>(null);
  const radioName = useId();
  const isStatic = useStaticMotion();
  const layout = layouts.find((entry) => entry.id === layoutId) ?? layouts[0];

  const capture = () => {
    if (isStatic) {
      return;
    }
    const targets = rootRef.current?.querySelectorAll("[data-flip-item]");
    if (targets) {
      flipState.current = Flip.getState(targets);
    }
  };

  useGSAP(
    () => {
      const state = flipState.current;
      flipState.current = null;
      if (isStatic || !state) {
        return;
      }
      Flip.from(state, {
        duration,
        ease: steps > 0 ? `steps(${Math.round(steps)})` : "power1.inOut",
        scale: true,
        absolute: true,
        onEnter: (elements) =>
          gsap.fromTo(
            elements,
            { opacity: 0, scale: 0 },
            { opacity: 1, scale: 1, duration }
          ),
        onLeave: (elements) =>
          gsap.to(elements, { opacity: 0, scale: 0, duration }),
      });
    },
    { scope: rootRef, dependencies: [layoutId, group] }
  );

  return (
    <div className="space-y-4" ref={rootRef}>
      <div className="flex flex-wrap gap-6 text-sm">
        {layouts.length > 1 ? (
          <fieldset className="flex flex-wrap gap-3">
            <legend className="sr-only">Layout</legend>
            {layouts.map((entry) => (
              <label className="flex items-center gap-1" key={entry.id}>
                <input
                  checked={entry.id === layoutId}
                  name={`${radioName}-layout`}
                  onChange={() => {
                    capture();
                    setLayoutId(entry.id);
                  }}
                  type="radio"
                />
                {entry.label}
              </label>
            ))}
          </fieldset>
        ) : null}
        {groups.length > 0 ? (
          <fieldset className="flex flex-wrap gap-3">
            <legend className="sr-only">Filter</legend>
            {[null, ...groups].map((entry) => (
              <label className="flex items-center gap-1" key={entry ?? "*"}>
                <input
                  checked={entry === group}
                  name={`${radioName}-group`}
                  onChange={() => {
                    capture();
                    setGroup(entry);
                  }}
                  type="radio"
                />
                {entry ?? allLabel}
              </label>
            ))}
          </fieldset>
        ) : null}
      </div>
      <div className={cn(layout?.className, className)}>
        {items.map((item) => (
          <div
            className={cn(
              group !== null && item.group !== group && "hidden",
              itemClassName
            )}
            data-flip-id={item.id}
            data-flip-item
            key={item.id}
          >
            {item.content}
          </div>
        ))}
      </div>
    </div>
  );
}

export default FlipGrid;
