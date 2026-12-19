import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { useRef } from "react";

import { MotionStopButton } from "@/features/product/ui/components/motion-stop-button/motion-stop-button";
import {
  useFrameLoop,
  useStaticMotion,
} from "@/features/product/ui/motion/motion-control";

import type { LabMeta } from "../lab-registry";

export const meta: LabMeta = {
  title: "Motion stop button",
  kind: "own",
  source: "own (GSAP + Canvas 2D)",
  note: "Toggles the global stop: the GSAP bar and the canvas loop below halt and show their finished state.",
};

const SIZE = 160;
const CELL = 8;

export default function MotionStopButtonLab() {
  const scope = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isStatic = useStaticMotion();

  useGSAP(
    () => {
      if (isStatic) {
        gsap.set(".lab-bar", { scaleX: 1 });
        return;
      }
      gsap.fromTo(
        ".lab-bar",
        { scaleX: 0 },
        {
          scaleX: 1,
          duration: 2,
          ease: "steps(16)",
          repeat: -1,
          repeatDelay: 0.4,
        }
      );
    },
    { dependencies: [isStatic], revertOnUpdate: true, scope }
  );

  const drawSweep = (phase: number) => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) {
      return;
    }
    ctx.clearRect(0, 0, SIZE, SIZE);
    for (let y = 0; y < SIZE; y += CELL) {
      for (let x = 0; x < SIZE; x += CELL) {
        const lit = (x + y) / (SIZE * 2) <= phase;
        ctx.fillStyle = lit ? "#d4d4d4" : "#262626";
        ctx.fillRect(x, y, CELL - 1, CELL - 1);
      }
    }
  };

  useFrameLoop(
    (time) => {
      drawSweep((time / 2000) % 1);
    },
    { target: canvasRef }
  );

  useGSAP(
    () => {
      if (isStatic) {
        drawSweep(1);
      }
    },
    { dependencies: [isStatic] }
  );

  return (
    <div className="space-y-6" ref={scope}>
      <MotionStopButton />
      <div className="h-3 w-64 overflow-hidden rounded-sm bg-neutral-800">
        <div className="lab-bar h-full w-full origin-left bg-neutral-200" />
      </div>
      <canvas
        className="block [image-rendering:pixelated]"
        height={SIZE}
        ref={canvasRef}
        width={SIZE}
      />
    </div>
  );
}
