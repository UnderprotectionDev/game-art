import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ExpoScaleEase } from "gsap/EasePack";
import { Flip } from "gsap/Flip";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useRef } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";
import { cn } from "@/lib/utils";

// Port of the GSAP demo "Scrubbed bento gallery"
// (https://demos.gsap.com/demo/scrubbed-bento-gallery): Flip captures the
// final grid (centre tile fills the frame), returns to the bento grid and
// scrubs between the two while the wrapper is pinned for +100%.

gsap.registerPlugin(useGSAP, Flip, ScrollTrigger, ExpoScaleEase);

export interface BentoItem {
  src: string;
  alt?: string;
}

export interface ScrubbedBentoGalleryProps {
  /** Up to eight images (unique `src`), placed in the demo's bento areas. */
  items: BentoItem[];
  /** Render images with nearest-neighbour scaling. */
  pixelated?: boolean;
  className?: string;
}

// Grid tracks are percentages of the gallery box instead of the demo's
// vw/vh, so the gallery fits any container.
const BENTO_CLASSES = [
  "grid-cols-[repeat(3,32.5%)]",
  "grid-rows-[repeat(4,23%)]",
];
const FINAL_CLASSES = [
  "grid-cols-[repeat(3,100%)]",
  "grid-rows-[repeat(4,49.5%)]",
];

// .gallery--bento .gallery__item:nth-child(n) areas from the demo.
const AREAS = [
  "[grid-area:1/1/3/2]",
  "[grid-area:1/2/2/3]",
  "[grid-area:2/2/4/3]",
  "[grid-area:1/3/3/3]",
  "[grid-area:3/1/3/2]",
  "[grid-area:3/3/5/4]",
  "[grid-area:4/1/5/2]",
  "[grid-area:4/2/5/3]",
];

function setFinal(gallery: HTMLElement, isFinal: boolean) {
  gallery.classList.remove(...(isFinal ? BENTO_CLASSES : FINAL_CLASSES));
  gallery.classList.add(...(isFinal ? FINAL_CLASSES : BENTO_CLASSES));
}

export function ScrubbedBentoGallery({
  items,
  pixelated = true,
  className,
}: ScrubbedBentoGalleryProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const galleryRef = useRef<HTMLDivElement>(null);
  const isStatic = useStaticMotion();

  useGSAP(
    () => {
      const galleryElement = galleryRef.current;
      const wrap = wrapRef.current;
      if (isStatic || !galleryElement || !wrap) {
        return null;
      }
      const galleryItems = galleryElement.querySelectorAll("[data-bento-item]");
      let flipCtx: gsap.Context | undefined;

      const createTween = () => {
        flipCtx?.revert();
        setFinal(galleryElement, false);
        flipCtx = gsap.context(() => {
          // Temporarily add the final class to capture the final state
          setFinal(galleryElement, true);
          const flipState = Flip.getState(galleryItems);
          setFinal(galleryElement, false);
          const flip = Flip.to(flipState, {
            simple: true,
            ease: "expoScale(1, 5)",
          });
          const tl = gsap.timeline({
            scrollTrigger: {
              trigger: galleryElement,
              start: "center center",
              end: "+=100%",
              scrub: true,
              pin: wrap,
            },
          });
          tl.add(flip);
          return () => gsap.set(galleryItems, { clearProps: "all" });
        });
      };

      createTween();
      window.addEventListener("resize", createTween);
      return () => {
        window.removeEventListener("resize", createTween);
        flipCtx?.revert();
      };
    },
    { dependencies: [isStatic, items], revertOnUpdate: true }
  );

  return (
    <div
      className={cn(
        "relative flex h-screen w-full items-center justify-center overflow-hidden",
        className
      )}
      ref={wrapRef}
    >
      <div
        className={cn(
          "relative grid h-full w-full flex-none content-center justify-center gap-[1vh]",
          BENTO_CLASSES
        )}
        ref={galleryRef}
      >
        {items.slice(0, AREAS.length).map((item, index) => (
          <div
            className={cn("relative flex-none", AREAS[index])}
            data-bento-item
            key={item.src}
          >
            <img
              alt={item.alt ?? ""}
              className={cn(
                "h-full w-full object-cover",
                pixelated && "[image-rendering:pixelated]"
              )}
              src={item.src}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export default ScrubbedBentoGallery;
