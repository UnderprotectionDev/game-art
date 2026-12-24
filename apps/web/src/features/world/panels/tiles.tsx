import { Button } from "@gameartcraft/ui/components/button";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { Eraser, Paintbrush } from "lucide-react";
import { useEffect, useState } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";

import { here } from "../choices";
import { corner, land, raise, TERRAINS, tilesOf } from "../land";
import { useShared } from "../state";

/** Raised corners from a drawing: the first column stands at the shore. */
function shape(rows: string[]) {
  return rows.flatMap((marks, row) =>
    marks
      .split("")
      .flatMap((mark, column) =>
        mark === "#" ? [corner(12 + column, row + 2)] : []
      )
  );
}

const SHAPES = [
  { name: "Island", path: shape(["..###", ".#####", ".#####", "..###"]) },
  {
    name: "Lagoon",
    path: shape([".#####", "##...##", "##...##", ".#####"]),
  },
  {
    name: "Heart",
    path: shape([".##.##", ".#####", "..###", "...#"]),
  },
];

function clear() {
  land.setState((current) => ({
    ...current,
    erasing: false,
    corners: new Set(),
  }));
}

/** The land lies on the map itself; the panel holds the paints. */
export function Tiles() {
  const isStill = useStaticMotion();
  const isHere = useShared(here, (state) => state === "tiles");
  const erasing = useShared(land, (state) => state.erasing);
  const terrain = useShared(land, (state) => state.terrain);
  const corners = useShared(land, (state) => state.corners);
  /** Corners of a ready-made shape that are still to be raised. */
  const [waiting, setWaiting] = useState<number[]>(SHAPES[0]?.path ?? []);

  // The first island builds itself, to show what the lake is for.
  useEffect(() => {
    if (!isHere || waiting.length === 0) {
      return () => null;
    }
    const timer = window.setTimeout(
      () => {
        const [next, ...rest] = waiting;
        for (const spot of isStill ? waiting : [next]) {
          if (spot !== undefined) {
            raise(spot, true);
          }
        }
        setWaiting(isStill ? [] : rest);
      },
      isStill ? 0 : 70
    );
    return () => {
      window.clearTimeout(timer);
    };
  }, [isHere, waiting, isStill]);

  const count = tilesOf(corners);
  return (
    <div className="surface ground">
      <ToggleGroup
        aria-label="Terrain"
        onValueChange={([next]) => {
          const index = TERRAINS.indexOf(next ?? "");
          if (index !== -1) {
            land.setState((current) => ({ ...current, terrain: index }));
          }
        }}
        value={[TERRAINS[terrain] ?? ""]}
      >
        {TERRAINS.map((name) => (
          <ToggleGroupItem key={name} value={name}>
            <i aria-hidden="true" />
            {name}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <div className="brush-tools">
        <ToggleGroup
          aria-label="Lake tools"
          value={[erasing ? "erase" : "draw"]}
          onValueChange={([tool]) => {
            if (!tool) {
              return;
            }
            setWaiting([]);
            land.setState((current) => ({
              ...current,
              erasing: tool === "erase",
            }));
          }}
        >
          <ToggleGroupItem value="draw">
            <Paintbrush size={16} />
            Draw
          </ToggleGroupItem>
          <ToggleGroupItem value="erase">
            <Eraser size={16} />
            Erase
          </ToggleGroupItem>
        </ToggleGroup>
        <output>{count === 0 ? "Open water" : `${count} tiles`}</output>
      </div>
      <div className="options">
        {SHAPES.map(({ name, path }) => (
          <Button
            key={name}
            onClick={() => {
              clear();
              setWaiting(path);
            }}
            size="compact"
            variant="secondary"
          >
            {name}
          </Button>
        ))}
        <Button
          onClick={() => {
            setWaiting([]);
            clear();
          }}
          size="compact"
          variant="ghost"
        >
          Clear
        </Button>
      </div>
    </div>
  );
}
