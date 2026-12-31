import type { GodotUiKitPieceView } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { TabsContent } from "@gameartcraft/ui/components/tabs";
import { useCreateStore, useSelector } from "@tanstack/react-store";

import { joinLabels } from "../../../animations/store/join-labels";
import { CancelButton, nextRow } from "./changed-files";
import { useDelivery } from "./delivery-env";
import {
  DeliveryFrame,
  DeliveryHistory,
  GodotOpenNote,
  moreRows,
  PairWell,
} from "./delivery-frame";
import type { KitPicture } from "./delivery-kind";
import {
  DashedBox,
  DeliveryLedger,
  EvidenceTile,
  FileText,
  PathWell,
} from "./delivery-parts";
import type { LedgerRow } from "./delivery-parts";
import { ViewerTabs } from "./delivery-viewer";
import {
  changedFiles,
  changeText,
  count,
  deliveryName,
  fileNames,
  filePair,
  folderPath,
  isTheme,
  ledgerPath,
} from "./delivery-words";
import { useUiKit } from "./ui-kit-env";
import { MarginsTile, TogetherTile } from "./ui-kit-evidence";
import { EditedNote } from "./ui-kit-screens";
import {
  InYourSceneTile,
  mappingFit,
  marginFacts,
  SampleSizes,
  sizesFit,
  sizesTab,
  StateMapping,
  TwoSizesTile,
} from "./ui-kit-theme-views";
import { compareFit, ComparePair, usePictureZoom } from "./ui-kit-views";
import {
  heldText,
  inOrder,
  kitOf,
  pictureSource,
  pieceName,
  pieceNames,
  placeOf,
  themeText,
} from "./ui-kit-words";

const mappingTab = "State mapping";
const compareTab = "Compare";

/** A delivered picture that this delivery replaces. */
interface Renewal {
  view: GodotUiKitPieceView;
  old: KitPicture;
  now: KitPicture;
}

const nothingRenewed: readonly Renewal[] = [];

function renewals(
  pieces: readonly GodotUiKitPieceView[],
  pictures: readonly KitPicture[]
): Renewal[] {
  return pieces.flatMap((view) => {
    const { piece, delivered, before } = view;
    const now = pictures.find((picture) => picture.piece === piece);
    return delivered === null || before === "same" || now === undefined
      ? []
      : [{ view, old: delivered, now }];
  });
}

function oldPicture({ view: { onDisk }, old }: Renewal) {
  if (onDisk === "same") {
    return { label: "On disk now", text: heldText(old), picture: old };
  }
  return {
    label: "As delivered",
    text: `${heldText(old)}, then ${onDisk === "missing" ? "deleted" : "edited"}`,
    tone: "warning" as const,
    picture: old,
  };
}

/** The pictures as they will be, and what each one replaces. */
function PrepareViewer({ renewed }: { renewed: readonly Renewal[] }) {
  const { pictures } = kitOf(useDelivery().view.content);
  const sizes = sizesTab(pictures);
  const names = [
    ...(renewed.length === 0 ? [] : [compareTab]),
    mappingTab,
    ...(sizes === undefined ? [] : [sizes]),
  ];
  const picked = useCreateStore<string | null>(null);
  const chosen = useSelector(picked);
  const tab = chosen !== null && names.includes(chosen) ? chosen : names[0];
  let fit = sizesFit(pictures);
  if (tab === compareTab) {
    fit = compareFit(renewed);
  } else if (tab === mappingTab) {
    fit = mappingFit(pictures);
  }
  const { ref, controls, scale, ground, zoomed } = usePictureZoom(fit, true);
  return (
    <ViewerTabs
      {...{ ref, names, tab, controls }}
      label="UI kit"
      onTab={(name) => {
        picked.setState(() => name);
      }}
    >
      {renewed.length > 0 && (
        <TabsContent
          value={compareTab}
          className="godot-kit-view godot-kit-compare"
        >
          {renewed.map((renewal) => (
            <ComparePair
              key={renewal.view.piece}
              name={pieceName(renewal.view)}
              {...{ scale, ground }}
              pictures={[
                oldPicture(renewal),
                {
                  label: "After this delivery",
                  text: pictureSource(renewal.now),
                  tone: "info",
                  picture: renewal.now,
                },
              ]}
            />
          ))}
        </TabsContent>
      )}
      <TabsContent value={mappingTab} className="godot-kit-view">
        <StateMapping {...{ pictures, scale, zoomed, ground }} />
      </TabsContent>
      {sizes !== undefined && (
        <TabsContent value={sizes} className="godot-kit-view">
          <SampleSizes {...{ pictures, scale, ground }} />
        </TabsContent>
      )}
    </ViewerTabs>
  );
}

