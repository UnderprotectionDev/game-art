import { loopFrame } from "./vault-art";
import type { Context, VaultImages } from "./vault-art";
import { hillAt } from "./vault-stage";
import type { Stage } from "./vault-stage";

const HALL = { width: 720, height: 560 };
/** Parts of `rocks.webp`. */
const MINE = { u: 0, v: 0, w: 256, h: 266, rail: 150 };
const LEDGE = { u: 256, v: 0, w: 256, h: 288, top: 127 };
const RIDGE = { v: 288, w: 671, h: 90, hump: 290 };
/** Beams under the rails: cell and height, their rail on top. */
const BEAMS = [
  { column: 5, high: 49 },
  { column: 4, high: 47 },
  { column: 3, high: 42 },
];
const BEAM = 48;
const SILL = 204;
const CELL = 56;
const VOID = "#11081c";
/** Order in which the pixels of four by four fill up. */
const DITHER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Depth of the plain rock at the top of the hall. */
const ROOF = 62;
/** Steps of the waterfall in the hall: left, width, top and bottom. */
const FALL = [
  [334, 5, 80, 130],
  [336, 5, 131, 158],
  [340, 4, 159, 193],
  [341, 5, 194, 218],
  [341, 6, 219, 259],
  [343, 7, 260, 284],
  [348, 5, 287, 318],
] as const;

/** On a phone the words stand over the hall; nothing glitters behind them. */
function darkTo({ isBeside, hall, quiet }: Stage) {
  return isBeside
    ? hall.y
    : Math.round(Math.max(hall.y + 150, quiet.textBottom));
}

/** Lets the hall rise out of the dark where it does not reach the roof. */
function fadeIn(context: Context, top: number, width: number, reach: number) {
  context.fillStyle = VOID;
  context.fillRect(0, 0, width, top);
  for (let row = 0; row < reach; row += 1) {
    const level = (1 - row / reach) * 16;
    for (let x = 0; x < width; x += 1) {
      if ((DITHER[(row % 4) * 4 + (x % 4)] ?? 0) < level) {
        context.fillRect(x, top + row, 1, 1);
      }
    }
  }
}

function mirrored(
  context: Context,
  image: VaultImages["hall"],
  { x, y }: { x: number; y: number }
) {
  context.save();
  context.translate(x + HALL.width, y);
  context.scale(-1, 1);
  context.drawImage(image, 0, 0);
  context.restore();
}

function drawBeams(context: Context, images: VaultImages, stage: Stage) {
  if (stage.rail === null) {
    return;
  }
  const count = Math.ceil((stage.railEnd - SILL) / BEAM);
  for (let index = 0; index < count; index += 1) {
    const x = SILL + index * BEAM;
    const beam = BEAMS.at(index % BEAMS.length);
    if (beam) {
      context.drawImage(
        images.cart,
        beam.column * CELL + (CELL - BEAM) / 2,
        3 * CELL - 1 - beam.high,
        BEAM,
        beam.high,
        x - 6,
        stage.rail - 1,
        BEAM,
        beam.high
      );
    }
  }
}

