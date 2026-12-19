import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";

/**
 * Applies the global stop / reduced-motion policy to Motion (motion/react)
 * components: while motion is static, transforms and layout animations
 * jump to their end values.
 */
export function MotionPolicy({ children }: { children: ReactNode }) {
  const isStatic = useStaticMotion();
  return (
    <MotionConfig reducedMotion={isStatic ? "always" : "user"}>
      {children}
    </MotionConfig>
  );
}
