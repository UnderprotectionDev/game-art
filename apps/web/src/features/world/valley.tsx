import { useEffect, useRef, useState } from "react";

import {
  useFrameLoop,
  useStaticMotion,
} from "@/features/product/ui/motion/motion-control";

import { noise } from "./draw";
import { Sprite } from "./sprite";

/** The lights of the last scene; each one is a full set of drawings. */
export const MOODS = ["Night", "Aurora", "Dawn", "Snow"] as const;
export type Mood = (typeof MOODS)[number];

/** Back to front. */
export const LAYERS = [
  { id: "sky", name: "Sky" },
  { id: "far", name: "Mountains" },
  { id: "academy", name: "Academy" },
  { id: "forest", name: "Forest" },
  { id: "near", name: "Ground" },
] as const;
type Layer = (typeof LAYERS)[number]["id"];

const pathOf = (mood: Mood, part: string) =>
  `/art/world/valley/${mood.toLowerCase()}-${part}.webp`;

/** Resolves once every drawing of a mood can be painted at once. */
async function loadMood(mood: Mood) {
  await Promise.all(
    [...LAYERS.map(({ id }) => id), "props"].map(async (part) => {
      const image = new Image();
      image.src = pathOf(mood, part);
      await image.decode();
    })
  );
}

/** How long a new light needs to come up over the old one. */
const FADE = 900;

