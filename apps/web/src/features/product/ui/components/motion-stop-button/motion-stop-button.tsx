import { Pause, Play } from "lucide-react";
import type { ReactNode } from "react";

import {
  setMotionStopped,
  useMotionStopped,
} from "@/features/product/ui/motion/motion-control";

// Global motion stop (17 plan 1.2): a native toggle bound to the shared
// motion store. Pressing it pauses the GSAP global timeline and flips
// `useStaticMotion()` so every component renders its finished state;
// `<MotionPolicy>` extends the same switch to Motion (motion/react) trees.

export interface MotionStopButtonProps {
  /** Accessible name; the pressed state is carried by aria-pressed. */
  label?: string;
  /** Visible text while motion runs. Defaults to `label`. */
  stopText?: ReactNode;
  /** Visible text while motion is stopped. Defaults to `label`. */
  resumeText?: ReactNode;
  showIcon?: boolean;
  onStoppedChange?: (stopped: boolean) => void;
  className?: string;
}

export function MotionStopButton({
  label = "Stop motion",
  stopText,
  resumeText,
  showIcon = true,
  onStoppedChange,
  className,
}: MotionStopButtonProps) {
  const isStopped = useMotionStopped();
  const Icon = isStopped ? Play : Pause;
  const text = isStopped ? (resumeText ?? label) : (stopText ?? label);
  return (
    <button
      aria-label={
        typeof text === "string" && text !== label ? label : undefined
      }
      aria-pressed={isStopped}
      // On the first load, so it joins the classes without the class merger.
      className={[
        "inline-flex items-center gap-1.5 rounded border border-neutral-600 px-2 py-1 text-neutral-100 hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-200 aria-pressed:border-neutral-300 aria-pressed:bg-neutral-800",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      onClick={() => {
        setMotionStopped(!isStopped);
        onStoppedChange?.(!isStopped);
      }}
      type="button"
    >
      {showIcon ? <Icon aria-hidden className="size-3.5" /> : null}
      {text}
    </button>
  );
}
