import { Button } from "@gameartcraft/ui/components/button";
import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { Check, Eye, EyeOff, Lock } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";

import { change, here, pick, play, useLook } from "../choices";
import type { SkinId } from "../choices";
import { Chrome } from "../frame";
import { parts, point, spells } from "../hud";
import { Sweep } from "../living";
import { useShared } from "../state";

const skins: { id: SkinId; name: string }[] = [
  { id: "brass", name: "Brass" },
  { id: "silver", name: "Silver" },
  { id: "jade", name: "Jade" },
];

/** The window on the bench, in art pixels. */
interface Size {
  w: number;
  h: number;
}
const LEAST: Size = { w: 66, h: 66 };
const MOST: Size = { w: 238, h: 106 };
const START: Size = { w: 142, h: 106 };
/** CSS pixels per art pixel; the page wears the kit at the same size. */
const SCALE = 1.5;
/** A slot with its gap, and the rim of the window around all of them. */
const PITCH = 38;
const RIM = 28;
/** A pressed slot is back after this long. */
const WAIT = 2600;

const fit = ({ w, h }: Size): Size => ({
  w: Math.round(Math.min(MOST.w, Math.max(LEAST.w, w))),
  h: Math.round(Math.min(MOST.h, Math.max(LEAST.h, h))),
});
const countIn = (length: number) =>
  Math.max(1, Math.floor((length - RIM + 2) / PITCH));

/** The page wears the same window, so it grows along. */
function stretchPage(width: number) {
  document
    .querySelector<HTMLElement>(".overlay")
    ?.style.setProperty(
      "--stretch",
      ((width - LEAST.w) / (MOST.w - LEAST.w)).toFixed(3)
    );
}

/** On arrival the window shows once by itself what the corner does. */
function useOpening(show: (size: Size) => void) {
  const isHere = useShared(here, (state) => state === "hud");
  const isStill = useStaticMotion();
  const isDone = useRef(false);
  const showRef = useRef(show);
  useEffect(() => {
    showRef.current = show;
  });
  useGSAP(
    () => {
      if (!isHere || isStill || isDone.current) {
        return;
      }
      const way = { t: 0 };
      gsap.to(way, {
        t: 1,
        delay: 0.9,
        duration: 2.6,
        ease: "none",
        onUpdate: () => {
          if (isDone.current) {
            return;
          }
          const { t } = way;
          const wave = Math.sin(t * Math.PI) ** 2;
          showRef.current(
            fit({
              w: START.w + (MOST.w - START.w) * wave,
              h: START.h - 40 * Math.sin(t * Math.PI * 2) ** 2 * (1 - t),
            })
          );
        },
        onComplete: () => {
          isDone.current = true;
        },
      });
    },
    { dependencies: [isHere, isStill], revertOnUpdate: true }
  );
  return () => {
    isDone.current = true;
  };
}

/** One skill slot in its three states; a press takes it through them. */
function BenchSlot({
  icon,
  name,
  isLocked,
  onState,
}: {
  icon: string;
  name: string;
  isLocked: boolean;
  onState: (state: string) => void;
}) {
  const [since, setSince] = useState(0);
  const isStill = useStaticMotion();
  const face = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (since === 0) {
      return () => null;
    }
    const timer = window.setTimeout(() => {
      setSince(0);
      onState(`${name}: ready`);
    }, WAIT);
    return () => {
      window.clearTimeout(timer);
    };
  }, [since, name, onState]);
  let state = since > 0 ? "waiting" : "ready";
  if (isLocked) {
    state = "unavailable";
  }
  return (
    <li>
      <button
        aria-label={`${name}, ${state}`}
        data-state={state}
        onClick={() => {
          onState(`${name}: ${state === "ready" ? "waiting" : state}`);
          if (state === "ready") {
            setSince(performance.now());
          } else if (!isStill) {
            face.current?.animate(
              [0, -4, 4, -2, 0].map((x) => ({ translate: `${x}px 0` })),
              { duration: 240, easing: "steps(5)" }
            );
          }
        }}
        ref={face}
        type="button"
      >
        <Chrome part={since > 0 ? "slot-on" : "slot"} />
        <img
          alt=""
          height={56}
          src={`/art/world/hud/icon-${icon}.webp`}
          width={56}
        />
        {since > 0 ? <Sweep since={since} span={WAIT} /> : null}
        {isLocked ? (
          <Lock aria-hidden="true" size={22} strokeWidth={3} />
        ) : null}
      </button>
    </li>
  );
}

