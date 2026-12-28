import { useCallback } from "react";
import type { CSSProperties } from "react";

import { paintGround } from "../../canvas/ground-painter";
import { layoutSize } from "../tile-layout";
import type {
  Picture,
  PictureCrop,
  TileAtlas,
  TileLayout,
} from "../tileset-models";

/** Custom properties next to plain styles. */
export type StyleVars = CSSProperties & Record<`--${string}`, string | number>;

const url = (src: string) => `url("${src}")`;

/** Pixel art shown in a window of a fixed size. */
export function PictureView({
  picture,
  width,
  height,
  repeat = false,
  className = "",
}: {
  picture: PictureCrop;
  width?: number;
  height?: number;
  repeat?: boolean;
  className?: string;
}) {
  const { src, scale = 1, x = 0, y = 0 } = picture;
  return (
    <span
      aria-hidden="true"
      className={`tilesets-picture ${className}`}
      style={{
        width,
        height,
        backgroundImage: url(src),
        backgroundRepeat: repeat ? "repeat" : "no-repeat",
        backgroundSize: `${picture.width * scale}px ${picture.height * scale}px`,
        backgroundPosition: `${x}px ${y}px`,
      }}
    />
  );
}

/** One tile cut out of its sheet, `size` wide on screen. */
export function TileView({
  atlas,
  tile,
  size,
}: {
  atlas: TileAtlas;
  tile: number;
  size: number;
}) {
  const index = tile - 1;
  const scale = size / atlas.tile.width;
  const gutter = atlas.pitch - atlas.tile.width;
  const column = index % atlas.columns;
  const row = Math.floor(index / atlas.columns);
  return (
    <PictureView
      picture={{
        ...atlas,
        scale,
        x: -column * atlas.pitch * scale,
        y: -row * (atlas.tile.height + gutter) * scale,
      }}
      width={size}
      height={atlas.tile.height * scale}
    />
  );
}

const nothing: readonly number[] = [];
/** A tile's width on screen where CSS decides; it never gets wider. */
const widestCell = 64;

/** A ground built from a sheet. `cell` is a tile's width on screen; without it
 * CSS decides through `--cell`. */
export function GroundView({
  atlas,
  layout,
  missing = nothing,
  cell,
}: {
  atlas: TileAtlas;
  layout: TileLayout;
  missing?: readonly number[];
  cell?: number;
}) {
  const paint = useCallback(
    (canvas: HTMLCanvasElement) =>
      paintGround(
        canvas,
        atlas,
        layout,
        missing,
        Math.ceil((cell ?? widestCell) * window.devicePixelRatio)
      ),
    [atlas, cell, layout, missing]
  );
  const { columns, rows } = layoutSize(layout);
  return (
    <canvas
      ref={paint}
      aria-hidden="true"
      className="tilesets-ground"
      style={
        cell === undefined
          ? undefined
          : {
              width: columns * cell,
              height: (rows * cell * atlas.tile.height) / atlas.tile.width,
            }
      }
    />
  );
}

/** Copies of one texture, each `size` wide on screen. */
export function repeated(picture: Picture, size: number): PictureCrop {
  return { ...picture, scale: size / picture.width };
}
