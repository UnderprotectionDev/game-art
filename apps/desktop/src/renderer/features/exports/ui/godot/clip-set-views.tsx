import type {
  Facing,
  GodotDirectionClip,
  GodotDirectionPlan,
} from "@gameartcraft/contracts";
import { useState } from "react";
import type { ReactNode } from "react";

import { Compass, DirectionChoice } from "./clip-set-compass";
import type { CompassCard } from "./clip-set-compass";
import { useClipSet } from "./clip-set-env";
import {
  actionWord,
  cellsText,
  clipSetOf,
  expectedDirections,
  firstShown,
  isDeleted,
  liftOf,
  newerRevision,
  renewed,
} from "./clip-set-words";
import { ClipViewer } from "./clip-viewer";
import type { PanelTab } from "./clip-viewer";
import { ClipReceiptViewer, framesTab, LeftClipViewer } from "./clip-views";
import type {
  ClipSetContent,
  Content,
  Delivery,
  LeftOnDisk,
} from "./delivery-kind";
import { FileText } from "./delivery-parts";
import { ledgerPath, revisionName } from "./delivery-words";
import { fitPath, JumpPath } from "./jump-path";

/** The largest picture on a direction's card, in CSS px. */
const cardPicture = 96;

function fitCard({ cell }: Pick<ClipSetContent, "cell">) {
  const fit = Math.min(cardPicture / cell.width, cardPicture / cell.height);
  return fit < 1 ? fit : Math.floor(fit);
}

/** Whether a clip leaves the ground or comes back to a drawing, so its cells
 * alone don't tell what happens. A walk only holds each drawing. */
export function hasPath(clip: GodotDirectionClip) {
  const drawings = clip.frames.map(({ id, repeats }) => repeats ?? id);
  return (
    liftOf(clip) > 0 ||
    drawings.some(
      (drawing, index) =>
        drawing !== drawings[index - 1] && drawings.indexOf(drawing) < index
    )
  );
}

/** The direction on screen, and the control that changes it. */
export function useShownDirection(clips: readonly GodotDirectionClip[]) {
  const [asked, setAsked] = useState<Facing | null>(null);
  const clip =
    clips.find(({ facing }) => facing === asked) ?? firstShown(clips);
  return {
    clip,
    show: setAsked,
    choice: (
      <DirectionChoice clips={clips} shown={clip.facing} onShow={setAsked} />
    ),
  };
}

/** The cells of `clip` on their way over the ground, if they leave it. */
export function pathTabs(
  clip: GodotDirectionClip,
  choice: ReactNode
): PanelTab[] {
  return hasPath(clip)
    ? [
        {
          name: "Frames",
          fit: fitPath(clip),
          panel: ({ css, ground }) => (
            <>
              <JumpPath {...{ clip, css, ground }} />
              {choice}
            </>
          ),
        },
      ]
    : [];
}

function useSetNames() {
  const { view } = useClipSet();
  const resource = view.files.find(({ facing }) => facing === null);
  return (set: ClipSetContent): readonly [string, string] => [
    resource?.name ?? "",
    `${set.directions.length} named ${actionWord(set.action, set.directions.length)}`,
  ];
}

/** A tab with the directions of a set around its file. */
function compassTab(
  set: ClipSetContent,
  {
    name = "Directions",
    ...compass
  }: Omit<Parameters<typeof Compass>[0], "css" | "ground" | "onCard"> & {
    name?: string;
    /** Shows a direction in `opens`. */
    show?: (facing: Facing) => void;
    opens?: string;
  }
): PanelTab {
  const { show, opens = "Playback", ...rest } = compass;
  return {
    name,
    fit: fitCard(set),
    panel: ({ css, ground, open }) => (
      <Compass
        {...rest}
        {...{ css, ground }}
        {...(show && {
          cardLabel: "Show this direction",
          onCard: (facing: Facing) => {
            show(facing);
            open(opens);
          },
        })}
      />
    ),
  };
}

/** Every clip that a set holds. A press shows that direction moving. */
export function SetContentViewer({ content }: { content: Content }) {
  const set = clipSetOf(content);
  const clips = set.facings.length === 1 ? renewed(set) : set.directions;
  const { clip, choice, show } = useShownDirection(clips);
  const names = useSetNames();
  const path = pathTabs(clip, choice);
  if (clips.length === 1) {
    return (
      <ClipViewer
        clip={clip}
        tabs={path.length > 0 ? path : [framesTab(clip)]}
      />
    );
  }
  const directions = compassTab(set, {
    cards: clips.map((each) => ({
      facing: each.facing,
      name: each.animation,
      clip: each,
      kind: "same",
      word: cellsText(each),
    })),
    centre: names(set),
    show,
    opens: path[0]?.name,
  });
  return (
    <ClipViewer clip={clip} choice={choice} tabs={[...path, directions]} />
  );
}

/** Before the first delivery: what is approved, and what is missing. */
export function FirstSetViewer({ content }: { content: Content }) {
  const set = clipSetOf(content);
  const { view } = useClipSet();
  const { clip, choice, show } = useShownDirection(set.directions);
  const names = useSetNames();
  const path = pathTabs(clip, choice);
  const cards = expectedDirections(view).map((plan): CompassCard => {
    const { facing, animation: name, after } = plan;
    return after === null
      ? { facing, name, kind: "unseen", word: "Not approved", missing: true }
      : { facing, name, clip: after, kind: "new", word: "New" };
  });
  const directions = compassTab(set, {
    cards,
    centre: names(set),
    show,
    opens: path[0]?.name,
  });
  return (
    <ClipViewer clip={clip} choice={choice} tabs={[...path, directions]} />
  );
}

