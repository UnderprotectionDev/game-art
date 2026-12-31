import { Button } from "@gameartcraft/ui/components/button";

import { replacedBy, useDelivery } from "./delivery-env";
import { MeaningTile } from "./delivery-evidence";
import {
  deliveredResource,
  DeliveryFrame,
  DeliveryHistory,
  moreRows,
  otherRows,
  otherState,
  PairWell,
  useSceneRows,
} from "./delivery-frame";
import type {
  Delivery,
  DeliveryFile,
  DeliveryKind,
  DeliveryView,
} from "./delivery-kind";
import { DeliveryLedger, EvidenceTile } from "./delivery-parts";
import type { LedgerRow } from "./delivery-parts";
import {
  atText,
  count,
  deliveryName,
  everyFile,
  fileNames,
  filesOf,
  isTheme,
  ledgerPath,
} from "./delivery-words";

/** Whether what a stopped delivery left is still what is on the disk. */
export function stillStopped(delivery: Delivery, view: DeliveryView) {
  const { disk } = view;
  const files = filesOf(delivery);
  const left = files.some(({ state }) => state === "left");
  if (disk.kind === "new") {
    // A file that was left gives the next delivery other names.
    return left === (delivery.resource.name !== view.resource.name);
  }
  if (disk.kind === "delivered") {
    return !left;
  }
  return (
    disk.kind === "edited" &&
    left &&
    files.every(({ name, state, before }) => {
      const same = (disk.files.get(name) ?? "same") === "same";
      return state === "left" ? !same : before === "edited" || same;
    })
  );
}

/** What was written, as "The new picture was" and "picture". */
function writtenThing(
  { resource, pictures }: Delivery,
  restored: readonly DeliveryFile[],
  noun: string
): [what: string, thing: string, them: string] {
  const many = restored.length;
  if (many > 1) {
    const all = many === pictures.length + 1;
    let what = `${many} new files were`;
    if (all) {
      what = many === 2 ? "Both new files were" : `All ${many} new files were`;
    }
    return [what, "files", "them"];
  }
  const [file] = restored;
  let thing = "picture";
  if (file === resource) {
    thing = noun;
  } else if (file !== undefined && isTheme(file)) {
    thing = "Theme";
  }
  return [`The new ${thing} was`, thing, "it"];
}

function tellStop(
  delivery: Delivery,
  last: string | undefined,
  { resource: noun }: DeliveryKind
) {
  const files = filesOf(delivery);
  const restored = files.filter(({ state }) => state === "restored");
  const left = files.filter(({ state }) => state === "left");
  const told: string[] = [];
  if (restored.length === 0) {
    told.push(
      left.length === 0
        ? "Nothing was written yet when you stopped."
        : "Nothing of this delivery is left in the Godot project."
    );
  } else {
    const [what, thing, them] = writtenThing(delivery, restored, noun);
    const added = restored.filter(({ before }) => before === "nothing");
    if (added.length === restored.length) {
      told.push(
        `${what} already written when you stopped, so we removed ${them} again.`
      );
    } else {
      const ours = restored.every(({ before }) => before === "delivered");
      told.push(
        `${what} already written when you stopped, so we put the ${ours ? (last ?? "old") : "old"} ${thing} back${added.length === 0 ? "" : " and removed the added ones"}.`
      );
      if (left.length === 0) {
        told.push(`${everyFile(files.length)} match again.`);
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

function story({ state, before }: DeliveryFile, last: string | undefined) {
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

/** Each file, or the files of one story together when there are many. */
function stories(delivery: Delivery, last: string | undefined) {
  const files = filesOf(delivery);
  if (files.length === 2) {
    return files.map((file) => [file.name, story(file, last)] as const);
  }
  return [...Map.groupBy(files, (file) => story(file, last))].map(
    ([told, group]) =>
      [
        group.length > 3 ? count(group.length, "file") : fileNames(group),
        group.length === 1 ? told : told.replace(/^Was/u, "Were"),
      ] as const
  );
}

/** The picture that is on the disk again, when it is a delivered one. */
const shownPicture = (
  { pictures: [picture] }: Delivery,
  before: Delivery | undefined
) =>
  before === undefined ||
  picture.state === "left" ||
  (picture.before !== "delivered" && picture.before !== "same")
    ? undefined
    : {
        delivery: before,
        label: `${picture.name} is ${picture.state === "restored" ? "back to" : "still"} ${deliveryName(before)}`,
      };

function stopResult(
  { pictures, others }: Delivery,
  left: readonly DeliveryFile[],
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
    : {
        status: `same as ${last}`,
        count: `0 new · ${pictures.length + 1 + (others?.count ?? 0)} same as ${last}`,
      };
}

/** The newest delivery of this Revision was put back. */
export function Stopped({
  delivery,
  onNext,
}: {
  delivery: Delivery;
  /** Shows what is there now, when that needs a decision first. */
  onNext: () => void;
}) {
  const { view, place, kind, deliver, undecided } = useDelivery();
  const { LeftViewer } = kind;
  const { disk } = view;
  const { onBack } = place;
  const { pictures, resource, others, updatedAt } = delivery;
  const before = replacedBy(view, delivery);
  const name = deliveryName(delivery);
  const last = before && deliveryName(before);
  const { restored, left, told } = tellStop(delivery, last, kind);
  const row = (
    file: DeliveryFile,
    text: (of: Delivery) => string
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
      const missing =
        disk.kind === "edited" && disk.files.get(file.name) === "missing";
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
  const rows = [
    ...pictures.map((picture) =>
      row(
        picture,
        (of) =>
          `${deliveryName(of)} · ${kind.words(of.content).picture(picture)}`
      )
    ),
    row(resource, (of) => deliveredResource(kind, of, delivery.content)),
  ];
  const sceneRows = useSceneRows((names) => [names, "Not written"]);
  const looksFirst = undecided || left.length > 0 || disk.kind === "edited";
  const { status, count: total } = stopResult(delivery, left, last);
  let newThing = "files";
  const one = restored.length === 1 || pictures.length === 1;
  if (one) {
    const picture = pictures.find((file) => restored.includes(file));
    newThing = kind.resource;
    if (picture !== undefined) {
      newThing = isTheme(picture) ? "Theme" : "picture";
    }
  }
  let reads = `reads the old ${one ? "one" : "ones"} again`;
  if (restored[0]?.before === "nothing") {
    reads = `sees that ${one ? "it is" : "they are"} gone`;
  }
  return (
    <DeliveryFrame
      of={delivery}
      title="Delivery stopped"
      summary={`You stopped it ${atText(updatedAt)} · ${left.length === 0 ? "files are as they were before" : status}`}
      viewer={
        <LeftViewer
          stopped
          {...{ delivery, before }}
          shown={shownPicture(delivery, before)}
          states={pictures.map(({ facing }, index) => ({
            facing,
            kind: rows[index].kind,
            label: rows[index].label,
          }))}
          text={told}
          compare={
            left.length === 0
              ? { after: `What ${name} would write`, name }
              : undefined
          }
        />
      }
      evidence={
        <>
          <MeaningTile
            title="What happened to the files"
            rows={stories(delivery, last)}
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
          count={total}
          more={moreRows}
          columns={["File", "Before", "On disk now", "State"]}
          nameWidth={270}
          rows={[
            ...rows,
            ...otherRows(others, [
              last ?? "Not read",
              otherState(others, last),
            ]),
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
              if (looksFirst) {
                onNext();
              } else {
                deliver();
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
