import { Button } from "@gameartcraft/ui/components/button";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Layers, Layers2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FocusEvent } from "react";

import {
  useFrameLoop,
  useStaticMotion,
} from "@/features/product/ui/motion/motion-control";

import { useLook } from "./choices";
import { owlColours } from "./colour";
import { loadImage, repaint } from "./images";
import type { Picture } from "./images";
import { Lair } from "./lair";
import { Constellations } from "./stars";
import { LAYERS, MOODS, Paints, useMoods, Village, Weather } from "./valley";

/** The visitor's own owl, on its way over the valley. */
function Courier() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const sheet = useRef<Picture | null>(null);
  const owl = useLook("owl");
  const feather = useLook("feather");
  const bag = useLook("bag");
  const recolour = useMemo(
    () => owlColours(owl, feather, bag),
    [owl, feather, bag]
  );
  const draw = (frame: number) => {
    const context = canvas.current?.getContext("2d");
    if (!context || !sheet.current) {
      return;
    }
    context.clearRect(0, 0, 64, 64);
    const row = owl === 0 ? 8 : owl * 2 + 1;
    context.drawImage(
      sheet.current,
      frame * 64,
      row * 64,
      64,
      64,
      0,
      0,
      64,
      64
    );
  };
  useEffect(() => {
    let isActive = true;
    const load = async () => {
      const image = await loadImage("owls");
      if (isActive) {
        sheet.current = repaint(image, recolour);
        draw(2);
      }
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- The sky stays empty.
    load().catch(() => null);
    return () => {
      isActive = false;
    };
  });
  useFrameLoop(
    (time) => {
      draw(Math.floor(time / 90) % 8);
      return true;
    },
    { target: canvas }
  );
  return <canvas className="courier" height={64} ref={canvas} width={64} />;
}

/** Tabbing in from the shelves lands on the finished view, not mid-fade. */
function settle({ currentTarget, target }: FocusEvent<HTMLElement>) {
  const valley = currentTarget.parentElement;
  if (valley && target.matches(":focus-visible")) {
    const top = valley.getBoundingClientRect().top + scrollY + innerHeight;
    if (scrollY < top) {
      scrollTo({ top, behavior: "instant" });
    }
  }
}

