import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { CustomEase } from "gsap/CustomEase";
import { CustomWiggle } from "gsap/CustomWiggle";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { useRef } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";
import { cn } from "@/lib/utils";

// Port of the GSAP demo "Magnetic button / overwrite modes"
// (https://demos.gsap.com/demo/magnetic-button-overwrite-modes).
// The zone maps the pointer to -size/2..size/2, the button follows at
// `strength` and the label at `labelStrength`; leaving springs back.

gsap.registerPlugin(useGSAP, CustomEase, CustomWiggle);

export type MagneticOverwrite = boolean | "auto";

export interface MagneticButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "children" | "type"
> {
  children: ReactNode;
  /** Overwrite mode of the follow/return tweens on the button. */
  overwrite?: MagneticOverwrite;
  /** Attention wiggle (rotation loop) that competes with the magnet. */
  wiggle?: boolean;
  /** Button pull relative to the pointer offset. */
  strength?: number;
  /** Label pull relative to the pointer offset. */
  labelStrength?: number;
  /** Diameter of the circular magnetic zone in px. */
  zoneSize?: number;
  /** CSS background of the button (color or gradient). */
  background?: string;
  /** Show the dashed outline of the zone. */
  showZone?: boolean;
  zoneClassName?: string;
}

export function MagneticButton({
  children,
  overwrite = true,
  wiggle = false,
  strength = 0.4,
  labelStrength = 0.24,
  zoneSize = 200,
  background = "linear-gradient(114deg, #d4d4d8 20%, #fafafa 65%)",
  showZone = false,
  className,
  zoneClassName,
  ...buttonProps
}: MagneticButtonProps) {
  const zoneRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const isStatic = useStaticMotion();

  useGSAP(
    (_context, contextSafe) => {
      const zone = zoneRef.current;
      const btn = buttonRef.current;
      const label = labelRef.current;
      if (isStatic || !zone || !btn || !label || !contextSafe) {
        return null;
      }
      // The demo's "false" column uses a slow follow and a snappy return
      // so the conflicting tweens become visible.
      const isFalse = overwrite === false;

      // attention-seeking wiggle (if enabled)
      const wiggleTween = wiggle
        ? gsap.to(btn, {
            rotation: 12,
            duration: 1.5,
            repeat: -1,
            ease: "wiggle({wiggles:8,type:easeOut})",
          })
        : null;

      const onMove = contextSafe((event: PointerEvent) => {
        const rect = zone.getBoundingClientRect();
        const mapX = gsap.utils.mapRange(
          rect.left,
          rect.right,
          -rect.width / 2,
          rect.width / 2,
          event.clientX
        );
        const mapY = gsap.utils.mapRange(
          rect.top,
          rect.bottom,
          -rect.height / 2,
          rect.height / 2,
          event.clientY
        );
        gsap.to(btn, {
          x: mapX * strength,
          y: mapY * strength,
          duration: isFalse ? 1.5 : 0.4,
          ease: "power2.out",
          overwrite,
        });
        gsap.to(label, {
          x: mapX * labelStrength,
          y: mapY * labelStrength,
          duration: isFalse ? 1.5 : 0.4,
          ease: "power2.out",
          overwrite: true,
        });
      });

      const onLeave = contextSafe(() => {
        gsap.to(btn, {
          x: 0,
          y: 0,
          duration: isFalse ? 0.5 : 0.7,
          ease: isFalse ? "power2.out" : "elastic.out(1,0.4)",
          overwrite,
        });
        gsap.to(label, {
          x: 0,
          y: 0,
          duration: isFalse ? 0.5 : 0.7,
          ease: isFalse ? "power2.out" : "elastic.out(1,0.4)",
          overwrite: true,
        });
      });

      // Keep the endless wiggle off the ticker when off-screen or hidden.
      let isVisible = true;
      const syncWiggle = () => {
        if (!wiggleTween) {
          return;
        }
        if (isVisible && document.visibilityState === "visible") {
          wiggleTween.resume();
        } else {
          wiggleTween.pause();
        }
      };
      const observer = new IntersectionObserver(([entry]) => {
        isVisible = entry?.isIntersecting ?? true;
        syncWiggle();
      });
      observer.observe(zone);
      document.addEventListener("visibilitychange", syncWiggle);

      zone.addEventListener("pointermove", onMove);
      zone.addEventListener("pointerleave", onLeave);
      return () => {
        observer.disconnect();
        document.removeEventListener("visibilitychange", syncWiggle);
        zone.removeEventListener("pointermove", onMove);
        zone.removeEventListener("pointerleave", onLeave);
      };
    },
    {
      scope: zoneRef,
      dependencies: [isStatic, overwrite, wiggle, strength, labelStrength],
      revertOnUpdate: true,
    }
  );

  return (
    <div
      className={cn(
        "relative flex shrink-0 items-center justify-center rounded-full",
        showZone && "border border-dashed border-neutral-700",
        zoneClassName
      )}
      ref={zoneRef}
      style={{ width: zoneSize, height: zoneSize }}
    >
      <button
        className={cn(
          "relative flex cursor-pointer items-center justify-center overflow-hidden rounded-full border-0 px-8 py-4 text-sm font-semibold text-neutral-950 will-change-transform focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-neutral-100",
          className
        )}
        ref={buttonRef}
        type="button"
        {...buttonProps}
      >
        <span
          aria-hidden="true"
          className="absolute inset-0 z-0 rounded-full"
          style={{ background }}
        />
        <span className="pointer-events-none relative z-10" ref={labelRef}>
          {children}
        </span>
      </button>
    </div>
  );
}

export default MagneticButton;