/** What a picture becomes in Godot. */
function becomes({ piece, margins }: KitPicture, hasTheme: boolean) {
  const place = placeOf(piece);
  if (place === undefined) {
    return `${hasTheme ? "Not in the Theme · used" : "Used"} by your game`;
  }
  if (margins === null) {
    return "No margins · not in the Theme";
  }
  return place === "panel" ? "Panel and PanelContainer" : place;
}

const firstRow = (
  file: Parameters<typeof ledgerPath>[0],
  after: string
): LedgerRow => ({
  name: ledgerPath(file),
  cells: ["Nothing", after],
  kind: "new",
});

export function FirstKitDelivery() {
  const { view, name, deliver, nextFiles, kind } = useDelivery();
  const { view: kit } = useUiKit();
  const { pictures: files, resource } = view;
  const { pictures } = kitOf(view.content);
  const theme = files.find(isTheme);
  const many = count(pictures.length, "picture");
  const names = [
    ...inOrder(pictures).map((picture) => pieceName(picture).toLowerCase()),
    "manifest",
  ];
  return (
    <DeliveryFrame
      title="Deliver to Godot"
      summary={`First delivery · ${theme ? `Theme and ${many}` : many} · nothing written yet`}
      viewer={<PrepareViewer renewed={nothingRenewed} />}
      evidence={
        <>
          <TwoSizesTile pictures={pictures} />
          <TogetherTile margins={marginFacts(pictures)} />
          <MarginsTile />
          <InYourSceneTile pictures={pictures} />
        </>
      }
      ledger={
        <DeliveryLedger
          title="What this delivery writes"
          description="Nothing written yet"
          count={changeText(view)}
          columns={["File", "On disk now", "After this delivery", "Change"]}
          nameWidth={290}
          secondWidth={150}
          resultWidth={140}
          more={(hidden) => ({
            name: `… ${joinLabels(names.slice(-hidden.length))}`,
            cells: ["Nothing", "scroll to see all"],
            kind: "new",
            label: `${hidden.length} new`,
          })}
          rows={[
            ...(theme ? [firstRow(theme, themeText(pictures))] : []),
            ...inOrder(pictures).map((picture) =>
              firstRow(picture, becomes(picture, theme !== undefined))
            ),
            firstRow(resource, kind.words(view.content).resourceNew),
          ]}
        />
      }
      heading={`Deliver ${name}`}
      state={
        <PairWell
          status={
            kit.folder.exists
              ? "Nothing with these names yet"
              : "Nothing here yet · folder will be made"
          }
          tone="success"
        />
      }
      list={view.deliveries.length > 0 ? <DeliveryHistory /> : undefined}
      actions={
        <>
          <Button onClick={deliver}>Deliver {nextFiles}</Button>
          <CancelButton />
        </>
      }
    />
  );
}

type Pieces = readonly GodotUiKitPieceView[];

const isAdded = ({ delivered }: GodotUiKitPieceView) => delivered === null;
const isWritten = ({ before }: GodotUiKitPieceView) => before !== "same";
const namesOf = (pieces: Pieces) =>
  pieces.length > 2 ? `${pieces.length} pictures` : pieceNames(pieces);

/** What changes, told once for the heading, the button and the summary. */
function pictureWords(pictures: Pieces, writesTheme: boolean) {
  const added = pictures.filter(isAdded);
  const renewed = pictures.filter((piece) => !isAdded(piece));
  const act = `${renewed.length === 0 ? "Deliver" : "Redeliver"} ${pictures.length === 1 ? pieceName(pictures[0]) : `${pictures.length} pictures`}`;
  if (renewed.length === 0) {
    const names = namesOf(added);
    return {
      act,
      changes: `Adds ${names}${writesTheme ? " and changes the Theme" : ""}`,
    };
  }
  const changing = joinLabels([
    namesOf(renewed),
    ...(writesTheme ? ["the Theme"] : []),
  ]);
  if (added.length > 0) {
    return { act, changes: `Changes ${changing}, adds ${namesOf(added)}` };
  }
  return {
    act,
    changes: `Only ${changing} ${writesTheme || renewed.length > 1 ? "change" : "changes"}`,
  };
}

