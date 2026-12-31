import { Button } from "@gameartcraft/ui/components/button";
import type { ReactNode } from "react";

import { fileManager } from "../../../../file-manager";
import { clipSetName, clipSetSource, clipSource } from "./clip-set-words";
import { deliveryOf, useDelivery } from "./delivery-env";
import type {
  Content,
  Delivery,
  DeliveryKind,
  DeliveryView,
  Disk,
  OtherPictures,
} from "./delivery-kind";
import {
  DeliveryScreen,
  FactRows,
  PathWell,
  RailActions,
  RailNote,
  RailSection,
} from "./delivery-parts";
import type { LedgerRow, RailTone } from "./delivery-parts";
import {
  changedFiles,
  count,
  deliveryName,
  filePair,
  filesOf,
  folderPath,
  revisionName,
  whenText,
} from "./delivery-words";
import { kitName, kitSource } from "./ui-kit-words";
import { godotErrorMessage, isTargetError } from "./use-godot-delivery";

/** "A-08/R2", or "8 approved clips" */
export function useRevisionLabel() {
  const { asset } = useDelivery();
  return (content: Content) => {
    if ("renews" in content) {
      return kitSource(content);
    }
    if (!("revision" in content)) {
      return clipSetSource(content);
    }
    return "assetId" in content && content.assetId !== undefined
      ? clipSource({ ...content, assetId: content.assetId })
      : `${asset}/${revisionName(content)}`;
  };
}

/** "Warden Walk", "Warden Walks" for several directions, or one picture of a
 * UI kit */
export function useContentName() {
  const { name } = useDelivery();
  return (content: Content) => {
    if ("renews" in content) {
      return kitName(content);
    }
    return "facings" in content ? clipSetName(content) : name;
  };
}

/** What a delivery left alone besides the files it writes. */
export const otherRows = (
  others: OtherPictures | undefined,
  cells: readonly [string, string]
): LedgerRow[] =>
  others === undefined
    ? []
    : [
        {
          name: others.name,
          cells,
          kind: "same",
          label: "Left alone",
          quiet: true,
        },
      ];

/** A list of many files starts with the resource when it is new. */
export const fileRows = (
  { pictures, resource }: Pick<DeliveryView, "pictures" | "resource">,
  pictureRows: readonly LedgerRow[],
  resourceRow: LedgerRow
) =>
  resource.before === "nothing" && pictures.length > 1
    ? [resourceRow, ...pictureRows]
    : [...pictureRows, resourceRow];

/** The files that don't fit, by their state when they share it. */
export function moreRows(hidden: readonly LedgerRow[]): LedgerRow {
  const [{ kind, label }] = hidden;
  const alike = hidden.every((row) => row.kind === kind && row.label === label);
  return {
    name: `… ${count(hidden.length, hidden.every(({ name }) => name.includes("/")) ? "more file" : "more row")}`,
    cells: ["", "scroll to see all"],
    kind: alike ? kind : "pending",
    label: `${hidden.length} ${alike && label !== undefined ? label.toLowerCase() : "more"}`,
    quiet: true,
  };
}

/** "Same as E-12", as long as nobody changed them. */
export const otherState = (
  others: OtherPictures | undefined,
  last: string | undefined
) => {
  if (others?.unchanged === undefined || last === undefined) {
    return "Not read";
  }
  return others.unchanged ? `Same as ${last}` : "Changed outside this app";
};

/** What went wrong with the last thing the user asked for. */
function ProblemNote() {
  const { godot, checkTarget, kind } = useDelivery();
  const { deliver, call, check, show, look } = godot;
  const titles = {
    start: "The delivery didn’t start",
    advance: "The delivery couldn’t go on",
    return: "The files weren’t put back",
  } as const;
  let problem: { title: string; error: unknown } | undefined;
  if (deliver.isError) {
    problem = {
      title: titles[call],
      error: deliver.error,
    };
  } else if (check.isError) {
    problem = { title: "Your check wasn’t saved", error: check.error };
  } else if (look.isError) {
    problem = { title: "The files can’t be checked now", error: look.error };
  } else if (show.isError) {
    return (
      <RailNote tone="danger" title={`${fileManager} didn’t open`}>
        The files are still in the Godot project.
      </RailNote>
    );
  }
  if (problem === undefined) {
    return null;
  }
  return (
    <>
      <RailNote tone="danger" title={problem.title}>
        {godotErrorMessage(kind.errors, problem.error)}
      </RailNote>
      {isTargetError(problem.error) && (
        <Button variant="secondary" size="compact" onClick={checkTarget}>
          Check the Godot project
        </Button>
      )}
    </>
  );
}

