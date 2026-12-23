import { Button } from "@gameartcraft/ui/components/button";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";

import { drawCell } from "../draw";
import { loadImage } from "../images";

const COLUMNS = 8;
const ROWS = 4;
const TILE = 32;
/** The visitor paints corners; each tile looks at the four it touches. */
const WIDE = COLUMNS + 1;

/** Column in `tiles.webp` by painted corners: 1 top left, then clockwise. */
const TILES: Record<number, number> = {
  0: 0,
  1: 1,
  2: 3,
  3: 2,
  4: 14,
  6: 8,
  7: 18,
  8: 12,
  9: 6,
  11: 19,
  12: 13,
  13: 20,
  14: 21,
  15: 4,
};
/** Opposite corners have no tile of their own, so two tiles share the cell. */
const PAIRS: Partial<Record<number, [number, number]>> = {
  5: [1, 14],
  10: [3, 12],
};

/** Rows of `tiles.webp`: the same shapes in three terrains. */
const TERRAINS = ["Meadow", "Snow", "Moonmarsh"];

const corner = (column: number, row: number) => row * WIDE + column;

const ROADS: { name: string; path: number[] }[] = [
  {
    name: "Straight",
    path: Array.from({ length: WIDE }, (_, column) => [
      corner(column, 2),
      corner(column, 3),
    ]).flat(),
  },
  {
    name: "Bend",
    path: [
      ...[0, 1, 2, 3, 4].flatMap((column) => [
        corner(column, 1),
        corner(column, 2),
      ]),
      ...[2, 3, 4].flatMap((row) => [corner(5, row), corner(4, row)]),
      corner(5, 1),
    ],
  },
  {
    name: "Crossroads",
    path: [
      ...Array.from({ length: WIDE }, (_, column) => [
        corner(column, 2),
        corner(column, 3),
      ]).flat(),
      ...[0, 1, 4].flatMap((row) => [corner(4, row), corner(5, row)]),
    ],
  },
  { name: "Clear", path: [] },
];

function drawBoard(
  context: CanvasRenderingContext2D,
  tiles: HTMLImageElement,
  painted: ReadonlySet<number>,
  terrain: number
) {
  context.imageSmoothingEnabled = false;
  for (let row = 0; row < ROWS; row += 1) {
    for (let column = 0; column < COLUMNS; column += 1) {
      const mask =
        (painted.has(corner(column, row)) ? 1 : 0) +
        (painted.has(corner(column + 1, row)) ? 2 : 0) +
        (painted.has(corner(column + 1, row + 1)) ? 4 : 0) +
        (painted.has(corner(column, row + 1)) ? 8 : 0);
      const x = column * TILE;
      const y = row * TILE;
      const plain = [0, 7, 15][(column * 7 + row * 5) % 3] ?? 0;
      const pair = PAIRS[mask];
      if (pair) {
        drawCell(context, tiles, TILE, pair[0], terrain, x, y);
        context.drawImage(
          tiles,
          pair[1] * TILE,
          terrain * TILE + TILE / 2,
          TILE,
          TILE / 2,
          x,
          y + TILE / 2,
          TILE,
          TILE / 2
        );
        continue;
      }
      drawCell(
        context,
        tiles,
        TILE,
        mask === 0 ? plain : (TILES[mask] ?? 0),
        terrain,
        x,
        y
      );
    }
  }
}

/** A small map the visitor paints; the edges choose themselves. */
export function Tiles() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const isStill = useStaticMotion();
  const [own, setOwn] = useState<ReadonlySet<number>>(new Set());
  /** A ready-made road and how many of its corners are down. */
  const [road, setRoad] = useState<{ path: number[]; laid: number } | null>({
    path: ROADS[1]?.path ?? [],
    laid: 0,
  });
  const [terrain, setTerrain] = useState(2);
  const brush = useRef<"draw" | "erase" | null>(null);
  const painted = useMemo(
    () =>
      road === null
        ? own
        : new Set(isStill ? road.path : road.path.slice(0, road.laid)),
    [road, own, isStill]
  );

  const isLaying = road !== null && road.laid < road.path.length && !isStill;
  useEffect(() => {
    if (!isLaying) {
      return () => null;
    }
    const timer = window.setInterval(() => {
      setRoad((now) => now && { ...now, laid: now.laid + 1 });
    }, 45);
    return () => {
      window.clearInterval(timer);
    };
  }, [isLaying]);

  useEffect(() => {
    let isActive = true;
    const draw = async () => {
      const tiles = await loadImage("tiles");
      const context = canvas.current?.getContext("2d");
      if (isActive && context) {
        drawBoard(context, tiles, painted, terrain);
      }
    };
    // oxlint-disable-next-line promise/prefer-await-to-then
    draw().catch(() => null);
    return () => {
      isActive = false;
    };
  }, [painted, terrain]);

  const paint = (event: PointerEvent<HTMLCanvasElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const column = Math.round(
      ((event.clientX - box.left) / box.width) * COLUMNS
    );
    const row = Math.round(((event.clientY - box.top) / box.height) * ROWS);
    const spot = corner(column, row);
    brush.current ??= painted.has(spot) ? "erase" : "draw";
    const next = new Set(painted);
    if (brush.current === "draw") {
      next.add(spot);
    } else {
      next.delete(spot);
    }
    // Painting by hand takes over from a road still being laid.
    setRoad(null);
    setOwn(next);
  };
  const stop = () => {
    brush.current = null;
  };

  return (
    <div className="surface road">
      <header>
        <ToggleGroup
          aria-label="Terrain"
          onValueChange={([next]) => {
            const index = TERRAINS.indexOf(next ?? "");
            if (index !== -1) {
              setTerrain(index);
            }
          }}
          value={[TERRAINS[terrain] ?? ""]}
        >
          {TERRAINS.map((name) => (
            <ToggleGroupItem key={name} value={name}>
              {name}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </header>
      <canvas
        aria-label="A small map. Drag on it to paint a road."
        height={ROWS * TILE}
        onPointerCancel={stop}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          paint(event);
        }}
        onPointerMove={(event) => {
          if (event.buttons > 0) {
            paint(event);
          }
        }}
        onPointerUp={stop}
        ref={canvas}
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- The picture is drawn live, so it cannot be an img.
        role="img"
        width={COLUMNS * TILE}
      />
      <div className="options">
        {ROADS.map(({ name, path }) => (
          <Button
            key={name}
            onClick={() => {
              setRoad({ path, laid: 0 });
            }}
            size="compact"
            variant={name === "Clear" ? "ghost" : "secondary"}
          >
            {name}
          </Button>
        ))}
      </div>
    </div>
  );
}
