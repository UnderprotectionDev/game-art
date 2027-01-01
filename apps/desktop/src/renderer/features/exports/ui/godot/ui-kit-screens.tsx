import type {
  GodotUiKitPieceView,
  GodotUiKitView,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";

import { joinLabels } from "../../../animations/store/join-labels";
import { replacedBy, useDelivery } from "./delivery-env";
import { CopyButton } from "./delivery-evidence";
import {
  DeliveryFrame,
  DeliveryHistory,
  ShowFilesButton,
} from "./delivery-frame";
import type { Delivery } from "./delivery-kind";
import {
  DeliveryLedger,
  EvidenceTile,
  FileText,
  PathWell,
  RailNote,
  ResultBadge,
} from "./delivery-parts";
import type { LedgerRow, RailTone } from "./delivery-parts";
import {
  atText,
  count,
  deliveryName,
  fileNames,
  folderPath,
  isTheme,
  stampText,
} from "./delivery-words";
import { useUiKit } from "./ui-kit-env";
import { CheckKitTile, ManifestTile, MarginsTile } from "./ui-kit-evidence";
import { InYourSceneTile } from "./ui-kit-theme-views";
import { KitReceiptViewer, StatesViewer } from "./ui-kit-views";
import {
  damagedFiles,
  heldText,
  inOrder,
  kitOf,
  manifestHeading,
  manifestSummary,
  missingText,
  pieceName,
  pieceState,
  sortPieces,
  updatesOf,
  usedBy,
} from "./ui-kit-words";
import type { PieceState, SortedPieces } from "./ui-kit-words";

/** Redeliveries can be looked at again. */
function KitHistory({ shown }: { shown?: string }) {
  const { view } = useDelivery();
  const { show } = useUiKit();
  return (
    <DeliveryHistory
      shown={shown}
      open={(delivery) =>
        updatesOf(delivery, replacedBy(view, delivery)).length === 0
          ? undefined
          : () => {
              show(delivery.deliveryId);
            }
      }
    />
  );
}

const badges = {
  unapproved: { kind: "pending", label: "Not approved" },
  undelivered: { kind: "pending", label: "Not delivered" },
  missing: { kind: "old", label: "Missing" },
  edited: { kind: "old", label: "Edited" },
  changed: { kind: "changes", label: "Changed" },
  resliced: { kind: "changes", label: "New margins" },
  found: { kind: "pass", label: "Found" },
} as const satisfies Record<PieceState, Pick<LedgerRow, "kind" | "label">>;

const stateRow = (
  piece: GodotUiKitPieceView,
  shown: (path: string) => string,
  theme: GodotUiKitView["theme"]
): LedgerRow => ({
  name: pieceName(piece),
  cells: [
    piece.delivered ? shown(piece.delivered.resPath) : "No file yet",
    usedBy(piece, theme),
  ],
  ...badges[pieceState(piece)],
});

/** What the file column has room for. */
const roomForFile = 47;

/** The paths as the ledger names them. When one doesn't fit, all of them leave
 * out what is before the kit's folder; the rail names that folder in full. */
function shownPaths(paths: readonly string[]) {
  const fits = paths.every((path) => path.length <= roomForFile);
  return (path: string) =>
    fits ? path : `res://…/${path.split("/").slice(-2).join("/")}`;
}

const columnsWidths = {
  nameWidth: 180,
  thirdWidth: 250,
  resultWidth: 140,
} as const;

/** What a delivery of these pieces does to files that someone else changed. */
export function EditedNote({
  pieces,
}: {
  pieces: readonly GodotUiKitPieceView[];
}) {
  const { manifest, theme } = useUiKit().view;
  const files = [
    ...pieces,
    ...(pieces.some(({ restyles }) => restyles) ? [theme] : []),
    ...(pieces.length === 0 ? [] : [manifest]),
  ].filter(({ before }) => before === "edited");
  if (files.length === 0) {
    return null;
  }
  const one = files.length === 1;
  return (
    <RailNote
      tone="warning"
      title={`A delivery replaces ${one ? files[0].name : `${files.length} edited files`}`}
    >
      {`${fileNames(files)} ${one ? "was" : "were"} edited outside this app. We keep a copy of ${one ? "the edited file" : "the edited files"} in the GameArtCraft project, then write ours.${files.includes(theme) ? ` A style that this replaces in ${theme.name} is then only in that copy.` : ""}`}
    </RailNote>
  );
}

function deliverLabel({ due, resliced }: SortedPieces) {
  const [first] = due;
  if (resliced.length === due.length) {
    return "Deliver new margins";
  }
  if (due.length > 1) {
    return `Deliver ${due.length} pictures`;
  }
  return first.before === "edited"
    ? `Replace edited ${pieceName(first)}`
    : `Deliver ${pieceName(first)}`;
}

function repairLabel([file, ...more]: SortedPieces["broken"]) {
  return more.length > 0
    ? `Repair ${more.length + 1} files`
    : `${file.onDisk === "edited" ? "Replace edited" : "Deliver"} ${file.name}`;
}

function ManifestActions({ sorted }: { sorted: SortedPieces }) {
  const { view: kit, place, ask } = useUiKit();
  const { manifest, disk } = kit;
  const { onBack } = place;
  const { due, unapproved, complete, broken, repairs } = sorted;
  if (complete && disk.kind !== "new") {
    return (
      <>
        <Button onClick={onBack}>
          <span className="truncate">Back to {place.name}</span>
        </Button>
        <ShowFilesButton deliveryId={disk.deliveryId} />
        <CopyButton text={manifest.resPath} label="Copy manifest path" />
      </>
    );
  }
  const asked = due.length > 0 ? due : repairs;
  const main =
    asked.length > 0 ? (
      <Button
        onClick={() => {
          ask(asked.map(({ piece }) => piece));
        }}
      >
        <span>
          <FileText
            text={due.length > 0 ? deliverLabel(sorted) : repairLabel(broken)}
          />
        </span>
      </Button>
    ) : undefined;
  const [step] = unapproved.flatMap(({ piece }) => place.missing(piece) ?? []);
  const next = step ?? {
    label: `Back to ${place.name}`,
    handleOpen: place.onBack,
  };
  return (
    <>
      {main}
      <Button
        variant={main === undefined ? "default" : "secondary"}
        onClick={next.handleOpen}
      >
        <span className="truncate">{next.label}</span>
      </Button>
    </>
  );
}

/** Which approved picture is in which file, and what is still missing. */
export function AssetManifest() {
  const { godot, view: delivery } = useDelivery();
  const { view } = useUiKit();
  const { manifest, folder, disk } = view;
  const sorted = sortPieces(view);
  const { all, listed, found, noun, complete, broken, due } = sorted;
  const shownPath = shownPaths(
    listed.flatMap(({ delivered }) => delivered?.resPath ?? [])
  );
  const heading =
    complete && disk.kind !== "new"
      ? `${deliveryName(disk)} delivered`
      : manifestHeading(sorted);
  const listedText = `${listed.length} of ${count(all.length, noun)} listed`;
  const holes = listed.length < all.length || sorted.missing.length > 0;
  let status: { status: string; tone: RailTone } | undefined;
  const file = broken.at(-1) ?? manifest;
  if (manifest.onDisk === null) {
    status = { status: "Not written yet", tone: "neutral" };
  } else if (file.onDisk !== "same") {
    status = {
      status:
        file.onDisk === "edited"
          ? "Edited outside this app"
          : "Not there any more",
      tone: "warning",
    };
  }
  return (
    <DeliveryFrame
      title="Asset manifest"
      summary={manifestSummary(sorted)}
      last="Asset manifest"
      viewer={<StatesViewer />}
      evidence={
        <>
          {complete && (
            <InYourSceneTile pictures={kitOf(delivery.content).pictures} />
          )}
          <ManifestTile />
          {complete ? (
            <EvidenceTile title="We cannot see">
              <p>
                Whether your game reads the manifest, or which picture it shows.
              </p>
            </EvidenceTile>
          ) : (
            <EvidenceTile title={holes ? "What is missing" : "What changed"}>
              <p>
                <FileText text={missingText(sorted)} />
              </p>
            </EvidenceTile>
          )}
          <MarginsTile />
        </>
      }
      ledger={
        <DeliveryLedger
          title="What the manifest lists"
          description={
            listed.length === 0
              ? "Nothing written yet"
              : `Read back from disk ${atText(new Date(godot.look.dataUpdatedAt).toISOString())}`
          }
          count={
            complete
              ? `${count(all.length, "picture")} · ${count(found.length, "file")} found`
              : listedText
          }
          columns={[
            complete || noun === "picture" ? "Picture" : "State",
            "File",
            "Used by",
            "On disk",
          ]}
          {...columnsWidths}
          rows={all.map((piece) => stateRow(piece, shownPath, view.theme))}
        />
      }
      heading={heading}
      state={
        <>
          {complete ? (
            <ResultBadge kind="pass" label="Written and verified on disk" />
          ) : (
            <ResultBadge
              kind="old"
              label={
                listed.length < all.length
                  ? listedText
                  : `${found.length} of ${all.length} up to date`
              }
            />
          )}
          <PathWell
            file={file.name}
            folder={folderPath(folder.resPath)}
            {...status}
          />
          <EditedNote pieces={due.length > 0 ? due : sorted.repairs} />
        </>
      }
      list={<KitHistory />}
      actions={<ManifestActions sorted={sorted} />}
    />
  );
}

/** One redelivery: what it replaced, and everything it left alone. */
export function UpdatedReceipt({ delivery }: { delivery: Delivery }) {
  const { view } = useDelivery();
  const { view: kit, show } = useUiKit();
  const before = replacedBy(view, delivery);
  const updates = updatesOf(delivery, before);
  const { deliveryId, updatedAt, resFolder, resource } = delivery;
  const { pictures, renews } = kitOf(delivery.content);
  const newest = kit.disk.kind !== "new" && kit.disk.deliveryId === deliveryId;
  const written = new Set(
    delivery.pictures.flatMap(({ piece, before: was }) =>
      piece && was !== "same" ? [piece] : []
    )
  );
  const shownPath = shownPaths(pictures.map(({ resPath }) => resPath));
  const rows = inOrder(pictures).map((picture) => {
    const { piece } = picture;
    const updated = updates.some((update) => update.piece === piece);
    const wrote = renews.includes(piece) && written.has(piece);
    const onDisk = kit.pieces.find((each) => each.piece === piece)?.onDisk;
    const row = (
      kind: LedgerRow["kind"],
      label: string,
      quiet = false
    ): LedgerRow => ({
      name: pieceName(picture),
      cells: [shownPath(picture.resPath), heldText(picture)],
      kind,
      label,
      quiet,
    });
    // Only the last delivery says what is on the disk now.
    if (newest && (onDisk === "edited" || onDisk === "missing")) {
      return { wrote, row: row("old", badges[onDisk].label) };
    }
    if (!wrote) {
      return { wrote, row: row("same", "Same", true) };
    }
    return {
      wrote,
      row: updated ? row("pass", "Updated") : row("new", "Added"),
    };
  });
  /** Files that someone changed after this delivery, while it is the last. */
  const strange = newest ? damagedFiles(kit) : [];
  const [first] = updates;
  const one = updates.length === 1;
  const added = written.size - updates.length;
  const same = pictures.length - written.size;
  const later = updates.some(({ piece }) => {
    const now = kit.pieces.find((each) => each.piece === piece);
    return now?.delivered?.deliveryId !== deliveryId;
  });
  const wrote = [
    count(updates.length, "picture"),
    ...(delivery.pictures.some(isTheme) ? ["the Theme"] : []),
    ...(resource.before === "same"
      ? []
      : [one ? "its manifest line" : "their manifest lines"]),
  ];
  return (
    <DeliveryFrame
      of={delivery}
      title={
        one
          ? `${pieceName(first)} updated`
          : `${updates.length} pictures updated`
      }
      summary={`${joinLabels(wrote)} · ${stampText(updatedAt)}`}
      last={`Delivery ${deliveryName(delivery)}`}
      onBack={() => {
        show(null);
      }}
      viewer={<KitReceiptViewer {...{ delivery, before }} />}
      evidence={<CheckKitTile delivery={delivery} />}
      ledger={
        <DeliveryLedger
          title={
            newest ? "What the manifest lists" : "What the manifest listed then"
          }
          description={`Read back from disk ${atText(updatedAt)}`}
          count={[
            `${updates.length} updated`,
            ...(added === 0 ? [] : [`${added} added`]),
            `${same} same`,
          ].join(" · ")}
          columns={[
            "Picture",
            "File",
            newest ? "Now holds" : "Held then",
            newest ? "On disk" : "Result",
          ]}
          {...columnsWidths}
          rows={[
            ...rows.filter((each) => each.wrote),
            ...rows.filter((each) => !each.wrote),
          ].map(({ row }) => row)}
        />
      }
      heading={`${deliveryName(delivery)} delivered`}
      state={
        <>
          {strange.length === 0 ? (
            <ResultBadge kind="pass" label="Written and verified on disk" />
          ) : (
            <ResultBadge
              kind="old"
              label={
                strange.length === 1
                  ? `${strange[0].name} ${strange[0].onDisk === "edited" ? "was edited" : "is missing"}`
                  : `${strange.length} files changed since`
              }
            />
          )}
          <PathWell
            file={one ? first.file.name : `${updates.length} PNGs`}
            folder={folderPath(resFolder)}
            status={later ? "A later delivery replaced this" : undefined}
          />
        </>
      }
      list={<KitHistory shown={deliveryId} />}
      actions={
        <>
          <ShowFilesButton main deliveryId={deliveryId} />
          <CopyButton
            text={one ? first.file.resPath : resource.resPath}
            label={one ? "Copy res:// path" : "Copy manifest path"}
          />
        </>
      }
    />
  );
}
