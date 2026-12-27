import type {
  GodotClipContent,
  GodotClipDelivery,
  GodotClipView,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import type { ReactNode } from "react";

import { fileManager } from "../../../../file-manager";
import { deliveryOf, useDelivery } from "./delivery-env";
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
  animationText,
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
  const { asset = "" } = useDelivery().place.names;
  return (clip: GodotClipContent) => `${asset}/${revisionName(clip)}`;
}

/** What went wrong with the last thing the user asked for. */
function ProblemNote() {
  const { godot, checkTarget } = useDelivery();
  const { deliver, check, show, view } = godot;
  const titles = {
    start: "The delivery didn’t start",
    finish: "The delivery couldn’t go on",
    return: "The files weren’t put back",
  } as const;
  let problem: { title: string; error: unknown } | undefined;
  if (deliver.isError) {
    problem = {
      title: titles[deliver.variables.kind],
      error: deliver.error,
    };
  } else if (check.isError) {
    problem = { title: "Your check wasn’t saved", error: check.error };
  } else if (view.isError) {
    problem = { title: "The files can’t be checked now", error: view.error };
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
        {godotErrorMessage(problem.error)}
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
  const { place, clipName, view } = useDelivery();
  const { from, onLeave, onBack } = place;
  const label = useRevisionLabel();
  return (
    <DeliveryScreen
      label="Godot delivery"
      trail={[from, clipName, label(view.clip), last]}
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
  delivery?: GodotClipDelivery;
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

export function FromFact({ clip }: { clip: GodotClipContent }) {
  const label = useRevisionLabel();
  return (
    <FactRows rows={[{ label: "From", value: `${label(clip)} · approved` }]} />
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
  delivery: GodotClipDelivery,
  { disk }: GodotClipView,
  since?: string
): readonly [kind: string, what: string] {
  const files = changedFiles(delivery).length;
  if (delivery.status === "open") {
    const done =
      disk.kind === "open"
        ? (["picture", "animation"] as const).filter(
            (part) => delivery[part].before !== "same" && disk[part] === "after"
          ).length
        : 0;
    return ["failed", `stopped · ${done} of ${files}`];
  }
  if (delivery.status === "returned") {
    return ["past", "stopped by you"];
  }
  return [
    "past",
    since ?? `${delivery.clip.animation} · ${count(files, "file")}`,
  ];
}

/** How many files the next delivery writes. Keeping timing from Godot can
 * leave the SpriteFrames as it is. */
export function nextFiles(view: GodotClipView) {
  const { disk, picture } = view;
  const ours = changedFiles(view).length;
  const timing = "timing" in disk ? disk.timing : null;
  const kept =
    timing === null
      ? ours
      : Number(picture.before !== "same") + Number(timing.keptChanges);
  return kept === ours ? count(ours, "file") : `${kept} or ${ours} files`;
}

/** Every delivery to this path. `next` adds the one that would follow. */
export function DeliveryHistory({
  next = false,
  children,
}: {
  next?: boolean;
  children?: ReactNode;
}) {
  const { view } = useDelivery();
  const { disk, deliveries, clip } = view;
  let current: string | null = null;
  if (disk.kind === "open") {
    const open = deliveryOf(view, disk.deliveryId);
    const stays = (["picture", "animation"] as const).some(
      (part) => disk[part] === "before" && open[part].before === "delivered"
    );
    current = stays ? open.replaces : null;
  } else if (disk.kind !== "new") {
    current = disk.deliveryId;
  }
  let since: string | undefined;
  if (disk.kind === "edited") {
    since =
      disk.picture === "edited" || disk.animation === "edited"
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
              {clip.animation} · {nextFiles(view)}
            </span>
            <span>on deliver</span>
          </li>
        )}
        {deliveries.map((delivery) => {
          const { deliveryId, updatedAt } = delivery;
          const onDisk = deliveryId === current;
          const [kind, what] = historyText(
            delivery,
            view,
            onDisk ? since : undefined
          );
          return (
            <li
              key={deliveryId}
              data-kind={onDisk ? "current" : kind}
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

/** Scenes that name the SpriteFrames, and the ones we can't read. */
export function useSceneRows(
  cells: (scenes: string) => readonly [string, string]
): LedgerRow[] {
  const { scenes } = useDelivery().view;
  const { complete } = scenes;
  const many = scenes.names.length;
  const names = scenes.names.join(", ");
  return [
    ...(many === 0
      ? []
      : [
          {
            name: `${complete ? "" : "At least "}${count(many, "scene")} ${many === 1 ? "names" : "name"} it`,
            cells: cells(names),
            kind: "same",
            label: "Left alone",
            quiet: true,
          } as const,
        ]),
    {
      name: complete
        ? "Code and binary scenes"
        : "Code, binary and some other scenes",
      cells: ["Not read", "Not read"],
      kind: "unseen",
      quiet: true,
    },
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
export const deliveredAnimation = (delivery: GodotClipDelivery) =>
  `${deliveryName(delivery)} · ${animationText(delivery.clip)}`;