/** The moods on show: the last one, and the one it covers while it fades. */
export function useMoods(isNear: boolean) {
  const [mood, setMood] = useState<Mood>("Night");
  const [shown, setShown] = useState<Mood[]>([]);
  useEffect(() => {
    if (!isNear) {
      return () => null;
    }
    let isActive = true;
    const show = async () => {
      await loadMood(mood);
      if (isActive) {
        setShown((current) => [
          ...current.filter((other) => other !== mood).slice(-1),
          mood,
        ]);
      }
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- The old light stays.
    show().catch(() => null);
    return () => {
      isActive = false;
    };
  }, [isNear, mood]);
  // The covered light goes once the new one is fully up.
  useEffect(() => {
    if (shown.length < 2) {
      return () => null;
    }
    const timer = window.setTimeout(() => {
      setShown((current) => current.slice(-1));
    }, FADE);
    return () => {
      window.clearTimeout(timer);
    };
  }, [shown]);
  return { mood, setMood, shown };
}

export function Paints({ moods, layer }: { moods: Mood[]; layer: Layer }) {
  return moods.map((mood) => (
    <i
      className="paint"
      key={mood}
      style={{ backgroundImage: `url(${pathOf(mood, layer)})` }}
    />
  ));
}

/**
 * Cuts of the prop sheets, and where each stands in percent of the screen.
 * Two wait past the edges, for whoever drags the scene.
 */
const PROPS = [
  { id: "tree", left: -14, x: 326, y: 18, w: 96, h: 112, frames: 1 },
  { id: "shop", left: 17, x: 0, y: 0, w: 127, h: 130, frames: 1 },
  { id: "lamp", left: 32, x: 175, y: 66, w: 22, h: 64, frames: 1 },
  { id: "well", left: 53, x: 132, y: 74, w: 39, h: 56, frames: 1 },
  { id: "lamp-east", left: 64, x: 175, y: 66, w: 22, h: 64, frames: 1 },
  { id: "camp", left: 78, x: 0, y: 150, w: 70, h: 50, frames: 4 },
  { id: "bench", left: 94, x: 300, y: 170, w: 44, h: 30, frames: 4 },
  { id: "cottage", left: 114, x: 206, y: 12, w: 112, h: 118, frames: 1 },
];

export function Village({ moods }: { moods: Mood[] }) {
  return (
    <div className="ridge">
      {PROPS.map(({ id, left, x, y, w, h, frames }) => (
        <span
          data-prop={id}
          key={id}
          style={{
            left: `${left}%`,
            ["--w" as string]: w,
            ["--h" as string]: h,
          }}
        >
          {moods.map((mood) => (
            <i
              className="paint"
              data-frames={frames}
              key={mood}
              style={{
                ["--x" as string]: x,
                ["--y" as string]: y,
                backgroundImage: `url(${pathOf(mood, "props")})`,
              }}
            />
          ))}
        </span>
      ))}
      <span className="ridge-wizard">
        <Sprite cell={80} column={2} row={5} scale={1} sheet="hero" />
      </span>
      {/* The grass again, in front of every foot. */}
      <div className="turf">
        <Paints layer="near" moods={moods} />
      </div>
    </div>
  );
}

type Context = CanvasRenderingContext2D;
interface Air {
  width: number;
  height: number;
  time: number;
}

/** Fireflies drift over the grass. */
function drawNight(context: Context, { width, height, time }: Air) {
  context.fillStyle = "#eaff8f";
  for (let index = 0; index < 26; index += 1) {
    if (Math.sin(time / 420 + index * 2.3) > 0) {
      const size = 1 + (index % 2);
      const x = noise(index, 8) * width + Math.sin(time / 1300 + index) * 14;
      const y =
        height - 44 - noise(index, 9) * 70 + Math.cos(time / 900 + index) * 6;
      context.fillRect(Math.round(x), Math.round(y), size, size);
    }
  }
}

/** Sparks of the northern light float up. */
function drawAurora(context: Context, { width, height, time }: Air) {
  const colours = ["#8dffd2", "#5ce0c8", "#c9a2ff", "#ffffff"];
  for (let index = 0; index < 54; index += 1) {
    const age = (time / (9000 + noise(index, 2) * 9000) + noise(index, 4)) % 1;
    const x = noise(index, 6) * width + Math.sin(time / 1500 + index) * 9;
    const y = height - 36 - age * height * 0.85;
    const reach = Math.sin(time / 300 + index * 1.7) > 0.6 ? 1 : 0;
    context.fillStyle = colours[index % colours.length] ?? "#fff";
    context.globalAlpha = Math.min(1, age * 6, (1 - age) * 2);
    context.fillRect(Math.round(x) - reach, Math.round(y), 1 + reach * 2, 1);
    context.fillRect(Math.round(x), Math.round(y) - reach, 1, 1 + reach * 2);
  }
  context.globalAlpha = 1;
}

/** Blossom crosses the valley on the morning wind. */
function drawDawn(context: Context, { width, height, time }: Air) {
  const colours = ["#ffd3dc", "#ff8fab", "#fff1d6"];
  for (let index = 0; index < 46; index += 1) {
    const speed = 0.016 + noise(index, 3) * 0.02;
    const x =
      ((noise(index, 7) * (width + 40) + time * speed) % (width + 40)) - 20;
    const y =
      ((noise(index, 1) * height + time * speed * 0.4) % height) +
      Math.sin(time / 700 + index) * 7;
    const isFlat = Math.floor(time / 260 + index) % 2 === 0;
    context.fillStyle = colours[index % colours.length] ?? "#fff";
    context.fillRect(
      Math.round(x),
      Math.round(y),
      isFlat ? 3 : 2,
      isFlat ? 1 : 2
    );
  }
}

function drawSnow(context: Context, { width, height, time }: Air) {
  for (let index = 0; index < 150; index += 1) {
    const depth = noise(index, 3);
    const speed = 0.008 + depth * 0.02;
    const x =
      (noise(index, 7) * width +
        time * speed * 0.45 +
        Math.sin(time / 1100 + index) * 5) %
      width;
    const y = (noise(index, 1) * height + time * speed) % height;
    const size = 1 + Number(depth > 0.45) + Number(depth > 0.82);
    context.fillStyle = depth > 0.45 ? "#ffffff" : "#cfe6f7";
    context.fillRect(Math.round(x), Math.round(y), size, size);
  }
}

const WEATHER = {
  Night: drawNight,
  Aurora: drawAurora,
  Dawn: drawDawn,
  Snow: drawSnow,
};

/** What moves between the visitor and the valley. */
export function Weather({ mood }: { mood: Mood | undefined }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const isStill = useStaticMotion();
  const paint = (time: number) => {
    const node = canvas.current;
    const context = node?.getContext("2d");
    if (!node || !context) {
      return;
    }
    const size = Number(getComputedStyle(node).getPropertyValue("--zoom")) || 3;
    const width = Math.ceil(node.clientWidth / size);
    const height = Math.ceil(node.clientHeight / size);
    if (node.width !== width || node.height !== height) {
      node.width = width;
      node.height = height;
    }
    context.clearRect(0, 0, width, height);
    if (mood) {
      WEATHER[mood](context, { width, height, time });
    }
  };
  useFrameLoop(
    (time) => {
      paint(time);
      return true;
    },
    { target: canvas }
  );
  useEffect(() => {
    if (isStill) {
      paint(40_000);
    }
  });
  return (
    <canvas
      aria-hidden="true"
      className="weather"

      ref={canvas}
    />
  );
}
