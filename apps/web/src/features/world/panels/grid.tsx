import { Slider } from "@gameartcraft/ui/components/slider";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { useRef, useState } from "react";
import type { CSSProperties, PointerEvent } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";

import { useLook } from "../choices";
import { ORIGINALS, Sprite } from "../sprite";

type View = "Source" | "Lens" | "Prepared";
const views: View[] = ["Source", "Lens", "Prepared"];

/** The generated picture under a lens that shows its repaired pixels. */
export function Grid() {
  const root = useRef<HTMLDivElement>(null);
  const isStill = useStaticMotion();
  const owl = useLook("owl");
  const [view, setView] = useState<View>("Lens");
  const [at, setAt] = useState({ x: 50, y: 60 });
  const drift = useRef<gsap.core.Tween | null>(null);

  useGSAP(
    () => {
      if (isStill) {
        return;
      }
      const spot = { turn: 0 };
      // Until a hand takes over, the lens looks the owl up and down.
      drift.current = gsap.to(spot, {
        turn: Math.PI * 2,
        duration: 7,
        ease: "none",
        repeat: -1,
        onUpdate: () => {
          setAt({
            x: 50 + Math.sin(spot.turn) * 20,
            y: 62 - Math.cos(spot.turn) * 20,
          });
        },
        scrollTrigger: {
          trigger: root.current,
          start: "top 90%",
          end: "bottom top",
          toggleActions: "play pause resume pause",
        },
      });
    },
    { dependencies: [isStill], scope: root }
  );

  const take = (next: { x: number; y: number }) => {
    drift.current?.kill();
    setAt(next);
  };
  const follow = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    take({
      x: ((event.clientX - box.left) / box.width) * 100,
      y: ((event.clientY - box.top) / box.height) * 100,
    });
  };
  const style: CSSProperties & Record<"--x" | "--y", string> = {
    "--x": `${at.x}%`,
    "--y": `${at.y}%`,
  };
  return (
    <div className="surface editor">
      <header>
        <ToggleGroup
          aria-label="Picture"
          onValueChange={([next]) => {
            const known = views.find((name) => name === next);
            if (known) {
              setView(known);
            }
          }}
          value={[view]}
        >
          {views.map((name) => (
            <ToggleGroupItem key={name} value={name}>
              {name}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <span className="data">64 × 64</span>
      </header>
      <div
        className="stage"
        data-view={view}
        onPointerMove={follow}
        ref={root}
        style={style}
      >
        <img
          alt="The owl as generated, with uneven pixels on a flat pink background"
          height={384}
          src={ORIGINALS[owl]}
          width={384}
        />
        <div aria-hidden="true" className="stage-fixed checker">
          <Sprite cell={64} row={owl * 2} scale={6} sheet="owls" />
        </div>
        <i aria-hidden="true" className="lens" />
      </div>
      <div className="sizes">
        <span className="checker">
          <Sprite cell={64} row={owl * 2} scale={1} sheet="owls" />
        </span>
        <span className="checker">
          <Sprite cell={64} row={owl * 2} scale={2} sheet="owls" />
        </span>
        <div>
          <p className="data">Generated at 1254 × 1254</p>
          <Slider
            aria-label="Lens position"
            max={100}
            min={0}
            onValueChange={(value) => {
              take({ x: [value].flat().at(0) ?? 50, y: 60 });
            }}
            value={[Math.round(at.x)]}
          />
        </div>
      </div>
    </div>
  );
}
