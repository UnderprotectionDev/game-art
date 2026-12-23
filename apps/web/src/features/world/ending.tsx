import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Eye, EyeOff } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FocusEvent } from "react";

import {
  useFrameLoop,
  useStaticMotion,
} from "@/features/product/ui/motion/motion-control";

import { useLook } from "./choices";
import { owlColours } from "./colour";
import { noise } from "./draw";
import { loadImage, repaint } from "./images";
import type { Picture } from "./images";
import { Lair } from "./lair";
import { Cutout, Sprite } from "./sprite";
import { Constellations } from "./stars";

const layers = [
  { id: "sky", name: "Sky" },
  { id: "far", name: "Mountains" },
  { id: "academy", name: "Academy" },
  { id: "forest", name: "Forest" },
  { id: "near", name: "Ground" },
] as const;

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

/** What stands on the ridge, back to front. */
const VILLAGE = [
  { kind: "potion-shop", left: 33 },
  { kind: "maple", left: 76 },
  { kind: "fountain", left: 71 },
  { kind: "street-lamp", left: 52 },
  { kind: "well", left: 14 },
  { kind: "chest", left: 43 },
];

const PANES = 14;

/** Lamps come on behind the windows, a few rooms at a time. */
function Windows() {
  return Array.from({ length: PANES }, (_, index) => (
    <i
      key={index}
      style={{
        clipPath: `inset(0 ${100 - ((index + 1) * 100) / PANES}% 0 ${(index * 100) / PANES}%)`,
        transitionDelay: `${Math.round(noise(index, 3) * 2600)}ms`,
        animationDelay: `${Math.round(noise(index, 9) * -7000)}ms`,
      }}
    />
  ));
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
  const [hidden, setHidden] = useState<string[]>([]);
  const [sky, setSky] = useState("Night");

  useGSAP(
    () => {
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

  const isShown = (id: string) => !hidden.includes(id);
  return (
    <footer className="ending" ref={root}>
      <div className="valley">
        <div className="stage-deep" onFocus={settle} ref={stage}>
          {layers.map(({ id }) => (
            <div
              aria-hidden="true"
              className={`depth depth-${id}`}
              data-hidden={!isShown(id)}
              data-sky={sky}
              key={id}
            >
              {id === "far" ? <p className="wordmark">GameArtCraft</p> : null}
              {id === "sky" ? (
                <>
                  <Constellations stage={stage} />
                  <i className="comet" />
                  <Courier />
                </>
              ) : null}
              {id === "academy" ? <Windows /> : null}
              {id === "near" ? (
                <div className="ridge">
                  {VILLAGE.map(({ kind, left }) => (
                    <span key={kind} style={{ left: `${left}%` }}>
                      <Cutout kind={kind} />
                    </span>
                  ))}
                  <span className="ridge-wizard">
                    <Sprite
                      cell={80}
                      column={2}
                      row={5}
                      scale={1}
                      sheet="hero"
                    />
                  </span>
                </div>
              ) : null}
            </div>
          ))}
          <div className="surface layers">
            <p>Click the sky to hang a star. Drag to pull the layers apart.</p>
            <ul>
              {layers.map(({ id, name }) => (
                <li key={id}>
                  <button
                    aria-pressed={isShown(id)}
                    onClick={() => {
                      setHidden((current) =>
                        current.includes(id)
                          ? current.filter((other) => other !== id)
                          : [...current, id]
                      );
                    }}
                    type="button"
                  >
                    {isShown(id) ? <Eye size={16} /> : <EyeOff size={16} />}
                    {name}
                  </button>
                </li>
              ))}
            </ul>
            <ToggleGroup
              aria-label="Sky"
              onValueChange={([next]) => {
                if (typeof next === "string") {
                  setSky(next);
                }
              }}
              value={[sky]}
            >
              {["Night", "Dawn"].map((name) => (
                <ToggleGroupItem key={name} value={name}>
                  {name}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        </div>
      </div>
      <Lair />
    </footer>
  );
}
