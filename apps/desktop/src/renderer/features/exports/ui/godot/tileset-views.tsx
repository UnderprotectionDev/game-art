import type { GodotTilesetContent } from "@gameartcraft/contracts";
import type { ReactNode } from "react";

import { GroundView, TileView } from "../../../tilesets/ui/components/tile-art";
import type { StyleVars } from "../../../tilesets/ui/components/tile-art";
import {
  corner,
  firstSeed,
  groundSize,
  terrainGround,
} from "../../../tilesets/ui/terrain/terrain-layout";
import { layoutSize } from "../../../tilesets/ui/tile-layout";
import type { TileLayout } from "../../../tilesets/ui/tileset-models";
import { groundJoins, platformSets } from "../../../tilesets/ui/tileset-tiles";
import { AtlasGrid } from "./atlas-grid";
import { replacedBy, useDelivery } from "./delivery-env";
import { useRevisionLabel } from "./delivery-frame";
import type { Content, Delivery, LeftOnDisk } from "./delivery-kind";
import { FileText } from "./delivery-parts";
import { deliveryName } from "./delivery-words";
import { useAtlas } from "./tileset-env";
import { TilesetViewer } from "./tileset-viewer";
import type { TilesetStage, TilesetTab } from "./tileset-viewer";
import {
  extraOf,
  mismatchText,
  pictureSize,
  placeOf,
  placeText,
  tileNumbers,
  tilesetOf,
} from "./tileset-words";

const atlasRoom = 288;
const compareRoom = 256;
const mapRoom = 572;
const enlarged = 144;

const terrainMap = terrainGround(
  "island",
  firstSeed,
  groundSize.columns,
  groundSize.rows
);
const sampleOf = ({ rules }: GodotTilesetContent): TileLayout =>
  rules.kind === "corners" ? terrainMap : platformSets[rules.set].sample;

/** A map painted with this atlas. We draw it; Godot has no part in it. */
export function SampleMap({
  content,
  cell: fixed,
  empty,
  width = 0,
  height = 0,
}: {
  content: Content;
  /** A tile's width. Without it the map fits `width` and `height`. */
  cell?: number;
  empty?: readonly number[];
  width?: number;
  height?: number;
}) {
  const tileset = tilesetOf(content);
  const layout = sampleOf(tileset);
  const { atlas, failed } = useAtlas(tileset);
  const { columns, rows } = layoutSize(layout);
  const cell = fixed ?? Math.min(width / columns, height / rows);
  return (
    <div
      className="godot-sample-map"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- The map is drawn on a canvas.
      role="img"
      aria-label="Sample map"
      style={{ width: columns * cell, height: rows * cell }}
    >
      {atlas && (
        <GroundView atlas={atlas} layout={layout} missing={empty} cell={cell} />
      )}
      {failed && <p role="alert">This picture can’t be read.</p>}
    </div>
  );
}

export function sampleTab(
  content: Content,
  empty?: readonly number[]
): TilesetTab {
  const tileset = tilesetOf(content);
  const { columns } = layoutSize(sampleOf(tileset));
  return {
    name: "Sample map",
    width: columns * tileset.tileSize,
    room: mapRoom,
    render: ({ scale }) => (
      <div className="godot-tileset-map">
        <SampleMap
          content={content}
          cell={tileset.tileSize * scale}
          empty={empty}
        />
      </div>
    ),
  };
}

const terrainCorners = [
  ["upper left", corner.topLeft],
  ["upper right", corner.topRight],
  ["lower left", corner.bottomLeft],
  ["lower right", corner.bottomRight],
] as const;
const groundPlaces = [
  "upper left",
  "top",
  "upper right",
  "left",
  "right",
  "lower left",
  "bottom",
  "lower right",
];

interface Mark {
  place: string;
  /** The terrain it joins, unless it is open. */
  terrain?: { name: string; color: string };
}

/** What the edge of a tile joins. */
function marksOf(tileset: GodotTilesetContent, tile: number): Mark[] {
  const { rules } = tileset;
  if (rules.kind === "corners") {
    return terrainCorners.map(([place, bit]) => ({
      place,
      terrain:
        Math.floor((tile - 1) / bit) % 2 === 1 ? rules.upper : rules.lower,
    }));
  }
  const joins = groundJoins(extraOf(tileset, tile) ?? tile);
  return groundPlaces.map((place) => ({
    place,
    terrain: joins.includes(place) ? rules.ground : undefined,
  }));
}

