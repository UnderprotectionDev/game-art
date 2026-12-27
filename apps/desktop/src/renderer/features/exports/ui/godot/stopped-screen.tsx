import type {
  GodotClipDelivery,
  GodotClipDeliveryFile,
  GodotClipView,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";

import { replacedBy, useDelivery } from "./delivery-env";
import { MeaningTile } from "./delivery-evidence";
import {
  deliveredAnimation,
  DeliveryFrame,
  DeliveryHistory,
  PairWell,
  useSceneRows,
} from "./delivery-frame";
import { DeliveryLedger, EvidenceTile, FileText } from "./delivery-parts";
import type { LedgerRow } from "./delivery-parts";
import { DeliveryViewer } from "./delivery-viewer";
import type { StripsTab } from "./delivery-viewer";
import {
  atText,
  cellCount,
  deliveryName,
  fileNames,
  ledgerPath,
  lengthMs,
  pictureText,
} from "./delivery-words";
import { compareTab } from "./prepare-screens";

const parts = ["picture", "animation"] as const;

/** Whether what a stopped delivery left is still what is on the disk. */
export function stillStopped(delivery: GodotClipDelivery, view: GodotClipView) {
  const { disk } = view;
  const left = parts.some((part) => delivery[part].state === "left");
  if (disk.kind === "new") {
    // A file that was left gives the next delivery other names.
    return left === (delivery.picture.name !== view.picture.name);
  }
  if (disk.kind === "delivered") {
    return !left;
  }
  return (
    disk.kind === "edited" &&
    left &&
    parts.every((part) => {
      const { state, before } = delivery[part];
      return state === "left"
        ? disk[part] !== "same"
        : before === "edited" || disk[part] === "same";
    })
  );
}

function tellStop(
  { picture, animation }: GodotClipDelivery,
  last: string | undefined
) {
  const files = [picture, animation];
  const restored = files.filter(({ state }) => state === "restored");
  const left = files.filter(({ state }) => state === "left");
  const told: string[] = [];
  if (restored.length === 0) {
    told.push("Nothing of this delivery is left in the Godot project.");
    if (left.length === 0) {
      told[0] = "Nothing was written yet when you stopped.";
    }
  } else {
    const [{ before }] = restored;
    const both = restored.length === 2;
    let what = both ? "Both new files were" : "The new picture was";
    let thing = both ? "files" : "picture";
    if (!both && restored[0] === animation) {
      what = "The new animation was";
      thing = "animation";
    }
    const them = both ? "them" : "it";
    if (before === "nothing") {
      told.push(
        `${what} already written when you stopped, so we removed ${them} again.`
      );
    } else {
      const old = before === "delivered" ? (last ?? "old") : "old";
      told.push(
        `${what} already written when you stopped, so we put the ${old} ${thing} back.`
      );
      if (left.length === 0) {
        told.push("Both files match again.");
      }
    }
  }
  if (left.length > 0) {
    told.push(
      `${fileNames(left)} changed outside this app, so we left ${left.length === 1 ? "it" : "them"} alone.`
    );
  }
  return { restored, left, told: told.join(" ") };
}

function story(
  { state, before }: GodotClipDeliveryFile,
  last: string | undefined
) {
  if (state === "left") {
    return "Was changed outside this app, so we left it alone.";
  }
  if (state !== "restored") {
    return "Was not touched.";
  }
  if (before === "nothing") {
    return "Was written, then removed again.";
  }
  return before === "delivered" && last !== undefined
    ? `Was written, then put back to ${last}.`
    : "Was written, then put back as it was.";
}

/** The picture that is on the disk again, when it is a delivered one. */
function stoppedStrips(
  { picture }: GodotClipDelivery,
  before: GodotClipDelivery | undefined
): StripsTab["strips"] {
  if (
    before === undefined ||
    picture.state === "left" ||
    (picture.before !== "delivered" && picture.before !== "same")
  ) {
    return [];
  }
  return [
    {
      label: `${picture.name} is ${picture.state === "restored" ? "back to" : "still"} ${deliveryName(before)}`,
      note: `${cellCount(before.clip)} · ${lengthMs(before.clip.frames)} ms`,
      clip: before.clip,
      tone: "muted",
    },
  ];
}

function stopResult(
  left: readonly GodotClipDeliveryFile[],
  last: string | undefined
) {
  if (left.length > 0) {
    return {
      status: `${fileNames(left)} left alone`,
      count: `0 new · ${left.length} not ours`,
    };
  }
  return last === undefined
    ? { status: "nothing is left", count: "0 new" }
    : { status: `same as ${last}`, count: `0 new · 2 same as ${last}` };
}

/** The newest delivery of this Revision was put back. */
export function Stopped({
  delivery,
  onNext,
}: {
  delivery: GodotClipDelivery;
  /** Shows what is there now, when that needs a decision first. */
  onNext: () => void;
}) {
  const { view, place, godot } = useDelivery();
  const { disk } = view;
  const { onBack } = place;
  const { clip, picture, animation, updatedAt } = delivery;
  const before = replacedBy(view, delivery);
  const name = deliveryName(delivery);
  const last = before && deliveryName(before);
  const { restored, left, told } = tellStop(delivery, last);
  const row = (
    file: GodotClipDeliveryFile,
    text: (of: GodotClipDelivery) => string
  ): LedgerRow => {
    let was = "The edited file";
    if (file.before === "nothing") {
      was = "Nothing";
    } else if (file.before === "same") {
      was = text(before ?? delivery);
    } else if (file.before === "delivered" && before) {
      was = text(before);
    }
    if (file.state === "left") {
      const part = file === picture ? "picture" : "animation";
      const missing = disk.kind === "edited" && disk[part] === "missing";
      return {
        name: ledgerPath(file),
        cells: [was, missing ? "Nothing" : "Not the file we wrote"],
        kind: "old",
        label: "Not ours",
      };
    }
    return {
      name: ledgerPath(file),
      cells: [was, was],
      ...(file.state === "restored"
        ? {
            kind: "pass",
            label: file.before === "nothing" ? "Removed" : "Put back",
          }
        : { kind: "same", label: "Left alone", quiet: true }),
    };
  };
  const sceneRows = useSceneRows((names) => [names, "Not written"]);
  const undecided =
    left.length > 0 ||
    disk.kind === "edited" ||
    (disk.kind === "delivered" && disk.timing !== null);
  const { status, count } = stopResult(left, last);
  const newThing = restored.includes(picture) ? "picture" : "animation";
  const reads =
    restored[0]?.before === "nothing"
      ? "sees that it is gone"
      : "reads the old one again";
  return (
    <DeliveryFrame
      title="Delivery stopped"
      summary={`You stopped it ${atText(updatedAt)} · ${left.length === 0 ? "files are as they were before" : status}`}
      viewer={
        <DeliveryViewer
          clip={clip}
          playable={false}
          tabs={[
            {
              name: "On disk now",
              layout: "disk",
              largest: 78,
              strips: stoppedStrips(delivery, before),
              children: () => (
                <p className="godot-strip-text">
                  <FileText text={told} />
                </p>
              ),
            },
            ...(before && left.length === 0
              ? [
                  compareTab(before, clip, {
                    after: `What ${name} would write`,
                    name,
                  }),
                ]
              : []),
          ]}
        />
      }
      evidence={
        <>
          <MeaningTile
            title="What happened to the files"
            rows={[
              [picture.name, story(picture, last)],
              [animation.name, story(animation, last)],
            ]}
          />
          <EvidenceTile title="If Godot is open">
            <p>
              {restored.length > 0
                ? `If Godot was open, it may have picked up the new ${newThing}. Switch to its window once so it ${reads}.`
                : "Godot has nothing new to read from us."}
            </p>
          </EvidenceTile>
        </>
      }
      ledger={
        <DeliveryLedger
          title="Files after stopping"
          description={`Read back from disk ${atText(updatedAt)}`}
          count={count}
          columns={["File", "Before", "On disk now", "State"]}
          nameWidth={270}
          rows={[
            row(
              picture,
              (of) => `${deliveryName(of)} · ${pictureText(of.clip)}`
            ),
            row(animation, deliveredAnimation),
            ...sceneRows,
          ]}
        />
      }
      heading={`${name} was not delivered`}
      state={
        <PairWell
          delivery={delivery}
          status={`Read back ${atText(updatedAt)} · ${status}`}
          tone={left.length === 0 ? "success" : "warning"}
        />
      }
      list={<DeliveryHistory />}
      actions={
        <>
          <Button
            onClick={() => {
              if (undecided) {
                onNext();
              } else {
                godot.start(view);
              }
            }}
          >
            Deliver again
          </Button>
          <Button variant="secondary" onClick={onBack}>
            Close
          </Button>
        </>
      }
    />
  );
}