/** The hall with its rocks: painted once for a size of the screen. */
export function paintHall(images: VaultImages, stage: Stage) {
  const canvas = document.createElement("canvas");
  canvas.width = stage.width;
  canvas.height = stage.height;
  const context = canvas.getContext("2d");
  if (!context) {
    return canvas;
  }
  const { width, height, hall, rail, ledge } = stage;
  context.fillStyle = VOID;
  context.fillRect(0, 0, width, height);
  // The edges carry on as their own mirror, behind the rocks in front.
  mirrored(context, images.hall, { x: hall.x - HALL.width, y: hall.y });
  mirrored(context, images.hall, { x: hall.x + HALL.width, y: hall.y });
  context.drawImage(images.hall, hall.x, hall.y);
  if (hall.y > 0) {
    fadeIn(context, darkTo(stage), width, stage.isBeside ? 70 : 50);
    for (let x = -90; x < width; x += 430) {
      const from = x < 0 ? 0 : 90;
      context.drawImage(
        images.hall,
        from,
        0,
        230 - from,
        ROOF,
        x + from,
        0,
        230 - from,
        ROOF
      );
      context.drawImage(images.hall, 420, 0, 200, ROOF, x + 230, 0, 200, ROOF);
    }
  }
  if (rail !== null) {
    const { u, v, w, h } = MINE;
    context.drawImage(images.rocks, u, v, w, h, 0, rail - MINE.rail, w, h);
  }
  if (rail !== null || width >= 450) {
    const { u, v, w, h, top } = LEDGE;
    context.drawImage(images.rocks, u, v, w, h, width - w, ledge - top, w, h);
  }
  drawBeams(context, images, stage);
  const back = rail === null ? stage.floor - hillAt(stage, 60) - 34 : rail + 36;
  const start = (rail === null ? width * 0.45 : SILL + 24) - RIDGE.hump;
  for (let x = Math.round(start); x < width; x += RIDGE.w) {
    const { v, w, h } = RIDGE;
    context.drawImage(images.rocks, 0, v, w, h, x, back, w, h);
    context.fillStyle = "#1f0b24";
    context.fillRect(x, back + h, w, height);
  }
  if (!stage.isBeside) {
    // The ledge of gold throws its shadow on the cave of the dragon.
    context.fillStyle = VOID;
    const under = stage.floor + 24;
    context.fillRect(0, under, width, 10);
    for (let row = 10; row < 46; row += 1) {
      for (let x = 0; x < width; x += 1) {
        if ((DITHER[(row % 4) * 4 + (x % 4)] ?? 0) > ((row - 10) / 36) * 16) {
          context.fillRect(x, under + row, 1, 1);
        }
      }
    }
  }
  return canvas;
}

/** Bright drops that slide down the painted steps of the waterfall. */
export function drawFall(context: Context, stage: Stage, time: number) {
  const { hall } = stage;
  const dark = darkTo(stage);
  for (const [index, [x, wide, top, bottom]] of FALL.entries()) {
    const long = bottom - top;
    const from = hall.y + top;
    if (from < dark) {
      continue;
    }
    for (let drop = 0; drop < 3; drop += 1) {
      const way = Math.floor(time / 34 + drop * (long / 3 + 5)) % long;
      const lane = (drop * 2 + index) % (wide - 1);
      context.fillStyle = drop === 1 ? "#d8f0ff" : "#7fb4ec";
      const tall = Math.min(4, long - way);
      context.fillRect(hall.x + x + lane, from + way, 1, tall);
    }
    // Spray where a step ends.
    const spray = loopFrame(time + index * 90, 130, 3);
    context.fillStyle = "#a9d4ff";
    context.fillRect(hall.x + x - 1 + spray * 2, from + long - spray, 1, 1);
  }
}

/** Dust that sinks through the light of the moon. */
export function drawDust(context: Context, stage: Stage, time: number) {
  const { hall } = stage;
  const dark = darkTo(stage);
  for (let index = 0; index < 22; index += 1) {
    const pace = 42 + (index % 5) * 13;
    const way = (time / pace + index * 71) % 230;
    const y = 40 + way;
    const beam = 346 + way * 0.36;
    const x = beam + Math.sin(index * 2.4 + time / 2600) * (20 + way * 0.06);
    const glow = loopFrame(time + index * 370, 420, 4);
    if (glow === 3 || hall.y + y < dark + 8) {
      continue;
    }
    context.fillStyle = glow === 1 ? "#e4f4ff" : "#6fa6e8";
    const left = Math.round(hall.x + x);
    const top = Math.round(hall.y + y);
    context.fillRect(left, top, 1, 1);
    if (glow === 1 && index % 4 === 0) {
      context.fillRect(left - 1, top, 3, 1);
      context.fillRect(left, top - 1, 1, 3);
    }
  }
}
