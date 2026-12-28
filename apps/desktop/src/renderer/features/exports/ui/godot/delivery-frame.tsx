import { Button } from "@gameartcraft/ui/components/button";
import type { ReactNode } from "react";

import { fileManager } from "../../../../file-manager";
import { deliveryOf, useDelivery } from "./delivery-env";
import type { Content, Delivery, DeliveryKind, Disk } from "./delivery-kind";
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
  folderPath,
  revisionName,
  whenText,
} from "./delivery-words";
import { godotErrorMessage, isTargetError } from "./use-godot-delivery";

/** "A-08/R2" */
export function useRevisionLabel() {
  const { asset } = useDelivery();
  return (content: Content) => `${asset}/${revisionName(content)}`;
}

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
}: {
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
}) {
  const { place, name, view } = useDelivery();
  const { from, onLeave, onBack } = place;
  const label = useRevisionLabel();
  return (
    <DeliveryScreen
      label="Godot delivery"
      trail={[from, name, label(view.content), last]}
      {...{ onLeave, onBack }}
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
  const label = useRevisionLabel();
  return (
    <FactRows
      rows={[{ label: "From", value: `${label(content)} · approved` }]}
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

const parts = ["picture", "resource"] as const;

function historyText(
  delivery: Delivery,
  disk: Disk,
  /** What it delivered. */
  what: string,
  since?: string
): readonly [kind: string, what: string] {
  const files = changedFiles(delivery).length;
  if (delivery.status === "open") {
    const done =
      disk.kind === "open"
        ? parts.filter(
            (part) => delivery[part].before !== "same" && disk[part] === "after"
          ).length
        : 0;
    return ["failed", `stopped · ${done} of ${files}`];
  }
  if (delivery.status === "returned") {
    return ["past", "stopped by you"];
  }
  return ["past", since ?? `${what} · ${count(files, "file")}`];
}

/** Every delivery to this path. `next` adds the one that would follow. */
export function DeliveryHistory({
  next = false,
  children,
}: {
  next?: boolean;
  children?: ReactNode;
}) {
  const { view, kind, nextFiles } = useDelivery();
  const { disk, deliveries, content } = view;
  const revision = useRevisionLabel();
  const named = (of: Content) => kind.words(of).history ?? revision(of);
  let current: string | null = null;
  if (disk.kind === "open") {
    const open = deliveryOf(view, disk.deliveryId);
    const stays = parts.some(
      (part) => disk[part] === "before" && open[part].before === "delivered"
    );
    current = stays ? open.replaces : null;
  } else if (disk.kind !== "new") {
    current = disk.deliveryId;
  }
  let since: string | undefined;
  if (disk.kind === "edited") {
    since =
      disk.picture === "edited" || disk.resource === "edited"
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
            named(delivery.content),
            onDisk ? since : undefined
          );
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
  delivery: Delivery
) => `${deliveryName(delivery)} · ${words(delivery.content).resource}`;
