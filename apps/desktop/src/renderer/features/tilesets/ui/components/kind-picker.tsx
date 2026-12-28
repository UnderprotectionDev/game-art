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
    disabledReason: "Terrain is not available yet.",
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
        if (next === "platform" || next === "texture") {
          onChange(next);
        }
      }}
    >
      {kinds.map((option) => {
        const reason =
          "disabledReason" in option ? option.disabledReason : undefined;
        return (
          <ToggleGroupItem
            key={option.kind}
            value={option.kind}
            aria-disabled={reason === undefined ? undefined : true}
            title={reason}
          >
            <PictureView
              picture={option.art}
              width={96}
              height={44}
              repeat={option.kind === "texture"}
            />
            <span>
              <strong>{kindLabels[option.kind]}</strong>{" "}
              <span>{option.note}</span>
            </span>
            {reason !== undefined && <span className="sr-only"> {reason}</span>}
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}
