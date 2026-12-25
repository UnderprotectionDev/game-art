import type { Picture } from "./images";
import { COUNT } from "./works-clock";

export const CARD = 48;
/** Sides of the small pieces and of their ink sketches in `works.webp`. */
const PIECE = 40;
const INK = 24;
/** Side the soft picture is worked out at. */
const SOFT = 31;
const INK_AT = 412;
const SCROLL = [160, 0] as const;
const FRAME = [160, 48] as const;

/** Column of a card: words, soft picture, pixels, cut-out, what is left. */
export const LEFTOVER = 4;

function surface(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  return context && { canvas, context };
}

/** The picture as it comes in, before it meets the pixel grid. */
function soften(art: Picture, u: number, v: number) {
  const small = surface(SOFT, SOFT);
  if (!small) {
    return null;
  }
  small.context.imageSmoothingQuality = "high";
  small.context.drawImage(art, u, v, PIECE, PIECE, 0, 0, SOFT, SOFT);
  return small.canvas;
}

/** Paints every stage of the seven pieces of a recipe, once. */
export function paintCards(art: Picture, family: number): Picture | null {
  const sheet = surface(CARD * 5, CARD * COUNT);
  if (!sheet) {
    return null;
  }
  const { canvas, context } = sheet;
  const inset = (CARD - PIECE) / 2;
  for (let index = 0; index < COUNT; index += 1) {
    const top = index * CARD;
    const [u, v] = [family * PIECE, index * PIECE];
    const blank = ([x, y]: readonly [number, number], column: number) => {
      context.drawImage(art, x, y, CARD, CARD, column * CARD, top, CARD, CARD);
    };
    const piece = (column: number) => {
      const x = column * CARD + inset;
      context.drawImage(art, u, v, PIECE, PIECE, x, top + 3, PIECE, PIECE);
    };
    blank(SCROLL, 0);
    context.drawImage(
      art,
      INK_AT + family * INK,
      index * INK,
      INK,
      INK,
      12,
      top + 11,
      INK,
      INK
    );
    blank(FRAME, 1);
    const soft = soften(art, u, v);
    if (soft) {
      context.imageSmoothingEnabled = true;
      context.drawImage(soft, CARD + inset, top + 3, PIECE, PIECE);
    }
    context.imageSmoothingEnabled = false;
    blank(FRAME, 2);
    piece(2);
    piece(3);
    // The hole first, then the empty card behind it.
    piece(LEFTOVER);
    context.globalCompositeOperation = "source-out";
    context.save();
    context.beginPath();
    context.rect(LEFTOVER * CARD, top, CARD, CARD);
    context.clip();
    blank(FRAME, LEFTOVER);
    context.restore();
    context.globalCompositeOperation = "source-over";
  }
  return canvas;
}
