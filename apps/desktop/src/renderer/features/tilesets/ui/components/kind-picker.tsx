import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";

import exampleSteps from "../../assets/example-steps.png";
import kindTerrain from "../../assets/kind-terrain.png";
import textureLeaves from "../../assets/texture-leaves.png";
import type { TilesetDraft } from "../tileset-models";
import { kindLabels } from "../tileset-text";
import { PictureView } from "./tile-art";

const kinds = [
  {
    kind: "platform",
    note: "Ground and sky",
    art: { src: exampleSteps, width: 448, height: 320, scale: 0.2143, y: -14 },
  },
  {
    kind: "texture",
    note: "One tile, repeats",
    art: { src: textureLeaves, width: 64, height: 64, scale: 0.75 },
  },
  {
    kind: "terrain",
    note: "Joins textures",
    art: { src: kindTerrain, width: 320, height: 192, scale: 0.3, y: -7 },
  },
] as const;

export function KindPicker({
  value,
  onChange,
  disabled,
}: {
  value: TilesetDraft["kind"];
  onChange: (kind: TilesetDraft["kind"]) => void;
  disabled: boolean;
}) {
  return (
    <ToggleGroup
      aria-label="Kind of tileset"
      className="tilesets-kinds"
      value={[value]}
      disabled={disabled}
      onValueChange={([next]) => {
        const picked = kinds.find(({ kind }) => kind === next);
        if (picked !== undefined) {
          onChange(picked.kind);
        }
      }}
    >
      {kinds.map(({ kind, note, art }) => (
        <ToggleGroupItem key={kind} value={kind}>
          <PictureView
            picture={art}
            width={96}
            height={44}
            repeat={kind === "texture"}
          />
          <span>
            <strong>{kindLabels[kind]}</strong> <span>{note}</span>
          </span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
