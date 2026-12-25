import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { Lock } from "lucide-react";
import { useEffect, useRef } from "react";

import { cuts, pick, useLook } from "../choices";
import { hex } from "../colour";
import { loadImage } from "../images";
import { landColours, palettes } from "../palettes";
import type { Coat, Material, PaletteId } from "../palettes";
import { repaint } from "../repaint";
import { useShared } from "../state";
import { paintPiece } from "../village";

const order: PaletteId[] = [
  "academy",
  "farm",
  "cherry",
  "lagoon",
  "lavender",
  "autumn",
  "rain",
  "frost",
  "dunes",
  "moon",
];

const materials: { id: Material; name: string }[] = [
  { id: "roof", name: "Roofs" },
  { id: "shop", name: "Shops" },
  { id: "wall", name: "Walls" },
  { id: "wood", name: "Wood" },
  { id: "path", name: "Paths" },
  { id: "light", name: "Light" },
  { id: "fir", name: "Firs" },
  { id: "tree", name: "Trees" },
  { id: "bush", name: "Bushes" },
  { id: "grass", name: "Grass" },
  { id: "flower", name: "Flowers" },
  { id: "water", name: "Water" },
];

const VIEW = 96;
/** A bank with water on the map, repainted for the previews. */
const BANK = { x: 72, y: 6244 };
/** Pieces of the lane in each preview, back to front: left and top edge. */
const PIECES: { kind: string; x: number; y: number; coat?: number }[] = [
  { kind: "lane-fir", x: -52, y: -46, coat: 1 },
  { kind: "ink-shop", x: -14, y: -24 },
  { kind: "bank", x: 0, y: 50 },
  { kind: "bush", x: -42, y: 41 },
  { kind: "lane-fir", x: 46, y: -30, coat: 0 },
];

/** Roof, wall, lit windows, trees, lawn and water in one palette. */
async function drawVignette(
  canvas: HTMLCanvasElement,
  id: PaletteId,
  known: ReturnType<typeof cuts.get>
) {
  const [props, ground, terrain] = await Promise.all([
    loadImage("props"),
    loadImage("ground"),
    loadImage("terrain"),
  ]);
  const context = canvas.getContext("2d");
  if (!context) {
    return;
  }
  const bank = document.createElement("canvas");
  bank.width = VIEW;
  bank.height = VIEW;
  const land = bank.getContext("2d");
  land?.drawImage(ground, -BANK.x, -BANK.y);
  land?.drawImage(terrain, -BANK.x, -BANK.y);
  const lawn = repaint(bank, landColours(id));
  context.drawImage(lawn, 0, 0);
  const { mix } = palettes[id];
  const coats: Coat[] = [
    mix[0] ?? "fir",
    mix.find((c) => c !== mix[0]) ?? "fir",
  ];
  for (const { kind, x, y, coat } of PIECES) {
    const cut = known[kind];
    if (kind === "bank") {
      // The lawn in front hides the foot of the shop.
      context.drawImage(lawn, 0, y, VIEW, VIEW - y, 0, y, VIEW, VIEW - y);
    } else if (cut) {
      const wears = coat === undefined ? "bush" : coats[coat];
      context.drawImage(
        paintPiece(props, cut, kind.replace("lane-", ""), id, wears),
        x,
        y
      );
    }
  }
}

/** A corner of the village, painted in one palette. */
function Vignette({ id }: { id: PaletteId }) {
  const known = useShared(cuts, (state) => state);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (canvas.current && known["ink-shop"]) {
      // oxlint-disable-next-line promise/prefer-await-to-then -- The name stays.
      drawVignette(canvas.current, id, known).catch(() => null);
    }
  }, [id, known]);
  return <canvas aria-hidden="true" height={VIEW} ref={canvas} width={VIEW} />;
}

/** The palette page of Art Direction: each palette as the place it paints. */
export function Colours() {
  const palette = useLook("palette") ?? "academy";
  const { name, ramps, ink } = palettes[palette];
  const count = new Set([...ink, ...Object.values(ramps).flat()]).size;
  return (
    <div className="surface palettes">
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
      <dl aria-label={`Colours of ${name}`} className="swatches" key={palette}>
        {materials.map((material) => (
          <div key={material.id}>
            <dt>{material.name}</dt>
            <dd>
              {ramps[material.id].map((colour, step) => (
                <i
                  // oxlint-disable-next-line react/no-array-index-key -- Steps never move.
                  key={step}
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
