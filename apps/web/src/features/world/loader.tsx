import { useEffect, useRef, useState } from "react";

import {
  useFrameLoop,
  useStaticMotion,
} from "@/features/product/ui/motion/motion-control";

import { CELL, drawCell, noise } from "./draw";
import { loadImage } from "./images";
import { pixelSize } from "./use-walk";

const TILE = 32;
/** Columns of `tiles.webp` that make a road from top to bottom. */
const ROAD = [0, 13, 4, 2, 0];
/** Shortest time the walk across the screen may take. */
const SHORTEST = 1500;
const OPENING = 900;

interface Art {
  hero: HTMLImageElement;
  tiles: HTMLImageElement;
}

function drawRoad(
  context: CanvasRenderingContext2D,
  { hero, tiles }: Art,
  progress: number,
  time: number
) {
  const { width, height } = context.canvas;
  const middle = Math.round(height * 0.44);
  const reach = progress * (width + 70);
  for (let column = 0; column * TILE < reach + TILE * 2; column += 1) {
    for (const [row, tile] of ROAD.entries()) {
      const ready = (reach - column * TILE + 40 - noise(column, row) * 34) / 40;
      const t = Math.min(1, Math.max(0, ready));
      if (t === 0) {
        continue;
      }
      const drop = Math.round((1 - t) ** 2 * -40);
      const top = middle + (row - 2) * TILE - 16;
      const plain = [0, 7, 15][Math.floor(noise(column, row + 9) * 3)] ?? 0;
      context.globalAlpha = t;
      const cell = tile === 0 ? plain : tile;
      drawCell(context, tiles, TILE, cell, 0, column * TILE, top + drop);
    }
  }
  context.globalAlpha = 1;
  const left = Math.round(reach) - 74;
  context.fillStyle = "rgba(20, 24, 30, 0.4)";
  context.fillRect(left + 24, middle + 6, 36, 5);
  drawCell(context, hero, 80, Math.floor(time / 85) % 8, 3, left, middle - 64);
}

/** Opens the screen block by block, outwards from where the wizard stopped. */
function openScreen(context: CanvasRenderingContext2D, amount: number) {
  const { width, height } = context.canvas;
  const reach = Math.hypot(width, height);
  for (let row = 0; row * CELL < height; row += 1) {
    for (let column = 0; column * CELL < width; column += 1) {
      const away =
        Math.hypot(width * 0.7 - column * CELL, height * 0.44 - row * CELL) /
        reach;
      const gone = amount * 1.5 - away - noise(column, row) * 0.3;
      if (gone > 0.06) {
        context.clearRect(column * CELL, row * CELL, CELL, CELL);
      } else if (gone > 0) {
        context.fillStyle = "#ebebeb";
        context.fillRect(column * CELL + 3, row * CELL + 3, CELL - 6, CELL - 6);
      }
    }
  }
}

/** Shows real loading progress as a road that grows under the wizard. */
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
  const art = useRef<Art | null>(null);
  const walked = useRef(0);
  const openedAt = useRef<number | null>(null);
  const [percent, setPercent] = useState(0);
  const [phase, setPhase] = useState<"load" | "open" | "gone">("load");
  const onOpenRef = useRef(onOpen);
  useEffect(() => {
    onOpenRef.current = onOpen;
  });

  useEffect(() => {
    const load = async () => {
      const [hero, tiles] = await Promise.all([
        loadImage("hero"),
        loadImage("tiles"),
      ]);
      art.current = { hero, tiles };
    };
    // Without its art the loader is a plain number.
    // oxlint-disable-next-line promise/prefer-await-to-then
    load().catch(() => null);
  }, []);

  // Without motion the page opens the moment everything is there.
  const isDone = isStill && progress >= 1;
  useEffect(() => {
    if (isDone) {
      onOpenRef.current();
    }
  }, [isDone]);

  useFrameLoop(
    (time, delta) => {
      const context = canvas.current?.getContext("2d");
      if (!context) {
        return true;
      }
      const size = pixelSize();
      const width = Math.ceil(innerWidth / size);
      const height = Math.ceil(innerHeight / size);
      if (canvas.current && canvas.current.width !== width) {
        canvas.current.width = width;
        canvas.current.height = height;
        canvas.current.style.width = `${width * size}px`;
      }
      walked.current = Math.min(
        progress,
        walked.current + Math.min(delta, 50) / SHORTEST
      );
      setPercent(Math.round(walked.current * 100));
      if (walked.current >= 1 && openedAt.current === null) {
        openedAt.current = time;
        setPhase("open");
        onOpenRef.current();
      }
      context.imageSmoothingEnabled = false;
      context.fillStyle = "#232323";
      context.fillRect(0, 0, width, height);
      if (art.current) {
        drawRoad(context, art.current, walked.current * 0.7, time);
      }
      if (openedAt.current === null) {
        return true;
      }
      const amount = (time - openedAt.current) / OPENING;
      openScreen(context, amount);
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
  const value = isStill ? Math.round(progress * 100) : percent;
  return (
    <div className="loader" data-phase={phase}>
      <canvas aria-hidden="true" ref={canvas} />
      <progress
        aria-label="Loading the world"
        className="sr-only"
        max={100}
        value={value}
      />
      <div aria-hidden="true" className="loader-text">
        <strong>{value}%</strong>
        <span>Laying the road</span>
      </div>
    </div>
  );
}
