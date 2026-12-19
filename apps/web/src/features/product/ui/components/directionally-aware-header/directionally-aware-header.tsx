import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { ReactNode } from "react";
import { useRef } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";
import { cn } from "@/lib/utils";

// Port of the GSAP demo "Directionally aware header"
// (https://demos.gsap.com/demo/directionally-aware-header):
// a paused yPercent tween parked at progress 1; scrolling up plays it
// (header shows), scrolling down reverses it (header hides).

gsap.registerPlugin(useGSAP, ScrollTrigger);

export interface DirectionallyAwareHeaderProps {
  children: ReactNode;
  /** `fixed` spans the viewport like the demo; `sticky` stays in its parent. */
  position?: "fixed" | "sticky";
  /** Show/hide tween duration in seconds. */
  duration?: number;
  className?: string;
}

export function DirectionallyAwareHeader({
  children,
  position = "fixed",
  duration = 0.2,
  className,
}: DirectionallyAwareHeaderProps) {
  const headerRef = useRef<HTMLElement>(null);
  const isStatic = useStaticMotion();

  useGSAP(
    () => {
      if (isStatic || !headerRef.current) {
        return;
      }
      const showAnim = gsap
        .from(headerRef.current, {
          yPercent: -100,
          paused: true,
          duration,
        })
        .progress(1);

      ScrollTrigger.create({
        start: "top top",
        end: "max",
        onUpdate: (self) => {
          if (self.direction === -1) {
            showAnim.play();
          } else {
            showAnim.reverse();
          }
        },
      });
    },
    {
      scope: headerRef,
      dependencies: [isStatic, duration],
      revertOnUpdate: true,
    }
  );

  return (
    <header
      className={cn(
        "top-0 left-0 z-20 flex w-full items-center justify-center",
        position === "fixed" ? "fixed" : "sticky",
        className
      )}
      ref={headerRef}
    >
      {children}
    </header>
  );
}

export default DirectionallyAwareHeader;
