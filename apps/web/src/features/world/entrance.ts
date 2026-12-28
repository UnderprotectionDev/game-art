import { PUDDLES } from "./cats";
import type { View } from "./draw";
import type { Picture } from "./images";

type Context = CanvasRenderingContext2D;

/** Pieces of `spill.webp`, with their place on the map. */
const CART = { u: 0, v: 48, w: 128, h: 96, x: 114, y: 702 };
const WHEEL = { u: 128, v: 48, w: 36, h: 40, x: 82, y: -10 };
const POT = { u: 128, v: 88, w: 28, h: 28 };
const POTS = [
  { kind: 0, x: 250, y: 806 },
  { kind: 2, x: 226, y: 792 },
  { kind: 1, x: 108, y: 792 },
  { kind: 3, x: 346, y: 800 },
];
const PUDDLE = { v: 8, w: 72, h: 40 };
const FLAGS = { u: 0, v: 144, w: 104, h: 40, x: 240, y: 742 };

/** What lies flat on the ground: the paint. */
export function drawEntrance(context: Context, sheet: Picture, view: View) {
  for (const [index, [x, y]] of PUDDLES.entries()) {
    const { v, w, h } = PUDDLE;
    context.drawImage(
      sheet,
      index * w,
      v,
      w,
      h,
      x - w / 2 - view.x,
      y - h / 2 - view.y,
      w,
      h
    );
  }
  context.fillStyle = "rgba(20, 20, 40, 0.3)";
  context.fillRect(CART.x + 22 - view.x, CART.y + 82 - view.y, 92, 12);
  context.fillRect(CART.x + 14 - view.x, CART.y + 86 - view.y, 108, 6);
}

/** The cart, its pots, and the flags between the two lanterns. */
export function entranceActors(
  sheet: Picture,
  camera: View,
  time: number,
  lift: number
) {
  // Everything here lands together, like the props around it.
  const view = { ...camera, y: camera.y + lift };
  return [
    {
      base: CART.y + CART.h - 4,
      draw: (context: Context) => {
        const { u, v, w, h, x, y } = CART;
        context.save();
        // Drawn with its barrels on the left; here they roll to the road.
        context.translate(x + w - view.x, y - view.y);
        context.scale(-1, 1);
        context.drawImage(sheet, u, v, w, h, 0, 0, w, h);
        // It has not stopped turning since the cart fell over.
        const turn = Math.floor(time / 170) % 4;
        context.drawImage(
          sheet,
          WHEEL.u + turn * WHEEL.w,
          WHEEL.v,
          WHEEL.w,
          WHEEL.h,
          WHEEL.x,
          WHEEL.y,
          WHEEL.w,
          WHEEL.h
        );
        context.restore();
      },
    },
    ...POTS.map(({ kind, x, y }) => ({
      base: y,
      draw: (context: Context) => {
        const { u, v, w, h } = POT;
        context.fillStyle = "rgba(20, 20, 40, 0.3)";
        context.fillRect(x - 10 - view.x, y - 3 - view.y, 22, 4);
        context.drawImage(
          sheet,
          u + kind * w,
          v,
          w,
          h,
          x - w / 2 - view.x,
          y - h - view.y,
          w,
          h
        );
      },
    })),
    {
      base: 800,
      draw: (context: Context) => {
        const { u, v, w, h, x, y } = FLAGS;
        const sway = Math.floor(time / 260) % 4;
        context.drawImage(
          sheet,
          u + sway * w,
          v,
          w,
          h,
          x - view.x,
          y - view.y,
          w,
          h
        );
      },
    },
  ];
}