/** The same, for a delivery that leaves every picture as it is. */
function repairWords(
  theme: { name: string; onDisk: string | null } | undefined,
  manifest: { name: string; onDisk: string | null }
) {
  const isDamaged = ({ onDisk }: typeof manifest) =>
    onDisk === "edited" || onDisk === "missing";
  if (theme && isDamaged(theme) && isDamaged(manifest)) {
    return { act: "Repair 2 files", changes: "No picture changes" };
  }
  const file = theme ?? manifest;
  let act = `Deliver ${file.name}`;
  if (file.onDisk === "edited") {
    act = `Replace edited ${file.name}`;
  } else if (file.onDisk === "same") {
    act = "Update the Theme";
  }
  return {
    act,
    changes: `Only ${theme ? "the Theme" : manifest.name} changes`,
  };
}

/** What is at the path of a delivered file now. */
const diskText = (onDisk: string | null, delivered: string) => {
  if (onDisk === "edited") {
    return "Edited outside this app";
  }
  return onDisk === "missing" || onDisk === null ? "Nothing" : delivered;
};

interface AskedPieces {
  /** The pieces the user asked for. */
  pieces: Pieces;
}

function useRedelivery(asked: Pieces) {
  const { view } = useDelivery();
  const { view: kit } = useUiKit();
  return {
    view,
    kit,
    pictures: kitOf(view.content).pictures,
    writesTheme: view.pictures.some(isTheme),
    /** Their pictures are written. */
    written: asked.filter(isWritten),
    /** Not only put back: another Revision than the last delivery had. */
    revised: asked.filter(
      ({ approved, delivered }) =>
        approved?.revision.revisionId !== delivered?.revision.revisionId
    ),
  };
}

const redeliveryRow = (
  file: Parameters<typeof nextRow>[0],
  cells: Parameters<typeof nextRow>[1]
): LedgerRow => ({
  ...nextRow(file, cells),
  ...(file.before === "nothing" && { kind: "new" }),
});

const leftAlone = (name: string, now: string): LedgerRow => ({
  name,
  cells: [now, "Not written"],
  kind: "same",
  label: "Left alone",
  quiet: true,
});

function RedeliveryLedger({ pieces: asked }: AskedPieces) {
  const { view, kit, pictures, writesTheme, revised, written } =
    useRedelivery(asked);
  const { theme, manifest } = kit;
  const pictureOf = (piece: GodotUiKitPieceView["piece"]) =>
    pictures.find((picture) => picture.piece === piece);
  const listed = kit.pieces.flatMap(({ delivered }) => delivered ?? []);
  const rest = kit.pieces.filter(
    (piece) => piece.delivered !== null && !asked.includes(piece)
  );
  const newMargins = () => {
    const changed = asked.flatMap(({ piece, margins, restyles }) => {
      const picture = pictureOf(piece);
      if (!restyles) {
        return [];
      }
      return margins === null || picture === undefined
        ? [`${pieceName({ piece })} taken out`]
        : [marginFacts([picture]).replace(/^Button/u, pieceName({ piece }))];
    });
    return theme.onDisk === "same" && changed.length <= 2
      ? changed.join(" · ")
      : themeText(pictures);
  };
  const rows = [
    ...asked.flatMap((piece) => {
      const now = pictureOf(piece.piece);
      return now === undefined
        ? []
        : [
            redeliveryRow(piece, [
              diskText(
                piece.onDisk,
                piece.delivered ? heldText(piece.delivered) : ""
              ),
              pictureSource(now),
            ]),
          ];
    }),
    ...(writesTheme
      ? [
          redeliveryRow(theme, [
            diskText(theme.onDisk, themeText(listed)),
            newMargins(),
          ]),
        ]
      : []),
    {
      ...redeliveryRow(manifest, [
        diskText(manifest.onDisk, count(listed.length, "picture")),
        revised.length === 0
          ? `The same ${count(pictures.length, "picture")}`
          : `${count(pictures.length, "picture")} · ${revised.length === 1 ? `${pieceName(revised[0])} is` : `${revised.length} are`} new`,
      ]),
      ...(written.length === 0 &&
        manifest.before === "delivered" && { label: "Written again" }),
    },
  ];
  return (
    <DeliveryLedger
      title="What this delivery writes"
      description="Nothing written yet"
      count={changeText(view)}
      columns={["File", "On disk now", "After this delivery", "Change"]}
      nameWidth={276}
      resultWidth={140}
      more={moreRows}
      rows={[
        ...rows.filter(({ kind }) => kind !== "same"),
        ...rows.filter(({ kind }) => kind === "same"),
        ...(writesTheme || theme.onDisk === null
          ? []
          : [
              leftAlone(
                ledgerPath(theme),
                diskText(theme.onDisk, themeText(listed))
              ),
            ]),
        ...(rest.length === 0
          ? []
          : [
              leftAlone(
                count(rest.length, "other picture"),
                rest.every(({ onDisk }) => onDisk === "same")
                  ? "As we delivered them"
                  : "Changed outside this app"
              ),
            ]),
        {
          name: "Your game",
          cells: ["Not read", "Not read"],
          kind: "unseen",
          quiet: true,
        },
      ]}
    />
  );
}