/** Names what the screen is about, from its owner down. */
function useTrail(of: Delivery | undefined): readonly string[] {
  const { view, name, asset } = useDelivery();
  const label = useRevisionLabel();
  const nameOf = useContentName();
  if ("renews" in view.content) {
    // One picture is a part of its kit.
    return of !== undefined &&
      "renews" in of.content &&
      of.content.renews.length === 1
      ? [name, nameOf(of.content), label(of.content)]
      : [name, asset];
  }
  // The trail of one clip starts at the Revision the user came with.
  const content =
    of !== undefined && "facings" in of.content ? of.content : view.content;
  return [nameOf(content), label(content)];
}

/** The screen's frame: trail, bench and rail, as every state has them. */
export function DeliveryFrame({
  title,
  summary,
  last = "Deliver to Godot",
  viewer,
  evidence,
  ledger,
  heading,
  state,
  list,
  actions,
  note,
  of,
  onBack,
}: {
  /** What the screen is about, unless that is the next delivery. */
  of?: Delivery;
  title: string;
  summary: string;
  /** The end of the trail. */
  last?: string;
  viewer: ReactNode;
  evidence: ReactNode;
  ledger: ReactNode;
  /** Names the state in the rail, over `state`. */
  heading: string;
  state: ReactNode;
  list?: ReactNode;
  actions: ReactNode;
  note?: string;
  /** Where the second part of the trail leads, unless that is the place the
   * user came from. */
  onBack?: () => void;
}) {
  const { from, onLeave, ...place } = useDelivery().place;
  const trail = useTrail(of);
  return (
    <DeliveryScreen
      label="Godot delivery"
      trail={[from, ...trail, last]}
      onLeave={onLeave}
      onBack={onBack ?? place.onBack}
      {...{ title, summary, viewer, evidence, ledger }}
      rail={
        <>
          <RailSection heading={heading}>
            {state}
            <ProblemNote />
          </RailSection>
          {list ?? <div className="godot-rail-section" data-grow />}
          <RailActions note={note}>{actions}</RailActions>
        </>
      }
    />
  );
}

/** Both files in one well, with what is known about them. A `delivery` can
 * have other names than the next one gets. */
export function PairWell({
  status,
  tone,
  delivery,
}: {
  status: string;
  tone: RailTone;
  delivery?: Delivery;
}) {
  const { view } = useDelivery();
  return (
    <PathWell
      file={filePair(delivery ?? view)}
      folder={folderPath(delivery?.resFolder ?? view.target.resFolder)}
      {...{ status, tone }}
    />
  );
}

export function FromFact({ content }: { content: Content }) {
  const source = useRevisionLabel()(content);
  return (
    <FactRows
      rows={[
        {
          label: "From",
          value: source.includes("approved") ? source : `${source} · approved`,
        },
      ]}
    />
  );
}

export function GodotOpenNote({ tone }: { tone: "info" | "warning" }) {
  return (
    <RailNote title="Is Godot open?" tone={tone}>
      It reads these files when you switch back to its window. Save there first.
    </RailNote>
  );
}

function historyText(
  delivery: Delivery,
  disk: Disk,
  /** What it delivered, given how many files. */
  what: (files: string) => string,
  since?: string
): readonly [kind: string, what: string] {
  const files = changedFiles(delivery).length;
  if (delivery.status === "open") {
    const done =
      disk.kind === "open"
        ? changedFiles(delivery).filter(
            ({ name }) => disk.files.get(name) === "after"
          ).length
        : 0;
    return ["failed", `stopped · ${done} of ${files}`];
  }
  if (delivery.status === "returned") {
    return ["past", "stopped by you"];
  }
  return ["past", since ?? what(count(files, "file"))];
}

