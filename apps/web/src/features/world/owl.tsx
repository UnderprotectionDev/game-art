import { useEffect, useRef } from "react";

import {
  useFrameLoop,
  useStaticMotion,
} from "@/features/product/ui/motion/motion-control";

import { useLook } from "./choices";
import type { Look } from "./choices";
import { owlColours } from "./colour";
import { loadImage } from "./images";
import type { Picture } from "./images";
import { drawDressed, openWardrobe, owlSheet, ROOM } from "./outfits";
import { BIRD, lengthOf, PACE } from "./owl-clips";
import type { Clip } from "./owl-clips";

export const WIDTH = BIRD + ROOM.side * 2;
export const HEIGHT = BIRD + ROOM.top;

export type Plumage = Pick<Look, "owl" | "feather" | "outfit">;

const sheets = new Map<string, Promise<Picture>>();

/** The sheet of one owl in its feathers; the last few looks are kept. */
export async function feathered(owl: number, feather: number | null) {
  const key = `${owl}/${feather}`;
  const known = sheets.get(key);
  if (known) {
    return await known;
  }
  const paint = async () =>
    owlSheet(
      await loadImage("owls"),
      owl,
      feather === null ? null : owlColours(owl, feather)
    );
  const next = paint();
  const oldest = sheets.keys().next().value;
  if (sheets.size >= 4 && oldest !== undefined) {
    sheets.delete(oldest);
  }
  sheets.set(key, next);
  return await next;
}

/** The feathers and the outfit the owl has at this point of the road. */
export function usePlumage(): Plumage {
  const owl = useLook("owl");
  const feather = useLook("feather");
  const outfit = useLook("outfit");
  return { owl, feather, outfit };
}

interface OwlProps extends Plumage {
  /** What it does; at rest it sits and looks at the visitor. */
  clip?: Clip;
  column?: number;
  /** CSS pixels per art pixel. */
  scale: number;
  /** Plays its clip, or keeps to the one drawing. */
  isAlive?: boolean;
  /** Page clock at which the outfit was picked, to play how it is put on. */
  wornAt?: number;
  /** One flat colour instead of the owl: the onion skin. */
  tint?: string;
  className?: string;
}

/**
 * One drawing of an owl with its outfit. It takes the room of the bare
 * 64 × 64 cell; a tall hat reaches beyond it.
 */
export function Owl({
  owl,
  feather,
  outfit,
  clip = "rest",
  column = 0,
  scale,
  isAlive = false,
  wornAt = -Infinity,
  tint,
  className,
}: OwlProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const sheet = useRef<Picture | null>(null);
  const isStill = useStaticMotion();
  const draw = (time: number) => {
    const context = canvas.current?.getContext("2d");
    if (!context || !sheet.current) {
      return;
    }
    const frame =
      isAlive && time > 0
        ? Math.floor(time / PACE[clip]) % lengthOf(clip)
        : column;
    const age = time > 0 ? time - wornAt : Infinity;
    const cell = { owl, clip, frame, outfit, clock: time, age };
    context.clearRect(0, 0, WIDTH, HEIGHT);
    drawDressed(context, sheet.current, cell, ROOM.side, ROOM.top);
    if (tint !== undefined) {
      context.globalCompositeOperation = "source-in";
      context.fillStyle = tint;
      context.fillRect(0, 0, WIDTH, HEIGHT);
      context.globalCompositeOperation = "source-over";
    }
  };
  const drawRef = useRef(draw);
  useEffect(() => {
    drawRef.current = draw;
    draw(isAlive && !isStill ? performance.now() : 0);
  });
  useEffect(() => {
    let isActive = true;
    const load = async () => {
      const [painted] = await Promise.all([
        feathered(owl, feather),
        openWardrobe(),
      ]);
      if (isActive) {
        sheet.current = painted;
        drawRef.current(0);
      }
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- An owl that fails to load leaves its frame empty.
    load().catch(() => null);
    return () => {
      isActive = false;
    };
  }, [owl, feather]);
  useFrameLoop(
    (time) => {
      drawRef.current(time);
      return true;
    },
    { target: canvas, enabled: isAlive }
  );
  return (
    <canvas
      aria-hidden="true"
      className={className}
      height={HEIGHT}
      ref={canvas}
      style={{
        width: WIDTH * scale,
        height: HEIGHT * scale,
        margin: `${-ROOM.top * scale}px ${-ROOM.side * scale}px 0`,
        imageRendering: "pixelated",
      }}
      width={WIDTH}
    />
  );
}