/** A real window of the kit: pull its corner, press its slots. */
function Bench() {
  const [size, setSize] = useState(START);
  const [isPulled, setIsPulled] = useState(false);
  const [note, setNote] = useState("Pull the corner. Press a slot.");
  const pull = useRef<{ x: number; y: number; size: Size } | null>(null);
  const show = (next: Size) => {
    setSize(next);
    stretchPage(next.w);
  };
  const stop = useOpening(show);
  const resize = (next: Size) => {
    stop();
    const fitted = fit(next);
    show(fitted);
    setNote(
      `9-slice, ${fitted.w} × ${fitted.h}. The corners keep every pixel.`
    );
  };
  const drag = ({ clientX, clientY }: PointerEvent) => {
    if (pull.current) {
      const { x, y, size: from } = pull.current;
      // The window stays in the middle, so its edge follows at half speed.
      resize({
        w: from.w + ((clientX - x) * 2) / SCALE,
        h: from.h + ((clientY - y) * 2) / SCALE,
      });
    }
  };
  const letGo = () => {
    pull.current = null;
    setIsPulled(false);
  };
  const nudge = (event: KeyboardEvent) => {
    const steps: Record<string, [number, number] | undefined> = {
      ArrowLeft: [-PITCH / 2, 0],
      ArrowRight: [PITCH / 2, 0],
      ArrowUp: [0, -PITCH / 2],
      ArrowDown: [0, PITCH / 2],
    };
    const step = steps[event.key];
    if (step !== undefined) {
      event.preventDefault();
      resize({ w: size.w + step[0], h: size.h + step[1] });
    }
  };
  const count = countIn(size.w) * countIn(size.h);
  return (
    <>
      <div className="bench">
        <div
          className="bench-window"
          data-pulled={isPulled}
          style={{ width: size.w * 2, height: size.h * 2 }}
        >
          <Chrome part="window" />
          <ul aria-label="Skill slot states">
            {spells.slice(0, count).map(({ icon, name }, index) => (
              <BenchSlot
                icon={icon}
                isLocked={count > 2 && index === count - 1}
                key={icon}
                name={name}
                onState={setNote}
              />
            ))}
          </ul>
          <i aria-hidden="true" className="cuts" />
          <span className="corner">
            <Chrome part="grip" />
            <input
              aria-label="Window size"
              aria-valuetext={`${size.w} by ${size.h}`}
              max={MOST.w}
              min={LEAST.w}
              onChange={({ currentTarget }) => {
                // The pointer pulls both ways, so its own value counts for nothing.
                if (!pull.current) {
                  resize({ w: Number(currentTarget.value), h: size.h });
                }
              }}
              onKeyDown={nudge}
              onLostPointerCapture={letGo}
              onPointerDown={(event) => {
                stop();
                event.currentTarget.setPointerCapture(event.pointerId);
                pull.current = { x: event.clientX, y: event.clientY, size };
                setIsPulled(true);
              }}
              onPointerMove={drag}
              onPointerUp={letGo}
              type="range"
              value={size.w}
            />
          </span>
        </div>
      </div>
      <p aria-live="polite" className="bench-note">
        {note}
      </p>
    </>
  );
}

/** The parts of the kit; the page itself wears them. */
export function Hud() {
  const hasKit = useLook("kit");
  const skin = useShared(play, (state) => state.skin);
  const [pointed, setPointed] = useState<(typeof parts)[number] | null>(null);
  const show = (part: (typeof parts)[number] | null) => {
    setPointed(part);
    point(part?.id ?? null);
  };
  return (
    <div className="surface kit">
      <header>
        <h3>{pointed?.name ?? "Interface kit"}</h3>
        <output className="data">
          {pointed?.size ?? `${hasKit ? parts.length : 0} of 8 approved`}
        </output>
      </header>
      <Bench />
      <fieldset aria-label="Finish" className="finishes">
        {skins.map(({ id, name }) => (
          <button
            aria-pressed={skin === id}
            key={id}
            onClick={() => {
              change({ skin: id });
            }}
            style={{
              ["--art" as string]: `url(/art/world/hud/${id}/window.webp)`,
            }}
            type="button"
          >
            {name}
          </button>
        ))}
      </fieldset>
      <div className="kit-row">
        <ul aria-label="Parts" className="pips">
          {parts.map((part) => (
            <li key={part.id}>
              <button
                aria-label={part.name}
                disabled={!hasKit}
                onBlur={() => {
                  show(null);
                }}
                onClick={() => {
                  show(part);
                }}
                onFocus={() => {
                  show(part);
                }}
                onPointerEnter={() => {
                  show(part);
                }}
                onPointerLeave={() => {
                  show(null);
                }}
                type="button"
              >
                <Check aria-hidden="true" size={12} strokeWidth={4} />
              </button>
            </li>
          ))}
        </ul>
        <Button
          aria-pressed={hasKit}
          onClick={() => {
            pick({ kit: !hasKit });
          }}
          variant={hasKit ? "secondary" : "default"}
        >
          {hasKit ? <EyeOff /> : <Eye />}
          {hasKit ? "Take it off" : "Put it on"}
        </Button>
      </div>
    </div>
  );
}
