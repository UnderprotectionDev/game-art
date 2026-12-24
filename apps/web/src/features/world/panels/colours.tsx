import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { Lock } from "lucide-react";
import { useEffect, useRef } from "react";

import { cuts, pick, useLook } from "../choices";
import { hex, paletteColours, palettes } from "../colour";
import type { Material, PaletteId } from "../colour";
import { noise } from "../draw";
import { loadImage, repaint } from "../images";
import { useShared } from "../state";

const order: PaletteId[] = ["academy", "harvest", "snowfall", "moonlit"];

const materials: { id: Material; name: string }[] = [
  { id: "leaf", name: "Leaves" },
  { id: "land", name: "Grass" },
  { id: "water", name: "Water" },
  { id: "violet", name: "Roofs" },
  { id: "rose", name: "Cloth" },
  { id: "gold", name: "Light" },
  { id: "wood", name: "Wood" },
  { id: "wall", name: "Plaster" },
  { id: "stone", name: "Stone" },
];

const VIEW = { w: 100, h: 88 };
/** Pieces of the lane in each preview, back to front: left and top edge. */
const PIECES = [
  { kind: "fir", x: -30, y: -28 },
  { kind: "ink-shop", x: 8, y: 2 },
  { kind: "wildflowers", x: -18, y: 74 },
];

/** A corner of the lane, painted in one palette. */
function Vignette({ id }: { id: PaletteId }) {
  const known = useShared(cuts, (state) => state);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let isActive = true;
    const draw = async () => {
      const props = await loadImage("props");
      const context = canvas.current?.getContext("2d");
      if (!isActive || !context || !canvas.current) {
        return;
      }
      context.clearRect(0, 0, VIEW.w, VIEW.h);
      for (const { kind, x, y } of PIECES) {
        const cut = known[kind];
        if (cut) {
          const { u, v, w, h } = cut;
          context.drawImage(props, u, v, w, h, x, y, w, h);
        }
      }
      const painted = repaint(canvas.current, paletteColours(id));
      const { land } = palettes[id].ramps;
      context.fillStyle = hex(land[3] ?? 0);
      context.fillRect(0, 0, VIEW.w, VIEW.h);
      // Tufts, so the lawn is not one flat colour.
      for (let tuft = 0; tuft < 70; tuft += 1) {
        context.fillStyle = hex(land[tuft % 3 === 0 ? 2 : 4] ?? 0);
        const left = Math.floor(noise(tuft, 1) * VIEW.w);
        context.fillRect(left, Math.floor(noise(tuft, 2) * VIEW.h), 3, 1);
      }
      context.drawImage(painted, 0, 0);
    };
    // oxlint-disable-next-line promise/prefer-await-to-then
    draw().catch(() => null);
    return () => {
      isActive = false;
    };
  }, [id, known]);
  return (
    <canvas aria-hidden="true" height={VIEW.h} ref={canvas} width={VIEW.w} />
  );
}

/** The palette page of Art Direction: each palette as the lane it paints. */
export function Colours() {
  const palette = useLook("palette") ?? "academy";
  const { name, ramps } = palettes[palette];
  const count = new Set(Object.values(ramps).flat()).size;
  return (
    <div className="surface palette">
      <header>
        <h3>{name}</h3>
        <span className="data">{count} colours</span>
        <span className="locked">
          <Lock aria-hidden="true" size={14} strokeWidth={2.25} />
          Palette lock on
        </span>
      </header>
      <ToggleGroup
        aria-label="Project palette"
        onValueChange={([next]) => {
          const id = order.find((known) => known === next);
          if (id) {
            pick({ palette: id === "academy" ? null : id });
          }
        }}
        value={[palette]}
      >
        {order.map((id) => (
          <ToggleGroupItem key={id} value={id}>
            <Vignette id={id} />
            {palettes[id].name}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <dl aria-label={`Colours of ${name}`} className="ramps" key={palette}>
        {materials.map((material) => (
          <div key={material.id}>
            <dt>{material.name}</dt>
            <dd>
              {ramps[material.id].map((colour) => (
                <i
                  key={colour}
                  style={{ background: hex(colour) }}
                  title={hex(colour)}
                />
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
