import { Button } from "@gameartcraft/ui/components/button";

import {
  CancelButton,
  checkedRow,
  editedWords,
  nextRow,
} from "./changed-files";
import { useDelivery } from "./delivery-env";
import { MeaningTile } from "./delivery-evidence";
import {
  DeliveryFrame,
  DeliveryHistory,
  FromFact,
  GodotOpenNote,
  PairWell,
  useRevisionLabel,
  useSceneRows,
} from "./delivery-frame";
import type { Delivery, Disk } from "./delivery-kind";
import {
  DeliveryLedger,
  EvidenceTile,
  PathWell,
  RailNote,
} from "./delivery-parts";
import {
  changedFiles,
  changeText,
  count,
  deliveryName,
  folderPath,
  ledgerPath,
  revisionName,
} from "./delivery-words";
import { useTileset } from "./tileset-env";
import { FirstTilesetEvidence, SampleMapTile } from "./tileset-evidence";
import { TilesetViewer } from "./tileset-viewer";
import {
  sampleTab,
  TilesetContentViewer,
  useCompareTab,
} from "./tileset-views";
import { addedTiles, casesText, tilesetOf } from "./tileset-words";

export function FirstTilesetDelivery() {
  const { view, name, deliver, kind } = useDelivery();
  const { place, view: tileset } = useTileset();
  const { content, pictures, resource, scenes } = view;
  const [picture] = pictures;
  const words = kind.words(content);
  const sceneRows = useSceneRows((names) => ["Not written", names]);
  return (
    <DeliveryFrame
      title="Deliver to Godot"
      summary="First delivery · atlas and TileSet · nothing written yet"
      viewer={<TilesetContentViewer content={content} />}
      evidence={<FirstTilesetEvidence content={content} />}
      ledger={
        <DeliveryLedger
          title="What this delivery writes"
          description="Nothing written yet"
          count="2 new files"
          columns={["File", "On disk now", "After this delivery", "Change"]}
          nameWidth={290}
          secondWidth={180}
          resultWidth={140}
          rows={[
            {
              name: ledgerPath(picture),
              cells: ["Nothing", words.picture(picture)],
              kind: "new",
            },
            {
              name: ledgerPath(resource),
              cells: ["Nothing", words.resourceNew],
              kind: "new",
            },
            ...(scenes.names.length === 0
              ? [
                  {
                    name: kind.scene,
                    cells: ["Not linked yet", "You link it in Godot"],
                    kind: "unseen",
                    quiet: true,
                  } as const,
                ]
              : sceneRows),
          ]}
        />
      }
      heading={`Deliver ${name}`}
      state={
        <>
          <PairWell status="Nothing with these names yet" tone="success" />
          <FromFact content={content} />
          {place.pixelArt && !tileset.target.nearestFilter && (
            <RailNote title="Keep the pixels sharp">
              Set the map’s Texture Filter to Nearest in Godot.
            </RailNote>
          )}
        </>
      }
      actions={
        <>
          <Button onClick={deliver}>Deliver 2 files</Button>
          <CancelButton />
        </>
      }
      note="Tile positions stay fixed after this delivery."
    />
  );
}

/** What a redelivery does to the TileSet, and to what painted cells use. */
function tileSetNote(
  { changes, added, extended }: Changes,
  resource: string
): { title: string; text: string } {
  const yours = extended ? " What you added to it in Godot stays." : "";
  if (added > 0) {
    return {
      title: `${count(added, "new tile")}, none moves`,
      text: `We add ${added === 1 ? "it" : "them"} to ${resource}. Cells you painted keep their tiles.${yours}`,
    };
  }
  if (changes.tileSet) {
    return {
      title: "Same tiles, new rules",
      text: `We write the rules in ${resource} again. No tile moves or disappears.${yours}`,
    };
  }
  return {
    title: changes.picture ? "Same TileSet, new pictures" : "Same TileSet",
    text: extended
      ? `We don’t write ${resource}, so what you added to it in Godot stays.`
      : "A tile that moved or disappeared would stop this delivery, because painted cells could change.",
  };
}

interface Changes {
  /** The files this delivery writes. */
  changes: { picture: boolean; tileSet: boolean };
  added: number;
  /** The user added something to the TileSet in Godot. */
  extended: boolean;
}

