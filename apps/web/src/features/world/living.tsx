import { useEffect, useRef } from "react";
import type { RefObject } from "react";

import {
  useFrameLoop,
  useStaticMotion,
} from "@/features/product/ui/motion/motion-control";

import { mood } from "./hero-state";
import type { Mood } from "./hero-state";
import { loadImage } from "./images";
import type { Picture } from "./images";

/** Edge of an icon, in art pixels. */
const ICON = 28;
const SHADE = "rgba(10, 9, 28, 0.78)";
/** Hands of the clock per turn; every one uncovers a wedge of whole pixels. */
const STEPS = 40;

/** Angle of every pixel, clockwise from the top, as a share of a turn. */
const wedge = Array.from({ length: ICON * ICON }, (_, index) => {
  const x = (index % ICON) - ICON / 2 + 0.5;
  const y = Math.floor(index / ICON) - ICON / 2 + 0.5;
  return (Math.atan2(x, -y) / (Math.PI * 2) + 1) % 1;
});

/** The dark that a clock hand wipes off an icon, pixel by pixel. */
export function Sweep({
  since,
  span,
  isFalling = false,
  isEndless = false,
}: {
  since: number;
  span: number;
  /** A potion runs out: the dark grows instead. */
  isFalling?: boolean;
  /** Starts over at the end, to show what waiting looks like. */
  isEndless?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const last = useRef(-1);
  const paint = (share: number) => {
    const context = canvas.current?.getContext("2d");
    const step = Math.floor(Math.min(1, share) * STEPS);
    if (!context || step === last.current) {
      return;
    }
    last.current = step;
    context.clearRect(0, 0, ICON, ICON);
    if (step >= STEPS) {
      return;
    }
    const edge = step / STEPS;
    for (const [index, angle] of wedge.entries()) {
      if (isFalling ? angle >= edge : angle < edge) {
        continue;
      }
      // The hand itself is a bright line of pixels.
      const isHand = Math.abs(angle - edge) < 0.012 && !isFalling;
      context.fillStyle = isHand ? "#fff3c4" : SHADE;
      context.fillRect(index % ICON, Math.floor(index / ICON), 1, 1);
    }
  };
  const isStill = useStaticMotion();
  const wake = useFrameLoop(() => {
    const past = (performance.now() - since) / span;
    const share = isEndless ? past % 1 : past;
    paint(share);
    return share < 1;
  });
  useEffect(() => {
    last.current = -1;
    if (isStill) {
      paint(isEndless ? 0.4 : Number(!isFalling));
    }
    wake();
  });
  return (
    <canvas
      aria-hidden="true"
      className="sweep"
      height={ICON}
      ref={canvas}
      width={ICON}
    />
  );
}

const FACES: Record<Exclude<Mood, "calm">, number> = {
  wince: 3,
  grin: 4,
  cast: 5,
};

function faceAt(time: number) {
  const { is, until } = mood.state;
  if (is !== "calm" && time < until) {
    return FACES[is];
  }
  // A blink every few seconds, now and then a double one.
  const beat = time % 5200;
  const blink = beat < 260 ? beat : beat - 420;
  if (blink < 0 || blink > 210 || (beat > 420 && time % 15_600 > 5200)) {
    return 0;
  }
  return blink > 60 && blink < 150 ? 2 : 1;
}

/** The old wizard in his ring: he blinks, winces, grins and casts. */
export function Face() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const sheet = useRef<Picture | null>(null);
  const last = useRef(-1);
  const paint = (frame: number) => {
    const context = canvas.current?.getContext("2d");
    if (context && sheet.current && frame !== last.current) {
      last.current = frame;
      context.drawImage(sheet.current, frame * 48, 0, 48, 48, 0, 0, 48, 48);
    }
  };
  const paintRef: RefObject<typeof paint> = useRef(paint);
  useEffect(() => {
    let isActive = true;
    const load = async () => {
      const image = await loadImage("hud/faces");
      if (isActive) {
        sheet.current = image;
        paintRef.current(0);
      }
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- The ring stays empty.
    load().catch(() => null);
    return () => {
      isActive = false;
    };
  }, []);
  useFrameLoop(() => {
    paint(faceAt(performance.now()));
    return true;
  });
  return (
    <canvas
      aria-hidden="true"
      className="unit-face"
      height={48}
      ref={canvas}
      width={48}
    />
  );
}

/** Views of the wizard in `hero.webp`: eight sides in the sixth row. */
const VIEW = { cell: 80, row: 5, count: 8 };

/** The dressed wizard; he turns round once when his clothes change. */
export function Doll({ worn }: { worn: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const sheet = useRef<Picture | null>(null);
  const turnedAt = useRef(-Infinity);
  const known = useRef(worn);
  const paint = (view: number) => {
    const context = canvas.current?.getContext("2d");
    if (context && sheet.current) {
      const { cell, row } = VIEW;
      context.clearRect(0, 0, cell, cell);
      context.drawImage(
        sheet.current,
        view * cell,
        row * cell,
        cell,
        cell,
        0,
        0,
        cell,
        cell
      );
    }
  };
  const paintRef = useRef(paint);
  const wake = useFrameLoop(() => {
    const view = Math.floor((performance.now() - turnedAt.current) / 85);
    paint(view < VIEW.count ? view : 0);
    return view < VIEW.count;
  });
  useEffect(() => {
    let isActive = true;
    const load = async () => {
      const image = await loadImage("hero");
      if (isActive) {
        sheet.current = image;
        paintRef.current(0);
      }
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- The dais stays empty.
    load().catch(() => null);
    return () => {
      isActive = false;
    };
  }, []);
  useEffect(() => {
    if (known.current !== worn) {
      known.current = worn;
      turnedAt.current = performance.now();
      wake();
    }
  }, [worn, wake]);
  return (
    <canvas
      aria-hidden="true"
      height={VIEW.cell}
      ref={canvas}
      width={VIEW.cell}
    />
  );
}
