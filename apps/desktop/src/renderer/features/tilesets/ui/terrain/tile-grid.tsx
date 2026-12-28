import { PictureView } from "../components/tile-art";
import type { StyleVars } from "../components/tile-art";
import type { Picture } from "../tileset-models";
import { tileTotal } from "./use-tile-run";

const everyTile = Array.from({ length: tileTotal }, (_, index) => index + 1);

/** The tiles that are done, and empty places for the rest. */
export function TileGrid({
  tiles,
  cell,
  columns,
  gap,
  busy,
}: {
  tiles: readonly Picture[];
  cell: number;
  columns: number;
  gap: number;
  busy: boolean;
}) {
  const style: StyleVars = {
    "--tile": `${cell}px`,
    "--columns": columns,
    "--gap": `${gap}px`,
  };
  return (
    <div className="terrain-grid-scroll">
      <div
        className="terrain-grid"
        style={style}
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- The tiles themselves show the progress.
        role="progressbar"
        aria-label="Tiles done"
        aria-valuemin={0}
        aria-valuemax={tileTotal}
        aria-valuenow={tiles.length}
        aria-valuetext={`${tiles.length} of ${tileTotal}`}
      >
        {everyTile.map((tile, index) => {
          const picture = tiles[index];
          return picture === undefined ? (
            <span
              key={tile}
              data-next={(busy && index === tiles.length) || undefined}
            />
          ) : (
            <PictureView
              key={tile}
              picture={{ ...picture, scale: cell / picture.width }}
              width={cell}
              height={cell}
            />
          );
        })}
      </div>
    </div>
  );
}