function Swatch({ name, color }: { name: string; color: string }) {
  const style: StyleVars = { "--terrain": color };
  return (
    <span className="godot-terrain-name" style={style}>
      <i aria-hidden="true" />
      {name}
    </span>
  );
}

function MarksText({
  tileset,
  tile,
}: {
  tileset: GodotTilesetContent;
  tile: number;
}) {
  const { rules } = tileset;
  if (rules.kind === "corners") {
    return (
      <p>
        Each corner says which terrain it joins: <Swatch {...rules.lower} /> or{" "}
        <Swatch {...rules.upper} />. Godot’s terrain brush uses these four marks
        to pick the tile.
      </p>
    );
  }
  const base = extraOf(tileset, tile);
  return (
    <>
      <p>
        A filled mark joins <Swatch {...rules.ground} />. A dark, dashed one
        stays open. Godot’s terrain brush uses these marks to pick the tile.
      </p>
      {base !== null && (
        <p>
          An extra picture of tile {placeText(placeOf(tileset, base))}. Godot
          picks one of them at random.
        </p>
      )}
    </>
  );
}

/** The selected tile, larger, with what its edge joins. */
function EnlargedTile({
  tileset,
  tile,
}: {
  tileset: GodotTilesetContent;
  tile: number;
}) {
  const { atlas } = useAtlas(tileset);
  const marks = marksOf(tileset, tile);
  const said = marks
    .map(({ place, terrain }) => `${place} ${terrain?.name ?? "open"}`)
    .join(", ");
  return (
    <section className="godot-tile-detail" aria-label="Selected tile">
      <h3>Tile {placeText(placeOf(tileset, tile))}</h3>
      <div
        className="godot-tile-large"
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- The marks lie over a cut-out of the atlas.
        role="img"
        aria-label={said}
      >
        {atlas && <TileView atlas={atlas} tile={tile} size={enlarged} />}
        {marks.map(({ place, terrain }) => {
          const style: StyleVars | undefined = terrain && {
            "--terrain": terrain.color,
          };
          return (
            <i
              key={place}
              data-place={place}
              data-open={terrain === undefined || undefined}
              style={style}
            />
          );
        })}
      </div>
      <MarksText {...{ tileset, tile }} />
    </section>
  );
}

const widthOf = ({ atlas, tileSize }: GodotTilesetContent) =>
  atlas.columns * tileSize;

/** One atlas and its selected tile. */
export function atlasTab(
  name: string,
  title: string,
  content: Content,
  empty?: readonly number[]
) {
  const tileset = tilesetOf(content);
  return {
    name,
    width: widthOf(tileset),
    room: atlasRoom,
    render: (stage: TilesetStage) => (
      <div className="godot-atlas-view">
        <div>
          <h3>
            <FileText text={title} />
          </h3>
          <AtlasGrid {...{ tileset, empty }} {...stage} label={title} />
        </div>
        <EnlargedTile tileset={tileset} tile={stage.tile} />
      </div>
    ),
  } satisfies TilesetTab;
}

export type Tone = "muted" | "info" | "danger";

/** One of two pictures side by side. */
export function ComparedPicture({
  title,
  note,
  tone = "muted",
  caption,
  captionTone,
  children,
}: {
  title: string;
  note: string;
  tone?: Tone;
  caption: string;
  captionTone?: "danger";
  children: ReactNode;
}) {
  return (
    <figure>
      <figcaption>
        <b>{title}</b>
        <span data-tone={tone}>{note}</span>
      </figcaption>
      {children}
      <p data-tone={captionTone}>{caption}</p>
    </figure>
  );
}

export interface ComparedAtlas {
  title: string;
  note: string;
  tone?: Tone;
  content: GodotTilesetContent;
  empty?: readonly number[];
  /** Instead of the name of the selected tile. */
  caption?: string;
}

/** What stands below two compared atlases for the selected tile. */
function captionOf(
  { content }: ComparedAtlas,
  other: ComparedAtlas,
  tile: number,
  later: boolean
) {
  const name = `Tile ${placeText(placeOf(content, tile))}`;
  if (!tileNumbers(content).includes(tile)) {
    return `${name} · not there`;
  }
  if (!later) {
    return name;
  }
  return tileNumbers(other.content).includes(tile)
    ? `${name} · same place, same rules`
    : `${name} · new`;
}

