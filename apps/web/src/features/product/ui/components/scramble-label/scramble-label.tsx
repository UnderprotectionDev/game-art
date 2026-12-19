import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ScrambleTextPlugin } from "gsap/ScrambleTextPlugin";
import type { ElementType } from "react";
import { useRef } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";
import { cn } from "@/lib/utils";

// Label entrance with ScrambleTextPlugin
// (https://gsap.com/docs/v3/Plugins/ScrambleTextPlugin/): the text is
// revealed left to right while unrevealed characters cycle through `chars`.

gsap.registerPlugin(useGSAP, ScrambleTextPlugin);

export interface ScrambleLabelProps {
  text: string;
  /** Characters used while scrambling. */
  chars?: string;
  duration?: number;
  /** Seconds before characters start to reveal. */
  revealDelay?: number;
  /** Scramble refresh speed (0–1+, plugin default 1). */
  speed?: number;
  delay?: number;
  /** Re-scramble on hover and keyboard focus. */
  replayOnHover?: boolean;
  as?: ElementType;
  className?: string;
}

export function ScrambleLabel({
  text,
  chars = "░▒▓█▖▗▘▝",
  duration = 1,
  revealDelay = 0.2,
  speed = 0.6,
  delay = 0,
  replayOnHover = false,
  as: Tag = "span",
  className,
}: ScrambleLabelProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const isStatic = useStaticMotion();

  useGSAP(
    (_context, contextSafe) => {
      const el = ref.current;
      if (isStatic || !el || !contextSafe) {
        return null;
      }
      const vars = {
        duration,
        ease: "none",
        scrambleText: { text, chars, revealDelay, speed },
      };
      gsap.to(el, { ...vars, delay });
      if (!replayOnHover) {
        return null;
      }
      const replay = contextSafe(() => {
        gsap.to(el, { ...vars, overwrite: true });
      });
      el.addEventListener("pointerenter", replay);
      el.addEventListener("focusin", replay);
      return () => {
        el.removeEventListener("pointerenter", replay);
        el.removeEventListener("focusin", replay);
      };
    },
    {
      dependencies: [
        isStatic,
        text,
        chars,
        duration,
        revealDelay,
        speed,
        delay,
        replayOnHover,
      ],
      revertOnUpdate: true,
    }
  );

  // Screen readers get the final text; the scrambled glyphs are hidden.
  // `key` remounts the visible span when the text changes, because the
  // plugin rewrites its text node.
  return (
    <Tag className={cn("whitespace-pre", className)}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" key={text} ref={ref}>
        {text}
      </span>
    </Tag>
  );
}

export default ScrambleLabel;
