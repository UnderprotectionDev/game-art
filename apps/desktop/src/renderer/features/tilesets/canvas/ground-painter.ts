import { layoutSize, placesOf } from "../ui/tile-layout";
import type { TileAtlas, TileLayout } from "../ui/tileset-models";

const sheets = new WeakMap<TileAtlas, HTMLImageElement>();

function sheetImage(atlas: TileAtlas) {
  const known = sheets.get(atlas);
  if (known !== undefined) {
    return known;
  }
  const image = new Image();
  image.src = atlas.src;
  sheets.set(atlas, image);
  return image;
}

/** Draws a ground at one canvas pixel per tile pixel; CSS sets its size on
 * screen. A tile wider than `widest` screen pixels is drawn at that size, so a
 * ground of large tiles stays small. Returns a cleanup that stops a late
 * redraw. */
export function paintGround(
  canvas: HTMLCanvasElement,
  atlas: TileAtlas,
  layout: TileLayout,
  missing: readonly number[],
  widest: number
) {
  const { width, height } = atlas.tile;
  const { columns, rows } = layoutSize(layout);
  const shown = Math.min(width, widest);
  const tall = Math.round((shown * height) / width);
  canvas.width = columns * shown;
  canvas.height = rows * tall;
  const image = sheetImage(atlas);
  let live = true;
  const draw = () => {
    const context = canvas.getContext("2d");
    if (!live || !context) {
      return;
    }
    context.imageSmoothingQuality = "high";
    const gutter = atlas.pitch - width;
    for (const { tile, column, row } of placesOf(layout)) {
      if (!missing.includes(tile)) {
        const index = tile - 1;
        context.drawImage(
          image,
          (index % atlas.columns) * atlas.pitch,
          Math.floor(index / atlas.columns) * (height + gutter),
          width,
          height,
          column * shown,
          row * tall,
          shown,
          tall
        );
      }
    }
  };
  if (image.complete && image.naturalWidth > 0) {
    draw();
  } else {
    image.addEventListener("load", draw, { once: true });
  }
  return () => {
    live = false;
    image.removeEventListener("load", draw);
  };
}
