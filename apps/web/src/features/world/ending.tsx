import { Button } from "@gameartcraft/ui/components/button";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Layers, Layers2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FocusEvent } from "react";

import {
  useFrameLoop,
  useStaticMotion,
} from "@/features/product/ui/motion/motion-control";

import { descent } from "./engine-state";
import type { Picture } from "./images";
import { Lair } from "./lair";
import { drawDressed, openWardrobe, ROOM } from "./outfits";
import { feathered, HEIGHT, usePlumage, WIDTH } from "./owl";
import { FRAMES, PACE, poseOf } from "./owl-clips";
import { Constellations } from "./stars";
import { useVillage } from "./use-village";
import { LAYERS, Paints, useMoods } from "./valley";
import { MOODS } from "./village-art";

import "./valley.css";

/** The visitor's own owl, on its way over the valley. */
function Courier() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const sheet = useRef<Picture | null>(null);
  const { owl, feather, outfit } = usePlumage();
  const draw = (frame: number, clock: number) => {
    const context = canvas.current?.getContext("2d");
    if (!context || !sheet.current) {
      return;
    }
    context.clearRect(0, 0, WIDTH, HEIGHT);
    const cell = { owl, clip: "carry", frame, outfit, clock } as const;
    drawDressed(context, sheet.current, cell, ROOM.side, ROOM.top);
  };
  useEffect(() => {
    let isActive = true;
    const load = async () => {
      const [painted] = await Promise.all([
        feathered(owl, feather),
        openWardrobe(),
      ]);
      if (isActive) {
        sheet.current = painted;
        draw(poseOf("carry"), 0);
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
      draw(Math.floor(time / PACE.carry) % FRAMES, time);
      return true;
    },
    { target: canvas }
  );
  return (
    <canvas className="courier" height={HEIGHT} ref={canvas} width={WIDTH} />
  );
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

/** CSS pixels the ground moves for a full look to the side, as in the CSS. */
const GROUND = 300;

/** The last scene is itself a layered picture, open for a look inside. */
export function Ending() {
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const isStill = useStaticMotion();
  const [isNear, setIsNear] = useState(false);
  const [isApart, setIsApart] = useState(false);
  const { mood, setMood, shown } = useMoods(isNear);
  const { back, street, front, open, lean, look, touch } = useVillage(
    stage,
    shown.at(-1)
  );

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
        onToggle: ({ isActive }) => {
          open(isActive);
        },
      });
      gsap
        .timeline({
          defaults: { ease: "none" },
          scrollTrigger: {
            ...dusk,
            scrub: true,
            // The way down leads through the clouds of the harbour.
            onUpdate: ({ progress }) => {
              descent.share = progress;
            },
          },
        })
        // Opacity alone keeps the heading available to screen readers.
        .to("#export > div", { opacity: 0, duration: 0.35 })
        .to(".nightfall", { opacity: 1, duration: 0.3 }, 0.42)
        .fromTo(
          stage.current,
          { opacity: 0 },
          { opacity: 1, duration: 0.3 },
          0.46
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
          lean(state.drift * GROUND);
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
      const move = ({
        clientX,
        clientY,
        pointerType,
        target,
      }: PointerEvent) => {
        if (from) {
          const next = from.drift - ((clientX - from.x) / innerWidth) * 2.4;
          glide(Math.max(-1, Math.min(1, next)));
        } else if (pointerType === "mouse") {
          glide((clientX / innerWidth - 0.5) * 0.7);
          const isOpen =
            scene.dataset.apart !== "true" &&
            target instanceof Node &&
            scene.contains(target);
          scene.toggleAttribute("data-hot", isOpen && look(clientX, clientY));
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
                    <Constellations answer={touch} stage={stage} />
                    <canvas className="feast feast-back" ref={back} />
                    <Courier />
                  </>
                ) : null}
                {id === "near" ? (
                  <canvas className="feast feast-street" ref={street} />
                ) : null}
              </div>
              <b>{name}</b>
            </div>
          ))}
          <canvas
            aria-hidden="true"
            className="feast feast-front"
            ref={front}
          />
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
                  : "Click the sky, a lantern or anyone in the street."}
              </p>
            </div>
          </div>
        </div>
      </div>
      <Lair />
    </footer>
  );
}
