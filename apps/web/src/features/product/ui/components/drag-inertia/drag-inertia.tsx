import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { Draggable } from "gsap/Draggable";
import { InertiaPlugin } from "gsap/InertiaPlugin";
import type { KeyboardEvent, ReactNode } from "react";
import { useRef } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";
import { cn } from "@/lib/utils";

// Dragging with Draggable + InertiaPlugin
// (https://gsap.com/docs/v3/Plugins/Draggable/): tiles are thrown inside
// the board bounds and the throw ends on a whole grid cell (`snap`).
// Arrow keys move the focused tile one cell. Static motion drops the
// momentum and snaps live while dragging.

gsap.registerPlugin(useGSAP, Draggable, InertiaPlugin);

export interface DragInertiaItem {
  id: string;
  label: string;
  content: ReactNode;
}

export interface DragInertiaProps {
  items: DragInertiaItem[];
  /** Grid cell in px; tiles are one cell. Keep it an integer. */
  cellSize?: number;
  columns?: number;
  rows?: number;
  /** Snap to cells during the drag as well, not only at the end. */
  liveSnap?: boolean;
  /** Draw the board grid. */
  showGrid?: boolean;
  className?: string;
  itemClassName?: string;
}

export function DragInertia({
  items,
  cellSize = 32,
  columns = 10,
  rows = 6,
  liveSnap = false,
  showGrid = true,
  className,
  itemClassName,
}: DragInertiaProps) {
  const boardRef = useRef<HTMLDivElement>(null);
  const isStatic = useStaticMotion();
  const cell = Math.max(1, Math.round(cellSize));
  const maxX = (columns - 1) * cell;
  const maxY = (rows - 1) * cell;

  useGSAP(
    () => {
      const board = boardRef.current;
      if (!board) {
        return;
      }
      const tiles = gsap.utils.toArray<HTMLElement>("[data-drag-tile]", board);
      for (const [index, tile] of tiles.entries()) {
        gsap.set(tile, {
          x: (index % columns) * cell,
          y: Math.floor(index / columns) * cell,
        });
      }
      const snapValue = (value: number) => Math.round(value / cell) * cell;
      Draggable.create(tiles, {
        type: "x,y",
        bounds: board,
        inertia: !isStatic,
        snap: { x: snapValue, y: snapValue },
        liveSnap: liveSnap || isStatic ? { x: snapValue, y: snapValue } : false,
        zIndexBoost: true,
      });
    },
    {
      scope: boardRef,
      dependencies: [isStatic, items, cell, columns, rows, liveSnap],
      revertOnUpdate: true,
    }
  );

  const { contextSafe } = useGSAP({ scope: boardRef });

  const onKeyDown = contextSafe((event: KeyboardEvent<HTMLButtonElement>) => {
    const deltas: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const delta = deltas[event.key];
    if (delta === undefined) {
      return;
    }
    event.preventDefault();
    const tile = event.currentTarget;
    const x = gsap.utils.clamp(
      0,
      maxX,
      Number(gsap.getProperty(tile, "x")) + delta[0] * cell
    );
    const y = gsap.utils.clamp(
      0,
      maxY,
      Number(gsap.getProperty(tile, "y")) + delta[1] * cell
    );
    gsap.set(tile, { x, y });
    Draggable.get(tile)?.update();
  });

  return (
    <div className={cn("inline-block border border-neutral-700", className)}>
      <div
        className={cn(
          "relative touch-none",
          showGrid &&
            "bg-[linear-gradient(to_right,#262626_1px,transparent_1px),linear-gradient(to_bottom,#262626_1px,transparent_1px)]"
        )}
        ref={boardRef}
        style={{
          width: columns * cell,
          height: rows * cell,
          backgroundSize: showGrid ? `${cell}px ${cell}px` : undefined,
        }}
      >
        {items.map((item) => (
          <button
            aria-label={`${item.label}. Drag, or use arrow keys to move.`}
            className={cn(
              "absolute top-0 left-0 flex cursor-grab items-center justify-center overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-neutral-100 active:cursor-grabbing",
              itemClassName
            )}
            data-drag-tile
            key={item.id}
            onKeyDown={onKeyDown}
            style={{ width: cell, height: cell }}
            type="button"
          >
            {item.content}
          </button>
        ))}
      </div>
    </div>
  );
}

export default DragInertia;
