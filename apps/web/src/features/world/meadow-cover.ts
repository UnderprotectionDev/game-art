import { noise } from "./draw";
import type { View } from "./draw";
import type { Picture } from "./images";
import { BLOCK } from "./meadow-veil";
import type { Box, Spot, Veil } from "./meadow-veil";

type Context = CanvasRenderingContext2D;

/** Milliseconds some fresh blocks are pure light; all have a bright rim. */
const LIGHT = 70;
/** Share of the blocks that flash. More of them would hide what opens. */
const FLASHING = 0.16;
const GLOW = 320;
const RIM = 2;
const RIMS = ["#fff8d8", "#ffe08a", "#7fe0ff"];

interface Fresh {
  column: number;
  row: number;
  since: number;
  isSettled: boolean;
}

function sheetOf(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context) {
    context.imageSmoothingEnabled = false;
  }
  return { canvas, context };
}

/** The land under the grass: the painted scene, and the baked map below it. */
export interface Under {
  scene: Picture;
  ground: Picture;
  terrain: Picture;
}

/**
 * The finished world as far as it has opened. Only fresh blocks are copied;
 * a frame draws one picture.
 */
export class Cover {
  private readonly under: Under;
  private readonly veil: Veil;
  private readonly world: ReturnType<typeof sheetOf>;
  /** One pixel for every block. */
  private readonly mask: ReturnType<typeof sheetOf>;
  private readonly scratch = sheetOf(160, 160);
  private fresh: Fresh[] = [];

  public constructor(veil: Veil, under: Under, width: number, height: number) {
    this.veil = veil;
    this.under = under;
    this.world = sheetOf(width, height);
    this.mask = sheetOf(Math.ceil(width / BLOCK), Math.ceil(height / BLOCK));
  }

  /** Copies blocks of the finished world; without a time they do not glow. */
  public open(spots: Spot[], time: number | null) {
    const { context } = this.world;
    const { scene, ground, terrain } = this.under;
    for (const [column, row] of spots) {
      const x = column * BLOCK;
      const y = row * BLOCK;
      for (const sheet of y < scene.height ? [scene] : [ground, terrain]) {
        context?.drawImage(sheet, x, y, BLOCK, BLOCK, x, y, BLOCK, BLOCK);
      }
      if (time === null) {
        this.mask.context?.fillRect(column, row, 1, 1);
      } else {
        this.fresh.push({ column, row, since: time, isSettled: false });
      }
    }
  }

  /** Draws the open blocks between two rows of the map. */
  public draw(context: Context, view: View, from: number, until: number) {
    const top = Math.max(from, view.y);
    const tall = Math.min(until, view.y + view.height) - top;
    const { canvas } = this.world;
    const wide = Math.min(view.width, canvas.width - view.x);
    if (tall > 0) {
      const y = top - view.y;
      const { x } = view;
      context.drawImage(canvas, x, top, wide, tall, 0, y, wide, tall);
    }
  }

  /** The light of the blocks that have just opened. */
  public drawRim(context: Context, view: View, time: number) {
    this.fresh = this.fresh.filter(({ since }) => time - since < GLOW);
    for (const block of this.fresh) {
      const { column, row, since } = block;
      const x = column * BLOCK - view.x;
      const y = row * BLOCK - view.y;
      const age = time - since;
      if (age < LIGHT && noise(column, row + 13) < FLASHING) {
        context.fillStyle = "#fffbe6";
        context.fillRect(x, y, BLOCK, BLOCK);
        continue;
      }
      if (!block.isSettled) {
        block.isSettled = true;
        this.mask.context?.fillRect(column, row, 1, 1);
      }
      const step = (age / GLOW) * RIMS.length;
      context.fillStyle = RIMS[Math.floor(step)] ?? "#fff8d8";
      this.outline(context, block, x, y);
    }
  }

  /** Lights the sides of a block that still lie against the grass. */
  private outline(
    context: Context,
    { column, row }: Fresh,
    x: number,
    y: number
  ) {
    const isClosed = (across: number, down: number) =>
      !this.veil.isOpenAt((column + across) * BLOCK, (row + down) * BLOCK);
    const edge = BLOCK - RIM;
    if (isClosed(0, -1)) {
      context.fillRect(x, y, BLOCK, RIM);
    }
    if (isClosed(0, 1)) {
      context.fillRect(x, y + edge, BLOCK, RIM);
    }
    if (isClosed(-1, 0)) {
      context.fillRect(x, y, RIM, BLOCK);
    }
    if (isClosed(1, 0)) {
      context.fillRect(x + edge, y, RIM, BLOCK);
    }
  }

  /** Lifts a ring of open blocks around a point, like a stone in water. */
  public ripple(
    context: Context,
    view: View,
    [x, y]: readonly [number, number],
    radius: number
  ) {
    const { canvas } = this.world;
    const count = Math.ceil((radius * Math.PI * 2) / BLOCK);
    for (let index = 0; index < count; index += 1) {
      const angle = (index / count) * Math.PI * 2;
      const atX = Math.round((x + Math.cos(angle) * radius) / BLOCK) * BLOCK;
      const atY = Math.round((y + Math.sin(angle) * radius) / BLOCK) * BLOCK;
      if (this.veil.isOpenAt(atX, atY)) {
        const left = atX - view.x;
        const top = atY - view.y - 2;
        const size = BLOCK;
        context.drawImage(canvas, atX, atY, size, size, left, top, size, size);
      }
    }
  }

  /** Lets something be seen through the open blocks of its box only. */
  public through(
    context: Context,
    view: View,
    box: Box,
    paint: (target: Context, view: View) => void
  ) {
    const { canvas, context: target } = this.scratch;
    const column = Math.floor(box.x / BLOCK);
    const row = Math.floor(box.y / BLOCK);
    const columns = Math.ceil((box.x + box.width) / BLOCK) - column;
    const rows = Math.ceil((box.y + box.height) / BLOCK) - row;
    const width = columns * BLOCK;
    const height = rows * BLOCK;
    if (!target) {
      return;
    }
    if (canvas.width < width || canvas.height < height) {
      canvas.width = Math.max(canvas.width, width);
      canvas.height = Math.max(canvas.height, height);
      target.imageSmoothingEnabled = false;
    }
    const x = column * BLOCK;
    const y = row * BLOCK;
    target.clearRect(0, 0, canvas.width, canvas.height);
    paint(target, { x, y, width, height });
    target.globalCompositeOperation = "destination-in";
    // Drawn over the whole sheet, so nothing beside the box stays either.
    target.drawImage(
      this.mask.canvas,
      column,
      row,
      canvas.width / BLOCK,
      canvas.height / BLOCK,
      0,
      0,
      canvas.width,
      canvas.height
    );
    target.globalCompositeOperation = "source-over";
    context.drawImage(
      canvas,
      0,
      0,
      width,
      height,
      x - view.x,
      y - view.y,
      width,
      height
    );
  }
}
