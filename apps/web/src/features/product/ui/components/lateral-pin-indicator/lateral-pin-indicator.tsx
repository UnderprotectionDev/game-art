import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useRef } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";
import { cn } from "@/lib/utils";

// Port of the GSAP demo "Lateral pin indicator"
// (https://demos.gsap.com/demo/lateral-pin-indicator): the section pins
// for items × 50% of the viewport, a side fill grows with scrub and each
// step swaps the active label and cross-fades its slide.

gsap.registerPlugin(useGSAP, ScrollTrigger);

export interface LateralPinItem {
  label: string;
  src: string;
  alt?: string;
}

export interface LateralPinIndicatorProps {
  items: LateralPinItem[];
  activeColor?: string;
  inactiveColor?: string;
  fillColor?: string;
  /** Render slide images with nearest-neighbour scaling. */
  pixelated?: boolean;
  className?: string;
}

export function LateralPinIndicator({
  items,
  activeColor = "#fafafa",
  inactiveColor = "#737373",
  fillColor = "#e5e5e5",
  pixelated = true,
  className,
}: LateralPinIndicatorProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const isStatic = useStaticMotion();

  useGSAP(
    () => {
      const section = sectionRef.current;
      const list = listRef.current;
      const fill = fillRef.current;
      if (!section || !list || !fill) {
        return;
      }
      const listItems = gsap.utils.toArray<HTMLElement>("li", list);
      const slides = gsap.utils.toArray<HTMLElement>("[data-slide]", section);

      if (isStatic) {
        // Finished state: last step active, fill complete.
        const lastItem = listItems.at(-1);
        const lastSlide = slides.at(-1);
        if (lastItem !== undefined) {
          gsap.set(lastItem, { color: activeColor });
        }
        if (lastSlide !== undefined) {
          gsap.set(lastSlide, { autoAlpha: 1 });
        }
        gsap.set(fill, { scaleY: 1, transformOrigin: "top left" });
        return;
      }

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: section,
          start: "top top",
          end: `+=${listItems.length * 50}%`,
          pin: true,
          scrub: true,
        },
      });

      // First element visible, set the marker
      gsap.set(fill, {
        scaleY: 1 / listItems.length,
        transformOrigin: "top left",
      });

      for (const [i, item] of listItems.entries()) {
        const previousItem = listItems[i - 1];
        const slide = slides[i];
        const previousSlide = slides[i - 1];
        if (
          previousItem !== undefined &&
          slide !== undefined &&
          previousSlide !== undefined
        ) {
          tl.set(item, { color: activeColor }, 0.5 * i)
            .to(slide, { autoAlpha: 1, duration: 0.2 }, "<")
            .set(previousItem, { color: inactiveColor }, "<")
            .to(previousSlide, { autoAlpha: 0, duration: 0.2 }, "<");
        } else if (slide !== undefined) {
          gsap.set(item, { color: activeColor });
          gsap.set(slide, { autoAlpha: 1 });
        }
      }

      // add a small pause at the end of the timeline before it un-pins
      tl.to(
        fill,
        {
          scaleY: 1,
          transformOrigin: "top left",
          ease: "none",
          duration: tl.duration(),
        },
        0
      ).to({}, {});
    },
    {
      scope: sectionRef,
      dependencies: [isStatic, items, activeColor, inactiveColor],
      revertOnUpdate: true,
    }
  );

  return (
    <section
      className={cn(
        "flex h-screen w-full items-center justify-center border-y-2 border-dashed border-neutral-700",
        className
      )}
      ref={sectionRef}
    >
      <div className="relative mx-auto flex w-full max-w-[1200px] px-2.5">
        <ul
          className="m-0 grow-0 list-none p-0 pr-2.5 text-3xl"
          ref={listRef}
          style={{ color: inactiveColor }}
        >
          {items.map((item) => (
            <li key={item.label}>{item.label}</li>
          ))}
        </ul>
        <div
          aria-hidden="true"
          className="absolute top-0 left-0 h-full w-0.5"
          ref={fillRef}
          style={{ backgroundColor: fillColor }}
        />
        <div className="relative grow">
          {items.map((item) => (
            <div
              className="invisible absolute top-1/2 right-4 w-1/2 -translate-y-1/2 rounded-[10px] opacity-0"
              data-slide
              key={item.label}
            >
              <img
                alt={item.alt ?? ""}
                className={cn(
                  "w-full max-w-[300px]",
                  pixelated && "[image-rendering:pixelated]"
                )}
                src={item.src}
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default LateralPinIndicator;