/** What only Godot can tell after this delivery. */
function UnseenTile({ pieces }: AskedPieces) {
  const { kit, writesTheme, written, revised } = useRedelivery(pieces);
  const told = [
    ...(written.length === 0
      ? []
      : [
          `Whether your game shows ${revised.length === 0 ? "" : "the new "}${pieceNames(written)}. ${fileNames(written)} ${written.length === 1 ? "keeps its path" : "keep their paths"}.`,
        ]),
    ...(writesTheme
      ? [
          `Scenes that use ${kit.theme.name}. Its path and its ID in Godot stay the same.`,
        ]
      : []),
  ];
  return (
    <EvidenceTile title="We cannot see" note="open Godot to check">
      <DashedBox>
        <p>
          <FileText
            text={
              told.length === 0
                ? `Whether your game reads ${kit.manifest.name}. Its path stays the same.`
                : told.join(" ")
            }
          />
        </p>
      </DashedBox>
    </EvidenceTile>
  );
}

/** What is at the paths that this delivery writes. */
function ChangedPaths({ last }: { last: string }) {
  const { view } = useDelivery();
  const changing = changedFiles(view);
  const edited = changing.filter(({ before }) => before === "edited");
  const gone = changing.filter(({ before }) => before === "nothing").length;
  let status = "File exists";
  if (changing.length > 1) {
    status = `${changing.length === 2 ? "Both" : `All ${changing.length}`} exist`;
  }
  status += ` · last written here as ${last}`;
  if (edited.length > 0) {
    status = `${edited.length === 1 ? edited[0].name : `${edited.length} files`} edited outside this app`;
  } else if (gone > 0) {
    status = `${count(gone, "file")} not there yet`;
  }
  return (
    <PathWell
      file={filePair({
        pictures: view.pictures.filter((file) => changing.includes(file)),
        resource: view.resource,
      })}
      folder={folderPath(view.target.resFolder)}
      status={status}
      tone="warning"
    />
  );
}

/** What a delivery of the pieces that the user asked for changes. */
export function KitRedelivery({ pieces }: AskedPieces) {
  const { deliver, nextFiles } = useDelivery();
  const { show } = useUiKit();
  const asked = inOrder(pieces);
  const { view, kit, pictures, writesTheme, written } = useRedelivery(asked);
  const kept =
    kit.pieces.filter(({ delivered }) => delivered !== null).length +
    (kit.theme.onDisk === null ? 0 : 1) +
    (kit.manifest.onDisk === null ? 0 : 1) -
    changedFiles(view).filter(({ before }) => before !== "nothing").length;
  const { act, changes } =
    written.length > 0
      ? pictureWords(written, writesTheme)
      : repairWords(writesTheme ? kit.theme : undefined, kit.manifest);
  const renewed = renewals(asked, pictures);
  const last = view.disk.kind === "new" ? "" : deliveryName(view.disk);
  const stay =
    kit.pieces.filter((piece) => !isAdded(piece)).length - renewed.length;
  return (
    <DeliveryFrame
      title="Deliver to Godot"
      summary={[
        changes,
        ...(stay === 0
          ? []
          : [
              `${count(stay, renewed.length === 0 ? "picture" : "other picture")} ${stay === 1 ? "stays as it is" : "stay as they are"}`,
            ]),
        "nothing written yet",
      ].join(" · ")}
      viewer={<PrepareViewer renewed={renewed} />}
      evidence={
        <>
          <MarginsTile />
          <EvidenceTile title="If it stops halfway">
            <p>
              We show which file is still old. You can finish, or go back to{" "}
              {last}. The old files are kept until the end.
            </p>
          </EvidenceTile>
          <UnseenTile pieces={asked} />
        </>
      }
      ledger={<RedeliveryLedger pieces={asked} />}
      heading={`${act}?`}
      state={
        <>
          <ChangedPaths last={last} />
          <EditedNote pieces={asked} />
          <GodotOpenNote tone="warning" />
        </>
      }
      list={<DeliveryHistory next />}
      actions={
        <>
          <Button onClick={deliver}>
            <span>
              <FileText text={act} />
            </span>
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              show(null);
            }}
          >
            Cancel
          </Button>
        </>
      }
      note={`Writes ${nextFiles}. ${kept === 0 ? "No other file is" : `The other ${kept === 1 ? "file is" : `${kept} are`} not`} opened for writing.`}
    />
  );
}
