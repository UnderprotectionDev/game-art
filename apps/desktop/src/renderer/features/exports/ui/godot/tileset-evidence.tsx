import { joinLabels } from "../../../animations/store/join-labels";
import { useDelivery } from "./delivery-env";
import { ToCheckTile } from "./delivery-evidence";
import type { Content, Delivery } from "./delivery-kind";
import { EvidenceTile, FactRows } from "./delivery-parts";
import { count } from "./delivery-words";
import { useTileset } from "./tileset-env";
import { SampleMap } from "./tileset-views";
import { terrainsOf, tileSizeText, tilesetOf } from "./tileset-words";

const mapSize = { width: 374, height: 157 };

/** A sample map beside the delivery. */
export function SampleMapTile({
  content,
  title = "Sample map",
}: {
  content: Content;
  title?: string;
}) {
  return (
    <EvidenceTile title={title} note="drawn here, not in Godot">
      <SampleMap content={content} {...mapSize} />
    </EvidenceTile>
  );
}

/** What Godot's terrain brush gets to work with. */
export function TerrainRulesTile({ content }: { content: Content }) {
  const tileset = tilesetOf(content);
  const { rules, tiles, tileSize } = tileset;
  const extras = rules.kind === "sides" ? tiles - rules.set : 0;
  const terrains = terrainsOf(tileset);
  return (
    <EvidenceTile
      title="Terrain rules"
      note={
        rules.kind === "corners" ? "match corners" : "match corners and sides"
      }
    >
      <FactRows
        rows={[
          {
            label: terrains.length === 1 ? "Terrain" : "Terrains",
            value: terrains.map(({ name }) => name).join(", "),
          },
          {
            label: "Tiles",
            value:
              rules.kind === "corners"
                ? `${tiles}, for all 16 corner cases`
                : `${rules.set}${extras === 0 ? "" : ` and ${count(extras, "extra picture")}`}`,
          },
          { label: "Tile size", value: tileSizeText(tileSize) },
        ]}
      />
    </EvidenceTile>
  );
}

function BrushTile({ content }: { content: Content }) {
  const { view, place } = useTileset();
  const { rules } = tilesetOf(content);
  return (
    <EvidenceTile title="Check in Godot" note="we cannot see it">
      <p>
        Paint with the terrain brush in your own map to confirm the rules.
        {rules.kind === "corners" &&
          ` ${rules.upper.name} on empty cells ends in ${rules.lower.name}. Paint ${rules.lower.name} first, or one cell past the map, to avoid that.`}
      </p>
      {place.pixelArt && !view.target.nearestFilter && (
        <p>
          Set the map’s Texture Filter to Nearest, so its pixels stay sharp.
        </p>
      )}
    </EvidenceTile>
  );
}

/** Beside a tileset that is about to be written, or on its way. */
export function FirstTilesetEvidence({ content }: { content: Content }) {
  return (
    <>
      <TerrainRulesTile content={content} />
      <SampleMapTile content={content} />
      <BrushTile content={content} />
    </>
  );
}

export function CheckTilesetTile({
  delivery: { content, picture, resource, replaces },
}: {
  delivery: Delivery;
}) {
  const { kind } = useDelivery();
  const terrains = terrainsOf(tilesetOf(content)).map(({ name }) => name);
  return (
    <ToCheckTile
      points={[
        ...(picture.before === "same"
          ? []
          : ["Godot imported the new picture"]),
        ...(resource.before === "same"
          ? []
          : [`Godot read the new ${kind.resource}`]),
        ...(replaces === null
          ? []
          : ["Cells you painted still show their tiles"]),
        `The terrain brush paints ${joinLabels(terrains)}`,
      ]}
    />
  );
}