/** Two atlases side by side. A tile is selected in both. */
export function compareAtlases(
  left: ComparedAtlas,
  right: ComparedAtlas,
  name = "Compare"
): TilesetTab {
  return {
    name,
    width: Math.max(widthOf(left.content), widthOf(right.content)),
    room: compareRoom,
    render: (stage) => (
      <div className="godot-compared">
        {[left, right].map((side, index) => (
          <ComparedPicture
            key={side.title}
            {...{ ...side, content: undefined }}
            captionTone={
              side.empty === undefined || side.empty.length === 0
                ? undefined
                : "danger"
            }
            caption={
              side.caption ??
              captionOf(side, index === 0 ? right : left, stage.tile, index > 0)
            }
          >
            <AtlasGrid
              {...stage}
              tileset={side.content}
              label={side.title}
              empty={side.empty}
            />
          </ComparedPicture>
        ))}
      </div>
    ),
  };
}

/** The delivered atlas beside the one that would replace it. */
export function useCompareTab() {
  const revision = useRevisionLabel();
  return (
    before: Delivery,
    content: Content,
    {
      now = "On disk now",
      after = "After this delivery",
      name,
    }: { now?: string; after?: string; name?: string } = {}
  ) =>
    compareAtlases(
      {
        title: now,
        note: `${deliveryName(before)} · ${revision(before.content)}`,
        content: tilesetOf(before.content),
      },
      {
        title: after,
        note: `${name ?? "New"} · ${revision(content)}`,
        tone: "info",
        content: tilesetOf(content),
      }
    );
}

const pictureTitle = (
  { name }: { name: string },
  content: GodotTilesetContent
) => `${name} · ${pictureSize(content)}`;

export function TilesetContentViewer({ content }: { content: Content }) {
  const { view } = useDelivery();
  const tileset = tilesetOf(content);
  return (
    <TilesetViewer
      tileset={tileset}
      tabs={[
        atlasTab("Atlas", pictureTitle(view.pictures[0], tileset), content),
        sampleTab(content),
      ]}
    />
  );
}

/** What a stopped or unfinished delivery left, as an atlas. */
export function LeftTilesetViewer({
  delivery,
  before,
  shown,
  text,
  compare,
}: LeftOnDisk) {
  const revision = useRevisionLabel();
  const compareTab = useCompareTab();
  const content = tilesetOf(delivery.content);
  const onDisk = shown && tilesetOf(shown.delivery.content);
  return (
    <TilesetViewer
      tileset={content}
      tabs={[
        {
          name: "On disk now",
          width: widthOf(onDisk ?? content),
          room: atlasRoom,
          render: (stage) => (
            <div className="godot-left-atlas">
              {shown && onDisk && (
                <figure>
                  <figcaption>
                    <b>{shown.label}</b>
                    <span
                      data-tone={shown.delivery === delivery ? "info" : "muted"}
                    >
                      {revision(onDisk)}
                    </span>
                  </figcaption>
                  <AtlasGrid {...stage} tileset={onDisk} label={shown.label} />
                </figure>
              )}
              <p>
                <FileText text={text ?? mismatchText(delivery, before)} />
              </p>
              {text === null && (
                <small>
                  We worked this out from the files. We have not seen it in
                  Godot.
                </small>
              )}
            </div>
          ),
        },
        ...(compare && before ? [compareTab(before, content, compare)] : []),
      ]}
    />
  );
}

export function TilesetReceiptViewer({ delivery }: { delivery: Delivery }) {
  const { view } = useDelivery();
  const {
    content,
    pictures: [picture],
  } = delivery;
  const tileset = tilesetOf(content);
  const before = replacedBy(view, delivery);
  return (
    <TilesetViewer
      tileset={tileset}
      tabs={[
        atlasTab("On disk now", pictureTitle(picture, tileset), content),
        ...(before === undefined
          ? []
          : [
              atlasTab(
                `Before ${deliveryName(delivery)}`,
                `${deliveryName(before)} · kept in GameArtCraft`,
                before.content
              ),
            ]),
        sampleTab(content),
      ]}
    />
  );
}
