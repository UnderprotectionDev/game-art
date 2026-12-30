import type {
  GodotAtlasPlace,
  GodotTilesetContent,
  GodotTilesetProblem,
  TerrainOrigin,
  TerrainSource,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import type { ReactNode } from "react";

import { joinLabels } from "../../../animations/store/join-labels";
import { shortId } from "../../../editor/ui/workspace/editor-env";
import { PictureView } from "../../../tilesets/ui/components/tile-art";
import type { SourceSide } from "../../../tilesets/ui/terrain/source-text";
import { useSourcesNow } from "../../../tilesets/ui/terrain/use-source-pictures";
import { AtlasGrid } from "./atlas-grid";
import { deliveryOf, useDelivery } from "./delivery-env";
import {
  DeliveryFrame,
  DeliveryHistory,
  useRevisionLabel,
} from "./delivery-frame";
import type { Delivery } from "./delivery-kind";
import {
  DeliveryLedger,
  EvidenceTile,
  PathWell,
  RailNote,
} from "./delivery-parts";
import type { LedgerRow } from "./delivery-parts";
import {
  count,
  deliveryName,
  folderPath,
  ledgerPath,
  revisionName,
  stampText,
} from "./delivery-words";
import { useTileset } from "./tileset-env";
import { TilesetViewer } from "./tileset-viewer";
import {
  atlasTab,
  ComparedPicture,
  compareAtlases,
  sampleTab,
} from "./tileset-views";
import {
  pictureSize,
  placesText,
  placeText,
  tileAt,
  tilesetOf,
  tileSizeText,
} from "./tileset-words";

type Changed = Extract<TerrainSource["now"], { state: "changed" }>;

/** The sources that are newer than the atlas. */
export const newerSources = (origin: TerrainOrigin | null) =>
  origin === null
    ? []
    : (["upper", "lower"] as const).flatMap((side) => {
        const { name, now, revision } = origin[side];
        return now.state === "changed"
          ? [{ side, name, now, was: shortId("A", revision.assetId) }]
          : [];
      });
type NewerSource = ReturnType<typeof newerSources>[number];

/** The delivery whose files are on the disk. */
function useLastDelivery() {
  const { view } = useDelivery();
  const { disk } = view;
  return disk.kind === "new" ? undefined : deliveryOf(view, disk.deliveryId);
}

function CloseButton() {
  const { onBack } = useDelivery().place;
  return (
    <Button variant="secondary" onClick={onBack}>
      Close
    </Button>
  );
}

function BlockedFrame({
  status,
  tone,
  children,
  fix,
  last,
  ...frame
}: Pick<
  Parameters<typeof DeliveryFrame>[0],
  "title" | "summary" | "viewer" | "evidence" | "ledger" | "heading"
> & {
  status: string;
  tone: "warning" | "success";
  /** What the user can do about it. */
  children: ReactNode;
  fix: string;
  last: Delivery | undefined;
}) {
  const { view, place } = useDelivery();
  const handleFix = place.onBack;
  return (
    <DeliveryFrame
      {...frame}
      state={
        <>
          <PathWell
            file={view.pictures[0].name}
            folder={folderPath(view.target.resFolder)}
            {...{ status, tone }}
          />
          {children}
        </>
      }
      list={last && <DeliveryHistory />}
      actions={
        <>
          <Button onClick={handleFix}>{fix}</Button>
          <CloseButton />
        </>
      }
    />
  );
}

const leftAlone = { kind: "same", label: "Left alone", quiet: true } as const;

/** The file of a source, larger, next to the atlas that lacks it. */
function SourcePicture({
  side,
  size,
  origin,
}: {
  side: SourceSide;
  size: number;
  origin: TerrainOrigin;
}) {
  const { orpc, projectId, place } = useTileset();
  const sources = useSourcesNow(
    { orpc, projectId, active: true, resultId: place.resultId },
    origin,
    { upper: undefined, lower: undefined }
  );
  const { picture, failed } = sources[side];
  return (
    <div
      className="godot-source-picture"
      data-smooth={
        picture !== undefined && picture.width > size ? true : undefined
      }
      style={{ width: size, height: size }}
    >
      {picture && (
        <PictureView
          picture={{ ...picture, scale: size / picture.width }}
          width={size}
          height={size}
        />
      )}
      {failed && <p role="alert">This picture can’t be read.</p>}
    </div>
  );
}

const lower = (name: string) => name.toLowerCase();
const savedText = ({ savedAt }: Changed) => `saved ${stampText(savedAt)}`;

/** A source of the atlas changed after it was built. */
export function OutOfDate({
  origin,
  newer,
}: {
  origin: TerrainOrigin;
  newer: readonly [NewerSource, ...NewerSource[]];
}) {
  const { view, name, kind } = useDelivery();
  const revision = useRevisionLabel();
  const last = useLastDelivery();
  const { content, pictures, resource } = view;
  const [picture] = pictures;
  const [first] = newer;
  const names = joinLabels(newer.map((source) => lower(source.name)));
  const one = newer.length === 1;
  const shown = tilesetOf((last ?? view).content);
  const sources = one ? "source" : "sources";
  const onDisk = last && `${deliveryName(last)} (${revisionName(shown)})`;
  /** The atlas on the disk is the one that is out of date. */
  const same =
    shown.revision.revisionId === tilesetOf(content).revision.revisionId;
  const files = [
    [picture, last ? `${deliveryName(last)} · ${revision(shown)}` : "Nothing"],
    [resource, last ? kind.words(shown).resource : "Nothing"],
  ] as const;
  return (
    <BlockedFrame
      title="This atlas is out of date"
      summary={`Its ${names} ${sources} changed · ${last ? "your Godot files did not" : "nothing was written"}`}
      viewer={
        <TilesetViewer
          tileset={shown}
          tabs={[
            {
              name: "Atlas and source",
              width: shown.atlas.columns * shown.tileSize,
              room: 256,
              render: (stage) => (
                <div className="godot-compared">
                  <ComparedPicture
                    title={last ? "Atlas on disk" : "This atlas"}
                    note={
                      last
                        ? `${deliveryName(last)} · ${revision(shown)}`
                        : revision(shown)
                    }
                    caption={
                      same
                        ? `Built from the older ${names}`
                        : `${revisionName(tilesetOf(content))} was built from the older ${names}`
                    }
                  >
                    <AtlasGrid
                      {...stage}
                      tileset={shown}
                      label={last ? "Atlas on disk" : "This atlas"}
                    />
                  </ComparedPicture>
                  <ComparedPicture
                    title={`${first.name} source now`}
                    note={`${first.was} · ${savedText(first.now)}`}
                    tone="info"
                    caption="Not in the atlas yet"
                  >
                    <SourcePicture
                      side={first.side}
                      size={shown.atlas.columns * shown.tileSize * stage.scale}
                      origin={origin}
                    />
                  </ComparedPicture>
                </div>
              ),
            },
          ]}
        />
      }
      evidence={
        <>
          <EvidenceTile title="Why you see this">
            <p>
              {joinLabels(newer.map((source) => source.name))} changed after
              this atlas was built. The atlas still has the older{" "}
              {one ? "picture" : "pictures"}.
            </p>
          </EvidenceTile>
          <EvidenceTile title="If you do nothing">
            <p>
              {last
                ? `Your game keeps the old ${names}. Nothing changes on its own.`
                : "Nothing is delivered. Your Godot project stays as it is."}
            </p>
          </EvidenceTile>
        </>
      }
      ledger={
        <DeliveryLedger
          title="What the change affects"
          description="Nothing written"
          count="1 atlas out of date"
          columns={["Item", "Built from", "Source now", "State"]}
          nameWidth={290}
          resultWidth={140}
          rows={[
            ...newer.map((source): LedgerRow => ({
              name: one ? `${name} atlas` : `${source.name} in ${name}`,
              cells: [
                `Older ${lower(source.name)} · ${source.was}`,
                `${source.name} · ${savedText(source.now)}`,
              ],
              kind: "old",
              label: "Out of date",
            })),
            ...files.map(([file, now]): LedgerRow => ({
              name: ledgerPath(file),
              cells: [now, "Not written"],
              ...leftAlone,
            })),
          ]}
        />
      }
      heading="Rebuild the atlas first"
      status={
        onDisk === undefined
          ? "Nothing was written"
          : `On disk: ${onDisk}${same ? ` · old ${names}` : ""}`
      }
      tone="warning"
      fix="Rebuild in Terrain"
      last={last}
    >
      <RailNote title="You start the rebuild">
        Build the atlas again in Terrain, look at the seams and approve it. Then
        deliver it here.
      </RailNote>
    </BlockedFrame>
  );
}

type Problems = readonly [GodotTilesetProblem, ...GodotTilesetProblem[]];

const placesIn = (
  problems: readonly GodotTilesetProblem[],
  kind: "empty" | "gone"
) =>
  problems.flatMap((problem) => (problem.kind === kind ? problem.places : []));

const shownPlaces = 4;
/** "2, 1 and 3, 1" would read as three numbers, so more than one place gets
 * brackets. */
function listPlaces(places: readonly GodotAtlasPlace[]) {
  const shown = places
    .slice(0, shownPlaces)
    .map((place) => `(${placeText(place)})`);
  const rest = places.length - shown.length;
  return joinLabels(rest === 0 ? shown : [...shown, `${rest} more`]);
}
const tilesAt = (places: readonly GodotAtlasPlace[]) =>
  places.length === 1
    ? `tile ${placeText(places[0])}`
    : `tiles ${listPlaces(places)}`;
const upperFirst = (text: string) => text.replace(/^t/u, "T");
const isAre = (places: readonly unknown[], word: string) =>
  `${places.length === 1 ? "is" : "are"} ${word}`;

/** One problem in the words of each place that names it. */
function tellProblem(
  problem: GodotTilesetProblem,
  { tileSize }: GodotTilesetContent,
  before: Delivery | undefined
) {
  if (problem.kind === "empty") {
    const { places } = problem;
    const one = places.length === 1;
    return {
      summary: `${count(places.length, "tile")} ${isAre(places, "missing")}`,
      wrong: `The new atlas has no picture at ${tilesAt(places)}.${before ? ` The TileSet still uses ${one ? "that place" : "those places"}.` : ""}`,
      risk: `Cells you ${before ? "painted" : "paint"} with ${one ? "this tile" : "these tiles"} could turn empty in Godot.`,
      fix: `Fill ${placesText(places)}`,
    };
  }
  const last = before ? deliveryName(before) : "The last delivery";
  if (problem.kind === "gone") {
    const { places } = problem;
    return {
      summary: `${count(places.length, "tile")} ${isAre(places, "gone")}`,
      wrong: `${last} had ${tilesAt(places)}. The new atlas doesn’t.`,
      risk: `Cells you painted with ${places.length === 1 ? "this tile" : "these tiles"} would turn empty in Godot.`,
      fix: `Bring back ${placesText(places)}`,
    };
  }
  const old = tileSizeText(problem.delivered);
  return {
    summary: "the tile size changed",
    wrong: `Tiles are ${tileSizeText(tileSize)} now. ${last} has tiles of ${old}.`,
    risk: "Maps you painted would no longer fit their grid.",
    fix: `Keep tiles of ${old}`,
  };
}

/** One thing we looked at before writing. */
const checkRow = (
  name: string,
  failed: boolean,
  cells: readonly [string, string]
): LedgerRow => ({
  name,
  cells,
  kind: failed ? "fail" : "pass",
  label: failed ? "Failed" : "OK",
});

/** This Revision could empty or change cells that are already painted. */
export function CannotDeliver({ problems }: { problems: Problems }) {
  const { view } = useDelivery();
  const revision = useRevisionLabel();
  const before = useLastDelivery();
  const { content, pictures } = view;
  const [picture] = pictures;
  const tileset = tilesetOf(content);
  const { rules, tiles, tileSize } = tileset;
  const was = before && tilesetOf(before.content);
  const told = problems.map((problem) => tellProblem(problem, tileset, before));
  const empty = placesIn(problems, "empty");
  const gone = placesIn(problems, "gone");
  const resized = problems.find((problem) => problem.kind === "tileSize");
  const emptyTiles = empty.map((at) => tileAt(tileset, at));
  const summary = told.map((each) => each.summary);
  const next = revisionName(tilesetOf(content));
  const where = rules.kind === "corners" ? "Terrain" : "Tilesets";
  const old = (text: (of: GodotTilesetContent) => string) =>
    was === undefined ? "Not delivered yet" : text(was);
  const checks = [
    checkRow("Every tile has a picture", empty.length > 0, [
      old((of) => `${of.tiles} of ${of.tiles}`),
      empty.length === 0
        ? `${tiles} of ${tiles}`
        : `${tiles - empty.length} of ${tiles} · ${placesText(empty)} ${isAre(empty, "empty")}`,
    ]),
    checkRow("Tiles are in the same places", gone.length > 0, [
      old((of) => count(of.tiles, "place")),
      gone.length === 0
        ? "No tile moved"
        : upperFirst(`${placesText(gone)} ${isAre(gone, "gone")}`),
    ]),
    checkRow("Tile size", resized !== undefined, [
      resized === undefined
        ? old((of) => tileSizeText(of.tileSize))
        : tileSizeText(resized.delivered),
      tileSizeText(tileSize),
    ]),
  ];
  const seen = [...empty, ...gone].at(0);
  const newAtlas = {
    title: "New atlas",
    note: `${revision(content)} · ${summary[0]}`,
    tone: "danger" as const,
    content: tileset,
    empty: emptyTiles,
    caption:
      empty.length === 0
        ? undefined
        : upperFirst(`${placesText(empty)} ${isAre(empty, "empty")}`),
  };
  return (
    <BlockedFrame
      title="Cannot deliver this atlas"
      summary={`${upperFirst(summary.join(" · "))} · nothing was written`}
      viewer={
        <TilesetViewer
          tileset={tileset}
          selected={
            seen === undefined ? undefined : tileAt(was ?? tileset, seen)
          }
          tabs={[
            before && was
              ? compareAtlases(
                  {
                    title: "On disk now",
                    note: `${deliveryName(before)} · ${revision(was)}`,
                    content: was,
                    caption:
                      gone.length > 0
                        ? undefined
                        : `All ${count(was.tiles, "tile")} are there`,
                  },
                  newAtlas
                )
              : atlasTab(
                  "Atlas",
                  `${picture.name} · ${pictureSize(tileset)}`,
                  content,
                  emptyTiles
                ),
            sampleTab(content, emptyTiles),
          ]}
        />
      }
      evidence={
        <>
          <EvidenceTile title="What is wrong">
            {told.map(({ wrong }) => (
              <p key={wrong}>{wrong}</p>
            ))}
          </EvidenceTile>
          <EvidenceTile title="Why we stopped">
            <p>
              {[...new Set(told.map(({ risk }) => risk))].join(" ")} So we
              checked first and wrote nothing.
            </p>
          </EvidenceTile>
        </>
      }
      ledger={
        <DeliveryLedger
          title="Checks before writing"
          description="Nothing was written"
          count={`${checks.filter(({ kind }) => kind === "fail").length} of ${checks.length} checks failed`}
          columns={["Check", "On disk now", "New atlas", "Result"]}
          nameWidth={290}
          resultWidth={140}
          rows={[
            ...checks.filter(({ kind }) => kind === "fail"),
            ...checks.filter(({ kind }) => kind !== "fail"),
            {
              name: ledgerPath(picture),
              cells: [
                before
                  ? `${deliveryName(before)} · ${revision(before.content)}`
                  : "Nothing",
                "Not written",
              ],
              ...leftAlone,
            },
            {
              name: "Cells you painted",
              cells: ["Not read", "Not read"],
              kind: "unseen",
              quiet: true,
            },
          ]}
        />
      }
      heading={`${next} needs a fix`}
      status={
        view.disk.kind === "delivered" && before
          ? `Unchanged · still ${deliveryName(before)} (${revisionName(tilesetOf(before.content))})`
          : "Nothing was written"
      }
      tone="success"
      fix={`Fix in ${where}`}
      last={before}
    >
      <RailNote
        tone="danger"
        title={told.length === 1 ? told[0].fix : `${told.length} things to fix`}
      >
        {`${told.length === 1 ? "" : `${told.map(({ fix }) => fix).join(". ")}. `}Fix it in ${where} and approve a new revision. Then deliver again.`}
      </RailNote>
    </BlockedFrame>
  );
}
