import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useRef } from "react";
import type { ReactNode } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";
import { cn } from "@/lib/utils";

gsap.registerPlugin(useGSAP, ScrollTrigger);

export interface ScrollMultiplyItem {
  src: string;
  alt: string;
}

export interface ScrollMultiplyProps {
  /** Cards of the final grid (12 for the measured 4×3 layout). */
  items: ScrollMultiplyItem[];
  columns?: number;
  /** Card that is kept and grows at the end; it also starts on top. */
  selectedIndex?: number;
  /** Pinned scroll length in viewport heights (measured: 3.2). */
  pinLength?: number;
  /** Card width / height (measured: ~1.66). */
  aspectRatio?: number;
  /** Share of the grid width the selected card grows to (measured: ~0.76). */
  selectedWidth?: number;
  /** Shown under the selected card once it has grown. */
  caption?: ReactNode;
  className?: string;
}

// Phase boundaries as shares of the pinned scroll, from the measured ranges
// (entry 3780–4050, spread 4050–4900, hold, select 5600–6300, rest to 6660).
const DEFAULT_ASPECT = 5 / 3;
const ENTRY_END = 0.094;
const SPREAD_END = 0.39;
const SELECT_START = 0.63;
const SELECT_END = 0.87;

export function ScrollMultiply({
  items,
  columns = 4,
  selectedIndex = 5,
  pinLength = 3.2,
  aspectRatio = DEFAULT_ASPECT,
  selectedWidth = 0.76,
  caption,
  className,
}: ScrollMultiplyProps) {
  const isStatic = useStaticMotion();
  const scope = useRef<HTMLElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const selected = Math.min(Math.max(0, selectedIndex), items.length - 1);

  useGSAP(
    () => {
      const section = scope.current;
      const grid = gridRef.current;
      if (isStatic || !section || !grid || items.length === 0) {
        return;
      }
      const cards = gsap.utils.toArray<HTMLElement>("[data-card]", grid);
      const chosen = cards[selected];
      const others = cards.filter((card) => card !== chosen);
      // Offsets from each card's grid cell to the grid centre, measured on
      // the untransformed layout (offset*), recomputed on refresh.
      const toCentreX = (card: HTMLElement) =>
        Math.round(
          grid.clientWidth / 2 - (card.offsetLeft + card.offsetWidth / 2)
        );
      const toCentreY = (card: HTMLElement) =>
        Math.round(
          grid.clientHeight / 2 - (card.offsetTop + card.offsetHeight / 2)
        );
      const growScale = () => {
        if (chosen === undefined) {
          return 1;
        }
        const byWidth = (grid.clientWidth * selectedWidth) / chosen.offsetWidth;
        const byHeight = (window.innerHeight * 0.8) / chosen.offsetHeight;
        return Math.min(byWidth, byHeight);
      };

      const timeline = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          end: () => `+=${Math.round(window.innerHeight * pinLength)}`,
          invalidateOnRefresh: true,
          pin: true,
          scrub: true,
          start: "top top",
          trigger: section,
        },
      });

      timeline
        .fromTo(
          cards,
          {
            opacity: 0.17,
            x: (_index: number, card: HTMLElement) => toCentreX(card),
            y: (_index: number, card: HTMLElement) => toCentreY(card),
          },
          { duration: ENTRY_END, opacity: 1 },
          0
        )
        .to(
          cards,
          {
            duration: SPREAD_END - ENTRY_END,
            ease: "power2.out",
            snap: "x,y",
            x: 0,
            y: 0,
          },
          ENTRY_END
        );

      if (chosen !== undefined) {
        timeline
          .to(
            others,
            {
              duration: SELECT_END - SELECT_START,
              ease: "power2.out",
              opacity: 0,
              scale: 0.94,
            },
            SELECT_START
          )
          .to(
            chosen,
            {
              duration: SELECT_END - SELECT_START,
              ease: "power2.out",
              scale: growScale,
              snap: "x,y",
              x: () => toCentreX(chosen),
              y: () => toCentreY(chosen),
            },
            SELECT_START
          );
      }
      const captionNode = section.querySelector("[data-caption]");
      if (captionNode) {
        timeline.fromTo(
          captionNode,
          { opacity: 0 },
          { duration: SELECT_END - 0.8, opacity: 1 },
          0.8
        );
      }
      // Rest of the pin: hold the final state.
      timeline.set({}, {}, 1);
    },
    {
      dependencies: [
        isStatic,
        items.length,
        selected,
        pinLength,
        selectedWidth,
      ],
      revertOnUpdate: true,
      scope,
    }
  );

  return (
    <section
      className={cn(
        "relative flex items-center justify-center overflow-hidden px-6",
        !isStatic && "h-svh",
        className
      )}
      ref={scope}
    >
      <div
        className="relative grid w-full max-w-6xl gap-3"
        ref={gridRef}
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {items.map((item, index) => (
          <div
            className="overflow-hidden rounded-md bg-neutral-900"
            data-card=""
            key={`${item.src}-${index}`}
            style={{
              aspectRatio,
              zIndex: index === selected ? items.length : index,
            }}
          >
            <img
              alt={item.alt}
              className="block size-full object-cover [image-rendering:pixelated]"
              draggable={false}
              src={item.src}
            />
          </div>
        ))}
      </div>
      {caption === undefined || isStatic ? null : (
        <div
          className="absolute inset-x-0 bottom-8 text-center text-sm opacity-0"
          data-caption=""
        >
          {caption}
        </div>
      )}
    </section>
  );
}

export default ScrollMultiply;
