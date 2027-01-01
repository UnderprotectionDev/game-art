import { useEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";

import {
  useFrameLoop,
  useStaticMotion,
} from "@/features/product/ui/motion/motion-control";

import { noise } from "./draw";
import { loadImage } from "./images";
import { GLOW, LoaderScene } from "./loader-scene";
import { pixelSize } from "./use-walk";

/** Shortest time the fight may take. */
const SHORTEST = 2200;
/** The beaten dragon breaks up before the screen opens. */
const REST = 740;
const OPENING = 900;
/** Blocks of light the screen opens with. */
const BLOCK = 8;
/** How the fight stands, up to a share of the loading. */
const STAGES = [
  [8, "A dragon ate all the colours"],
  [36, "The wizard wants them back"],
  [68, "The sun comes up again"],
  [99, "One last spell"],
] as const;

/** Opens the screen in a widening ring of light around the dragon. */
function openScreen(context: CanvasRenderingContext2D, amount: number) {
  const { width, height } = context.canvas;
  const [x, y] = LoaderScene.middle(width, height);
  const reach = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
  const ring = amount ** 1.6 * (reach + 90);
  for (let row = 0; row * BLOCK < height; row += 1) {
    for (let column = 0; column * BLOCK < width; column += 1) {
      const left = column * BLOCK;
      const top = row * BLOCK;
      const away =
        Math.hypot(left + BLOCK / 2 - x, top + BLOCK / 2 - y) +
        noise(column, row) * 26;
      const inside = ring - away;
      if (inside > 34) {
        context.clearRect(left, top, BLOCK, BLOCK);
      } else if (inside > 0) {
        const colour = GLOW[GLOW.length - 1 - Math.floor(inside / 8.6)];
        context.fillStyle = colour ?? "#fff";
        context.fillRect(left, top, BLOCK, BLOCK);
      }
    }
  }
}

/** Gives the canvas the size of the screen, in art pixels. */
function fit(canvas: HTMLCanvasElement | null) {
  const size = pixelSize();
  const width = Math.ceil(innerWidth / size);
  const height = Math.ceil(innerHeight / size);
  if (canvas && (canvas.width !== width || canvas.height !== height)) {
    canvas.width = width;
    canvas.height = height;
    canvas.style.width = `${width * size}px`;
    canvas.parentElement?.style.setProperty("--art", `${size}px`);
  }
  return canvas?.getContext("2d") ?? null;
}

/** Shows real loading progress as a fight: what is loaded is what the dragon has lost. */
export function Loader({
  progress,
  onOpen,
}: {
  /** Share of the world's files that have arrived, 0–1. */
  progress: number;
  /** Called when the map starts to show. */
  onOpen: () => void;
}) {
  const isStill = useStaticMotion();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = useState<LoaderScene | null>(null);
  /** The art is here, or it will never come. */
  const [isReady, setIsReady] = useState(false);
  const loaded = useRef(0);
  const now = useRef(0);
  const doneAt = useRef<number | null>(null);
  const [percent, setPercent] = useState(0);
  const [phase, setPhase] = useState<"load" | "open" | "gone">("load");
  const onOpenRef = useRef(onOpen);
  useEffect(() => {
    onOpenRef.current = onOpen;
  });

  useEffect(() => {
    const load = async () => {
      try {
        const [sheet, sky] = await Promise.all([
          loadImage("loader"),
          loadImage("loader-sky"),
        ]);
        const next = await LoaderScene.of(sheet, sky);
        setScene(next);
        setIsReady(true);
        next.learn(await loadImage("vfx"));
      } catch {
        // Without its art the loader is a line of text.
      }
      setIsReady(true);
    };
    void load();
  }, []);

  // Without motion the page opens the moment everything is there.
  const isDone = isStill && progress >= 1;
  useEffect(() => {
    if (isDone) {
      onOpenRef.current();
    }
  }, [isDone]);
  useEffect(() => {
    const context = isStill ? fit(canvas.current) : null;
    if (context) {
      scene?.draw(context, progress, 0, -1);
    }
  }, [isStill, progress, scene]);

  useFrameLoop(
    (time, delta) => {
      const context = fit(canvas.current);
      if (!context) {
        if (progress >= 1) {
          onOpenRef.current();
          setPhase("gone");
          return false;
        }
        return true;
      }
      if (!isReady) {
        return true;
      }
      // The frame loop already excludes hidden time. A slow frame still counts.
      loaded.current = Math.min(progress, loaded.current + delta / SHORTEST);
      setPercent(Math.round(loaded.current * 100));
      if (loaded.current >= 1) {
        doneAt.current ??= time;
      }
      now.current = time;
      const won = doneAt.current === null ? -1 : time - doneAt.current;
      scene?.draw(context, loaded.current, time, won);
      if (won < 0) {
        return true;
      }
      const amount = (won - (scene ? REST : 0)) / OPENING;
      if (amount < 0) {
        scene?.drawShards(context, won);
        return true;
      }
      if (phase === "load") {
        setPhase("open");
        onOpenRef.current();
      }
      openScreen(context, amount);
      scene?.drawShards(context, won);
      if (amount >= 1) {
        setPhase("gone");
        return false;
      }
      return true;
    },
    { enabled: phase !== "gone" }
  );

  if (phase === "gone" || isDone) {
    return null;
  }
  const touch = (event: PointerEvent, isPress: boolean) => {
    if (!isStill && phase === "load") {
      const size = pixelSize();
      const { clientX, clientY } = event;
      scene?.touch(clientX / size, clientY / size, now.current, isPress);
    }
  };
  const value = isStill ? Math.round(progress * 100) : percent;
  const stage =
    STAGES.find(([until]) => value <= until)?.[1] ?? "The world is yours";
  return (
    // The hand of the visitor paints colour back in; nothing depends on it.
    <div
      className="loader"
      data-phase={phase}
      onPointerDown={(event) => {
        touch(event, true);
      }}
      onPointerMove={(event) => {
        touch(event, false);
      }}
    >
      <canvas aria-hidden="true" ref={canvas} />
      <progress
        aria-label="Loading the world"
        className="sr-only"
        max={100}
        value={value}
      />
      {isReady && (
        <p aria-hidden="true" className="loader-text">
          <span>{stage}</span>
          <strong>{value}%</strong>
        </p>
      )}
    </div>
  );
}