function redeliverySummary({ changes, added }: Changes, tiles: number) {
  if (added > 0) {
    return `${count(added, "new tile")}, none moves`;
  }
  if (changes.picture) {
    return changes.tileSet
      ? "New pictures and rules, same tile positions"
      : `New pictures, same ${count(tiles, "tile position")}`;
  }
  return changes.tileSet
    ? "New rules, same pictures"
    : "Both files are already right";
}

function redeliveryNames(files: readonly { name: string }[], name: string) {
  if (files.length === 0) {
    return { heading: `Redeliver ${name}?`, target: name };
  }
  return files.length === 1
    ? {
        heading: files[0].name.endsWith(".png")
          ? "Redeliver the atlas?"
          : "Redeliver the TileSet?",
        target: files[0].name,
      }
    : { heading: "Redeliver both files?", target: "2 files" };
}

export function TilesetRedelivery({ before }: { before: Delivery }) {
  const { view, name, deliver, nextFiles } = useDelivery();
  const { disk } = useTileset().view;
  const { content, pictures, resource, target } = view;
  const [picture] = pictures;
  const revision = useRevisionLabel();
  const compareTab = useCompareTab();
  const tileset = tilesetOf(content);
  const was = tilesetOf(before.content);
  const last = deliveryName(before);
  const next = revisionName(tilesetOf(content));
  const { tiles } = tileset;
  const added = addedTiles(was, tileset).length;
  const files = changedFiles(view);
  const state: Changes = {
    changes: {
      picture: files.includes(picture),
      tileSet: files.includes(resource),
    },
    added,
    extended: disk.kind === "delivered" && disk.extended,
  };
  const { heading, target: written } = redeliveryNames(files, name);
  const note = tileSetNote(state, resource.name);
  const sceneRows = useSceneRows((names) => [names, "Not written · same path"]);
  const rules = `${count(was.tiles, "tile")} · ${casesText(was)}`;
  const status = `last written here as ${last} (${revisionName(was)})`;
  const [only] = files;
  return (
    <DeliveryFrame
      title="Deliver to Godot"
      summary={`${redeliverySummary(state, tiles)} · nothing written yet`}
      viewer={
        <TilesetViewer
          tileset={tileset}
          tabs={[compareTab(before, content), sampleTab(content)]}
        />
      }
      evidence={
        <>
          <EvidenceTile title="Why the atlas changed">
            <p>
              You approved {next} after {last} was delivered.
              {state.changes.picture
                ? ` Its pictures replace the ones of ${revisionName(was)}.`
                : " It has the same pictures."}
            </p>
          </EvidenceTile>
          <SampleMapTile content={content} title={`Sample map with ${next}`} />
          <EvidenceTile title="We cannot see" note="open Godot to check">
            <p>
              Your painted maps. They use tile positions, and no position moves.
            </p>
          </EvidenceTile>
        </>
      }
      ledger={
        <DeliveryLedger
          title="What this delivery writes"
          description="Nothing written yet"
          count={changeText(view)}
          columns={["File", "On disk now", "After this delivery", "Change"]}
          nameWidth={290}
          resultWidth={140}
          rows={[
            nextRow(picture, [
              `${last} · ${revision(was)}`,
              `${revision(content)} · new pixels`,
            ]),
            state.changes.tileSet
              ? {
                  name: ledgerPath(resource),
                  cells: [
                    rules,
                    `${count(tiles, "tile")} · ${state.extended ? "yours stay" : casesText(tileset)}`,
                  ],
                  kind: "changes",
                }
              : {
                  name: ledgerPath(resource),
                  cells: [
                    rules,
                    state.extended
                      ? "Not written · yours stay"
                      : "Not written · same rules",
                  ],
                  kind: "same",
                  label: "Left alone",
                  quiet: true,
                },
            {
              name: "Tile positions",
              cells: [
                String(was.tiles),
                added === 0
                  ? `${tiles} · none moved or removed`
                  : `${tiles} · ${added} new, none moved`,
              ],
              kind: added === 0 ? "same" : "changes",
              label: added === 0 ? undefined : "Added",
              quiet: true,
            },
            ...sceneRows,
          ]}
        />
      }
      heading={heading}
      state={
        <>
          {files.length === 1 ? (
            <PathWell
              file={only.name}
              folder={folderPath(target.resFolder)}
              status={`File exists · ${status}`}
              tone="warning"
            />
          ) : (
            <PairWell status={`Both exist · ${status}`} tone="warning" />
          )}
          <RailNote title={note.title}>{note.text}</RailNote>
        </>
      }
      list={<DeliveryHistory next />}
      actions={
        <>
          <Button onClick={deliver}>Redeliver {written}</Button>
          <CancelButton />
        </>
      }
      note={
        files.length === 0
          ? "Writes no file. It is only kept as a new delivery."
          : `Writes ${nextFiles}. No other file is opened for writing.`
      }
    />
  );
}