/** Every delivery to this path. `next` adds the one that would follow. */
export function DeliveryHistory({
  next = false,
  open,
  shown,
  children,
}: {
  next?: boolean;
  /** Shows a delivery again, when there is something to see. */
  open?: (delivery: Delivery) => (() => void) | undefined;
  /** The delivery on screen. */
  shown?: string;
  children?: ReactNode;
}) {
  const { view, kind, nextFiles } = useDelivery();
  const { disk, deliveries, content } = view;
  const revision = useRevisionLabel();
  const named = (of: Content) => kind.words(of).history ?? revision(of);
  let current: string | null = null;
  if (disk.kind === "open") {
    const unfinished = deliveryOf(view, disk.deliveryId);
    const stays = filesOf(unfinished).some(
      ({ name, before }) =>
        disk.files.get(name) === "before" && before === "delivered"
    );
    current = stays ? unfinished.replaces : null;
  } else if (disk.kind !== "new") {
    current = disk.deliveryId;
  }
  let since: string | undefined;
  if (disk.kind === "edited") {
    since = [...disk.files.values()].includes("edited")
      ? "edited since"
      : "missing since";
  }
  return (
    <RailSection overline="Deliveries to this path" grow>
      <ol className="godot-history">
        {next && (
          <li data-kind="draft">
            <i aria-hidden="true" />
            <b>New</b>
            <span>
              {kind.words(content).history === undefined
                ? revision(content)
                : `${named(content)} · ${nextFiles}`}
            </span>
            <span>on deliver</span>
          </li>
        )}
        {deliveries.map((delivery) => {
          const { deliveryId, updatedAt } = delivery;
          const onDisk = deliveryId === current;
          const [state, what] = historyText(
            delivery,
            disk,
            (files) =>
              kind.words(delivery.content).past?.(files) ??
              `${named(delivery.content)} · ${files}`,
            onDisk ? since : undefined
          );
          const handleOpen = open?.(delivery);
          return (
            <li
              key={deliveryId}
              data-kind={onDisk ? "current" : state}
              aria-current={onDisk || undefined}
            >
              <i aria-hidden="true" />
              <b>{deliveryName(delivery)}</b>
              <span title={what}>{what}</span>
              <time dateTime={updatedAt}>{whenText(updatedAt)}</time>
              {handleOpen && (
                <Button
                  variant="ghost"
                  size={null}
                  aria-label={`Show ${deliveryName(delivery)}, ${what}`}
                  aria-pressed={deliveryId === shown}
                  onClick={handleOpen}
                />
              )}
            </li>
          );
        })}
      </ol>
      {children}
    </RailSection>
  );
}

/** Scenes that name the resource, and what we can't read. */
export function useSceneRows(
  cells: (scenes: string) => readonly [string, string]
): LedgerRow[] {
  const { view, kind } = useDelivery();
  const { scenes } = view;
  const { complete } = scenes;
  const many = scenes.names.length;
  const names = scenes.names.join(", ");
  return [
    ...(many === 0
      ? []
      : [
          {
            name: `${complete ? "" : "At least "}${kind.sceneName(many)}`,
            cells: cells(names),
            kind: "same",
            label: "Left alone",
            quiet: true,
          } as const,
        ]),
    kind.unseen(complete),
  ];
}

export function ShowFilesButton({
  deliveryId,
  main = false,
}: {
  deliveryId: string;
  main?: boolean;
}) {
  const { show } = useDelivery().godot;
  return (
    <Button
      variant={main ? "default" : "secondary"}
      disabled={show.isPending}
      focusableWhenDisabled
      onClick={() => {
        show.mutate(deliveryId);
      }}
    >
      Show in {fileManager}
    </Button>
  );
}

/** "E-12 · walk 7 frames" */
export const deliveredResource = (
  { words }: DeliveryKind,
  delivery: Delivery,
  /** Only what this one renews. */
  asked?: Content
) => `${deliveryName(delivery)} · ${words(delivery.content, asked).resource}`;
