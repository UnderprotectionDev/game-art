import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { SplitText } from "gsap/SplitText";
import type { ElementType } from "react";
import { useRef } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";
import { cn } from "@/lib/utils";

// Headline entrance with SplitText (https://gsap.com/docs/v3/Plugins/SplitText/):
// lines are masked, and chars/words/lines rise into place on a stepped ease.
// autoSplit re-splits on resize and font load; returning the tween from
// onSplit lets SplitText carry its progress over.

gsap.registerPlugin(useGSAP, SplitText);

export type SplitHeadlineUnit = "chars" | "words" | "lines";

export interface SplitHeadlineProps {
  text: string;
  /** Unit that animates. */
  by?: SplitHeadlineUnit;
  /** Discrete steps per unit (pixel-style motion); 0 uses a smooth ease. */
  steps?: number;
  duration?: number;
  stagger?: number;
  delay?: number;
  as?: ElementType;
  className?: string;
}

export function SplitHeadline({
  text,
  by = "chars",
  steps = 4,
  duration = 0.4,
  stagger = 0.03,
  delay = 0,
  as: Tag = "h2",
  className,
}: SplitHeadlineProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const isStatic = useStaticMotion();

  useGSAP(
    () => {
      const el = ref.current;
      if (isStatic || !el) {
        return;
      }
      SplitText.create(el, {
        aria: "none",
        type: by === "lines" ? "lines" : `${by},lines`,
        mask: "lines",
        autoSplit: true,
        // SplitText docs: return the animation so autoSplit can revert it and
        // carry its progress into the next split. The typings declare void.
        // oxlint-disable-next-line typescript/no-misused-promises
        onSplit: (self) => {
          const tween = gsap.from(self[by], {
            yPercent: 100,
            duration,
            stagger,
            delay,
            ease: steps > 0 ? `steps(${Math.round(steps)})` : "power3.out",
          });
          // oxlint-disable-next-line typescript/strict-void-return
          return tween;
        },
      });
    },
    {
      scope: ref,
      dependencies: [isStatic, text, by, steps, duration, stagger, delay],
      revertOnUpdate: true,
    }
  );

  // `key` remounts the element when the text changes; SplitText owns its
  // children while split.
  return (
    <Tag className={cn(className)} key={text}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="block" ref={ref}>
        {text}
      </span>
    </Tag>
  );
}
