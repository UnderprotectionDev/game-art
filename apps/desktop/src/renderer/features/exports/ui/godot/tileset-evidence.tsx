import { joinLabels } from "../../../animations/store/join-labels";
import { useDelivery } from "./delivery-env";
import { ToCheckTile } from "./delivery-evidence";
import type { Content, Delivery } from "./delivery-kind";
import { EvidenceTile, FactRows, FileText } from "./delivery-parts";
import { count } from "./delivery-words";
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

/** What the user does with the TileSet in Godot. */
function InYourSceneTile({ content }: { content: Content }) {
  const { view } = useDelivery();
  const { rules } = tilesetOf(content);
  return (
    <EvidenceTile title="In your scene" note="you do this in Godot">
      <p>
        <FileText
          text={`Set ${view.resource.name} as the Tile Set of a TileMapLayer, then paint with its terrain brush to confirm the rules.`}
        />
      </p>
      {rules.kind === "corners" && (
        <p>
          {rules.upper.name} on empty cells ends in {rules.lower.name}. Paint{" "}
          {rules.lower.name} first, or one cell past the map, to avoid that.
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
      <InYourSceneTile content={content} />
    </>
  );
}

export function CheckTilesetTile({
  delivery: {
    content,
    pictures: [picture],
    resource,
    replaces,
  },
}: {
  delivery: Delivery;
}) {
  const { kind } = useDelivery();
  const terrains = terrainsOf(tilesetOf(content)).map(({ name }) => name);
  return (
    <>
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
      <InYourSceneTile content={content} />
    </>
  );
}