/** What happens to one direction in the next delivery. */
function planState(
  plan: GodotDirectionPlan
): Pick<CompassCard, "kind" | "word"> {
  const { selected, change, onDisk, timingEdited } = plan;
  if (isDeleted(plan)) {
    return { kind: "old", word: "Deleted" };
  }
  if (change.kind === "new") {
    return selected
      ? { kind: "new", word: "New" }
      : { kind: "pending", word: "Not delivered" };
  }
  if (change.kind === "changed") {
    return selected
      ? { kind: "changes", word: "Changes" }
      : { kind: "old", word: "Still old" };
  }
  if (selected && (onDisk !== "same" || timingEdited)) {
    return { kind: "changes", word: "Changes" };
  }
  if (onDisk === "edited") {
    return { kind: "old", word: "Edited" };
  }
  return onDisk === "missing"
    ? { kind: "old", word: "Missing" }
    : { kind: "same", word: "Same" };
}

/** Where the user picks what a next delivery renews. */
export function useDirectionsTab(content: Content): PanelTab {
  const set = clipSetOf(content);
  const { view, pick } = useClipSet();
  const names = useSetNames();
  const picked = view.directions
    .filter(({ selected }) => selected)
    .map(({ facing }) => facing);
  const cards = expectedDirections(view).map((plan): CompassCard => {
    const { facing, animation: name, selected, after, before } = plan;
    if (plan.change.kind === "missing") {
      return {
        facing,
        name,
        clip: before ?? undefined,
        kind: "unseen",
        word: "Not approved",
        missing: true,
      };
    }
    return {
      facing,
      name,
      clip: (selected ? after : before) ?? after ?? undefined,
      ...planState(plan),
    };
  });
  return {
    name: "Directions",
    fit: fitCard(set),
    panel: ({ css, ground }) => (
      <Compass
        {...{ cards, css, ground, picked }}
        centre={names(set)}
        footer="Pick the directions to deliver. The others stay as they are."
        cardLabel="Deliver this direction, or leave it alone"
        onCard={(facing) => {
          pick(
            picked.includes(facing)
              ? picked.filter((each) => each !== facing)
              : [...picked, facing]
          );
        }}
      />
    ),
  };
}

/** The delivery as if it only had this direction. */
function directionOf(delivery: Delivery, facing: Facing): Delivery | undefined {
  const clip = clipSetOf(delivery.content).directions.find(
    (each) => each.facing === facing
  );
  return clip && { ...delivery, content: clip };
}

/** What a stopped or unfinished delivery left, for each direction. */
export function LeftSetViewer(left: LeftOnDisk) {
  const { delivery, before, shown, states, text } = left;
  const set = clipSetOf(delivery.content);
  const names = useSetNames();
  const { clip, choice } = useShownDirection(renewed(set));
  const [only, ...more] = set.facings;
  if (more.length === 0) {
    const now = directionOf(delivery, only);
    const was = before && directionOf(before, only);
    if (now === undefined) {
      return null;
    }
    const shot =
      shown && directionOf(shown.delivery, only) !== undefined
        ? {
            label: shown.label,
            delivery: shown.delivery === delivery ? now : (was ?? now),
          }
        : undefined;
    return (
      <LeftClipViewer {...left} delivery={now} before={was} shown={shot} />
    );
  }
  const old = before && clipSetOf(before.content).directions;
  const cards = set.directions.map((each): CompassCard => {
    const state = states.find(({ facing }) => facing === each.facing);
    const done = state === undefined || state.kind === "pass";
    const { facing, animation: name } = each;
    return {
      facing,
      name,
      clip:
        done && state?.label !== "Put back" && state?.label !== "Removed"
          ? each
          : old?.find((other) => other.facing === facing),
      kind: state?.kind ?? "same",
      word: state?.label ?? "Same",
    };
  });
  return (
    <ClipViewer
      {...{ clip, choice }}
      playable={false}
      tabs={[
        compassTab(set, {
          name: "On disk now",
          cards,
          centre: names(set),
          footer: text === null ? undefined : <FileText text={text} />,
        }),
      ]}
    />
  );
}

/** What is on the disk after a delivery. */
export function SetReceiptViewer({
  delivery,
  before,
}: {
  delivery: Delivery;
  before?: Delivery;
}) {
  const set = clipSetOf(delivery.content);
  const names = useSetNames();
  const { clip, choice, show } = useShownDirection(set.directions);
  const [only, ...more] = set.facings;
  if (more.length === 0) {
    const now = directionOf(delivery, only);
    return (
      now && (
        <ClipReceiptViewer
          delivery={now}
          before={before && directionOf(before, only)}
        />
      )
    );
  }
  const path = pathTabs(clip, choice);
  return (
    <ClipViewer
      {...{ clip, choice }}
      tabs={[
        compassTab(set, {
          name: "On disk now",
          cards: set.directions.map((each) => ({
            facing: each.facing,
            name: each.animation,
            clip: each,
            ...(set.facings.includes(each.facing)
              ? { kind: "pass" as const, word: "Verified" }
              : { kind: "same" as const, word: "Same" }),
          })),
          centre: names(set),
          footer: `Read back from ${ledgerPath(delivery.resource)}`,
          show,
          opens: path[0]?.name,
        }),
        ...path,
      ]}
    />
  );
}

/** Directions with an approval that Godot doesn't have, and that a delivery
 * of the picked ones leaves alone. */
export const leftBehind = (directions: readonly GodotDirectionPlan[]) =>
  directions.flatMap((plan) => {
    const newer = newerRevision(plan);
    return newer === null || plan.selected
      ? []
      : [{ ...plan, newer: revisionName({ revision: newer }) }];
  });
