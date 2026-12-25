import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { CSSProperties, KeyboardEvent } from "react";
import { createPortal } from "react-dom";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";

import { here } from "./choices";
import { arrived, delivery, isUp, pad, taps } from "./engine-state";
import type { Format } from "./engine-state";
import { plan } from "./harbour-layout";
import type { Rect } from "./harbour-layout";
import { drop, press, release } from "./harbour-pilot";
import type { Key } from "./harbour-pilot";
import { useShared } from "./state";
import { pixelSize } from "./use-walk";

/** What stands behind the gate and what a click there does, in words. */
const WORDS: Record<Format, { shows: string; act: string }> = {
  PNG: {
    shows: "the owl, the astronomer and the cauldron, one framed picture each",
    act: "swing the pictures",
  },
  Sheet: {
    shows: "the twelve frames of the flying owl on one strip, and the owl",
    act: "make the owl dive",
  },
  "Godot 4": {
    shows:
      "a small game: the wizard runs for coins, slimes and a flag, and the owl flies along",
    act: "play",
  },
  Aseprite: {
    shows: "the layers of the owl, which slide together into one picture",
    act: "spread the layers",
  },
};
const HINT = "Arrows run and jump, Space casts";

const CODES: Partial<Record<string, Key>> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
  KeyA: "left",
  KeyD: "right",
  KeyW: "up",
  KeyS: "down",
  Space: "a",
};
/** Keys for a thumb, on the steps of the gate. */
const THUMBS = [
  { key: "left", sign: "M15 5 7 12l8 7z" },
  { key: "right", sign: "m9 5 8 7-8 7z" },
  {
    key: "a",
    sign: "m12 3 2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4z",
  },
  { key: "up", sign: "m5 15 7-8 7 8z" },
] as const;

const cssOf = ({ x, y, w, h }: Rect, size: number): CSSProperties => ({
  left: x * size,
  top: y * size,
  width: w * size,
  height: h * size,
});

/** Lies over the opening, so it takes the focus, the keys and the fingers. */
function Opening({ walk }: { walk: Element }) {
  const { format, revision } = useShared(arrived, (state) => state);
  const isOld = useShared(delivery, ({ newest }) => newest !== revision);
  const isStill = useStaticMotion();
  const body = useRef<HTMLButtonElement>(null);
  const [isTaken, setIsTaken] = useState(false);
  const [, setSize] = useState("");
  const isGame = format === "Godot 4";
  const isPlaying = isTaken && isGame;
  useEffect(() => {
    // A new size draws the gate again, in its new place.
    const measure = () => {
      setSize(`${innerWidth} ${innerHeight}`);
    };
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("resize", measure);
      drop(pad);
    };
  }, []);
  const size = pixelSize();
  const { mouth, dock } = plan(
    Math.ceil(innerWidth / size) + 1,
    Math.ceil(innerHeight / size) + 1,
    size
  );
  const { shows, act } = WORDS[format];
  const take = () => {
    body.current?.focus({ preventScroll: true });
    setIsTaken(true);
  };
  const leave = () => {
    drop(pad);
    setIsTaken(false);
  };
  const steer = (event: KeyboardEvent, isDown: boolean) => {
    if (event.code === "Escape" && isDown && isPlaying) {
      leave();
      return;
    }
    const key = CODES[event.code];
    const hasModifier = event.metaKey || event.ctrlKey || event.altKey;
    if (!key || !isPlaying || hasModifier) {
      return;
    }
    // From the first click on, these keys belong to the game.
    event.preventDefault();
    if (isDown) {
      press(pad, key, performance.now());
    } else {
      release(pad, key, performance.now());
    }
  };
  const help = isGame
    ? `Press Enter to play. ${HINT}. Escape gives the keys back to the page.`
    : `Press Enter to ${act}.`;
  const verb = dock ? "Click" : "Tap";
  return createPortal(
    <div
      className="gateway"
      data-playing={isPlaying}
      style={cssOf(mouth, size)}
    >
      <button
        aria-label={`Gate to your engine, ${format}. Behind it: ${shows}.${
          isOld ? " The owl in it is out of date." : ""
        }${isStill ? "" : ` ${help}`}`}
        aria-pressed={isGame ? isPlaying : undefined}
        className="gateway-body"
        disabled={isStill}
        onBlur={leave}
        onClick={({ clientX, clientY, detail }) => {
          take();
          // Enter also clicks, but it has no place on the screen.
          const [x, y] =
            detail > 0
              ? [clientX / size, clientY / size]
              : [mouth.x + mouth.w / 2, mouth.y + mouth.h / 2];
          taps.push([x, y]);
        }}
        onKeyDown={(event) => {
          steer(event, true);
        }}
        onKeyUp={(event) => {
          steer(event, false);
        }}
        ref={body}
        type="button"
      />
      {isStill ? null : (
        <p aria-hidden="true" className="gateway-hint">
          {isPlaying ? `${HINT}, Esc leaves` : `${verb} the gate to ${act}`}
        </p>
      )}
      {isPlaying ? (
        <div aria-hidden="true" className="gateway-thumbs">
          {THUMBS.map(({ key, sign }) => (
            <span
              key={key}
              onLostPointerCapture={() => {
                release(pad, key, performance.now());
              }}
              onPointerDown={(event) => {
                // The opening keeps the focus, so the game goes on.
                event.preventDefault();
                event.currentTarget.setPointerCapture(event.pointerId);
                press(pad, key, performance.now());
              }}
              onPointerUp={() => {
                release(pad, key, performance.now());
              }}
            >
              <svg viewBox="0 0 24 24">
                <path d={sign} fill="currentColor" />
              </svg>
            </span>
          ))}
        </div>
      ) : null}
    </div>,
    walk
  );
}

const still = () => () => null;
const findWalk = () => document.querySelector(".walk");
const nowhere = () => null;

/** The gate works while it is there; leaving it hands the game back. */
export function HarbourPad() {
  const isRisen = useShared(isUp, (state) => state);
  const isHere = useShared(here, (state) => state === "export");
  // The written page knows no elements yet, so the pad waits for the browser.
  const walk = useSyncExternalStore(still, findWalk, nowhere);
  return isHere && isRisen && walk && <Opening walk={walk} />;
}
