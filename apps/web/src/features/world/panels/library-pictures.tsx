import { useEffect, useRef } from "react";

import { LATEST } from "../archive-state";
import type { Asset, Swap } from "../archive-state";
import { swapColours } from "../colour";
import { loadImage } from "../images";
import { Owl, usePlumage } from "../owl";
import { repaint } from "../repaint";

/** Cells of `archive.webp`: the figures as they stand on the shelves. */
const MINI = { v: 196, size: 32 };
/** Cells of `exhibits.webp`, without the empty rows at the foot. */
const EXHIBIT = { size: 80, tall: 74 };
/** Feathers of the second Revision while the visitor's owl is undyed. */
const TEAL = 188;

interface CutProps {
  sheet: string;
  u?: number;
  v: number;
  w: number;
  h: number;
  /** Colours a Revision paints anew. */
  swap?: Swap | null;
}

/** A piece of a sheet at its own size. */
function Cut({ sheet, u = 0, v, w, h, swap = null }: CutProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let isActive = true;
    const draw = async () => {
      const image = await loadImage(sheet);
      const context = canvas.current?.getContext("2d");
      if (!isActive || !context) {
        return;
      }
      const rows = { top: v, height: h };
      const picture = swap ? repaint(image, swapColours(swap), rows) : image;
      context.clearRect(0, 0, w, h);
      context.drawImage(picture, u, swap ? 0 : v, w, h, 0, 0, w, h);
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- The name still tells what it is.
    draw().catch(() => null);
    return () => {
      isActive = false;
    };
  }, [sheet, u, v, w, h, swap]);
  return <canvas aria-hidden="true" height={h} ref={canvas} width={w} />;
}

/** One asset as it stands on the shelf. */
export function Miniature({ asset }: { asset: Asset }) {
  const { owl } = usePlumage();
  const cell = asset.row === null ? asset.mini + owl : asset.mini;
  const { v, size } = MINI;
  return <Cut h={size} sheet="archive" u={cell * size} v={v} w={size} />;
}

/** One asset the way it looked as its Source or a Revision. */
export function AssetPicture({
  asset: { row, swap },
  picture,
}: {
  asset: Asset;
  picture: number;
}) {
  const plumage = usePlumage();
  const isNew = picture === LATEST;
  if (row !== null) {
    const { size, tall } = EXHIBIT;
    return (
      <Cut
        h={tall}
        sheet="exhibits"
        swap={isNew ? swap : null}
        v={row * size}
        w={size}
      />
    );
  }
  const { owl, feather, outfit } = plumage;
  const undyed = outfit === null ? TEAL : null;
  return (
    <Owl
      feather={isNew ? (feather ?? undyed) : null}
      outfit={isNew ? outfit : null}
      owl={owl}
      scale={1}
    />
  );
}