/** The last scene is itself a layered picture, open for a look inside. */
export function Ending() {
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const isStill = useStaticMotion();
  const [isNear, setIsNear] = useState(false);
  const [isApart, setIsApart] = useState(false);
  const { mood, setMood, shown } = useMoods(isNear);

  useGSAP(
    () => {
      // The drawings come in while the visitor is still a few screens away.
      ScrollTrigger.create({
        trigger: root.current,
        start: "top bottom+=250%",
        end: () => ScrollTrigger.maxScroll(window) + 1000,
        onToggle: ({ isActive }) => {
          if (isActive) {
            setIsNear(true);
          }
        },
      });
      // An end past the page keeps both on at the very last pixel.
      ScrollTrigger.create({
        trigger: root.current,
        start: "top top-=40%",
        end: () => ScrollTrigger.maxScroll(window) + 1000,
        toggleClass: { targets: ".world", className: "is-ending" },
      });
      ScrollTrigger.create({
        trigger: ".lair",
        start: "top 85%",
        end: () => ScrollTrigger.maxScroll(window) + 1000,
        toggleClass: { targets: ".world", className: "is-grounded" },
      });
      // The shelves go dark and the valley comes up in the same place.
      const dusk = {
        trigger: ".walk",
        start: () => `bottom bottom+=${innerHeight * 0.85}`,
        end: () => `bottom bottom+=${innerHeight * 0.1}`,
      };
      ScrollTrigger.create({
        ...dusk,
        end: () => ScrollTrigger.maxScroll(window) + 1000,
        toggleClass: { targets: ".world", className: "is-night" },
      });
      gsap
        .timeline({
          defaults: { ease: "none" },
          scrollTrigger: { ...dusk, scrub: true },
        })
        // Opacity alone keeps the heading available to screen readers.
        .to("#export > div", { opacity: 0, duration: 0.35 })
        .to(".nightfall", { opacity: 1, duration: 0.5 }, 0.1)
        .fromTo(
          stage.current,
          { opacity: 0 },
          { opacity: 1, duration: 0.45 },
          0.3
        )
        .to({}, { duration: 0.25 });
      const scene = stage.current;
      if (!scene || isStill) {
        return () => null;
      }
      gsap.fromTo(
        scene,
        { "--rise": 2.4 },
        {
          "--rise": 0,
          ease: "power1.out",
          scrollTrigger: { ...dusk, scrub: 0.4 },
        }
      );
      const state = { drift: 0 };
      const glide = gsap.quickTo(state, "drift", {
        duration: 0.7,
        ease: "power3.out",
        onUpdate: () => {
          scene.style.setProperty("--drift", state.drift.toFixed(4));
        },
      });
      // Moving looks around a little; dragging pulls the layers apart.
      let from: { x: number; drift: number } | null = null;
      const press = (event: PointerEvent) => {
        if (
          event.target instanceof Element &&
          event.target.closest(".layers")
        ) {
          return;
        }
        from = { x: event.clientX, drift: state.drift };
        scene.dataset.held = "true";
      };
      const move = ({ clientX, pointerType }: PointerEvent) => {
        if (from) {
          const next = from.drift - ((clientX - from.x) / innerWidth) * 2.4;
          glide(Math.max(-1, Math.min(1, next)));
        } else if (pointerType === "mouse") {
          glide((clientX / innerWidth - 0.5) * 0.7);
        }
      };
      const release = () => {
        from = null;
        delete scene.dataset.held;
      };
      scene.addEventListener("pointerdown", press);
      window.addEventListener("pointermove", move, { passive: true });
      window.addEventListener("pointerup", release);
      window.addEventListener("pointercancel", release);
      return () => {
        scene.removeEventListener("pointerdown", press);
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", release);
        window.removeEventListener("pointercancel", release);
      };
    },
    { dependencies: [isStill], revertOnUpdate: true }
  );

  return (
    <footer className="ending" ref={root}>
      <div className="valley">
        <div
          className="stage-deep"
          data-apart={isApart}
          data-mood={shown.at(-1)}
          onFocus={settle}
          ref={stage}
        >
          {LAYERS.map(({ id, name }, index) => (
            <div
              aria-hidden="true"
              className="sheet"
              key={id}
              style={{ ["--n" as string]: index }}
            >
              <div className={`depth depth-${id}`}>
                <Paints layer={id} moods={shown} />
                {id === "far" ? <p className="wordmark">GameArtCraft</p> : null}
                {id === "sky" ? (
                  <>
                    <Constellations stage={stage} />
                    <i className="comet" />
                    <Courier />
                  </>
                ) : null}
                {id === "near" ? <Village moods={shown} /> : null}
              </div>
              <b>{name}</b>
            </div>
          ))}
          <Weather mood={shown.at(-1)} />
          <div className="surface layers">
            <ToggleGroup
              aria-label="Light over the valley"
              onValueChange={([next]) => {
                const chosen = MOODS.find((name) => name === next);
                if (chosen) {
                  setMood(chosen);
                }
              }}
              value={[mood]}
            >
              {MOODS.map((name) => (
                <ToggleGroupItem key={name} value={name}>
                  <i aria-hidden="true" />
                  {name}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <div>
              <Button
                aria-pressed={isApart}
                onClick={() => {
                  setIsApart(!isApart);
                }}
                variant="secondary"
              >
                {isApart ? <Layers2 /> : <Layers />}
                {isApart ? "Put it back together" : "Pull the layers apart"}
              </Button>
              <p>
                {isApart
                  ? "Five drawings make this one picture."
                  : "Click the sky to hang a star."}
              </p>
            </div>
          </div>
        </div>
      </div>
      <Lair />
    </footer>
  );
}