export function TilesetEditedOutside({
  before,
  disk,
}: {
  before: Delivery;
  disk: Extract<Disk, { kind: "edited" }>;
}) {
  const { view, name, deliver, kind } = useDelivery();
  const { content, pictures, resource, target } = view;
  const [picture] = pictures;
  const compareTab = useCompareTab();
  const last = deliveryName(before);
  const words = kind.words(before.content);
  const { changed, missing, file, heading, summary, note } = editedWords(
    disk.files,
    view
  );
  const sceneRows = useSceneRows((names) => ["Never written by us", names]);
  const rows = [
    checkedRow(resource, disk.files, {
      last,
      wrote: `${last} · ${words.resource}`,
    }),
    checkedRow(picture, disk.files, {
      last,
      wrote: `${last} · ${words.picture(picture)}`,
    }),
  ];
  const files = changedFiles(view);
  const written = files.length === 1 ? files[0].name : "Both files";
  const losesAdditions = disk.files.get(resource.name) === "edited";
  return (
    <DeliveryFrame
      title="Deliver to Godot"
      summary={`${summary}${missing ? "" : ` as ${last}`} · nothing written yet`}
      viewer={
        <TilesetViewer
          tileset={tilesetOf(content)}
          tabs={[
            compareTab(before, content, { now: "As we wrote it" }),
            sampleTab(content),
          ]}
        />
      }
      evidence={
        <>
          <MeaningTile
            title="What this delivery writes"
            rows={[
              [
                `${written} from ${revisionName(tilesetOf(content))}`,
                missing
                  ? `${files.length === 1 ? "It comes" : "They come"} back under the same ${files.length === 1 ? "name" : "names"}.`
                  : "We keep a copy of an edited file in the GameArtCraft project first.",
              ],
            ]}
          />
          <EvidenceTile title="We cannot see" note="open Godot to check">
            <p>
              Your painted maps. They use tile positions, and ours stay where
              they were.
              {losesAdditions &&
                " Cells painted with tiles you added in Godot lose them."}
            </p>
          </EvidenceTile>
        </>
      }
      ledger={
        <DeliveryLedger
          title="Checked before writing"
          description="Nothing written yet"
          count={note}
          columns={["File", "We wrote", "On disk now", "State"]}
          nameWidth={290}
          resultWidth={140}
          rows={[
            ...rows.filter((row) => row.kind === "old"),
            ...rows.filter((row) => row.kind !== "old"),
            ...sceneRows,
          ]}
        />
      }
      heading={heading}
      state={
        <>
          <PathWell
            file={file}
            folder={folderPath(target.resFolder)}
            status={
              missing
                ? `Written as ${last} · not there any more`
                : `${changed === 2 ? "Differ" : "Differs"} from ${last} · edited outside this app`
            }
            tone="warning"
          />
          {losesAdditions && (
            <RailNote title="What you added in Godot goes" tone="warning">
              {`We replace all of ${resource.name}: your sources, layers, collisions and extra tiles go, and cells painted with them lose their tiles. A copy stays in the GameArtCraft project.`}
            </RailNote>
          )}
          {!missing && !losesAdditions && (
            <RailNote title="The edit is still there" tone="warning">
              We keep a copy of the edited file, then write ours.
            </RailNote>
          )}
          <GodotOpenNote tone="info" />
        </>
      }
      list={<DeliveryHistory next />}
      actions={
        <>
          <Button onClick={deliver}>Redeliver {name}</Button>
          <CancelButton />
        </>
      }
    />
  );
}
