import { Button } from "@gameartcraft/ui/components/button";

import { deliveryOf, replacedBy, useDelivery } from "./delivery-env";
import { MeaningTile } from "./delivery-evidence";
import {
  deliveredResource,
  DeliveryFrame,
  DeliveryHistory,
  FromFact,
  PairWell,
  ShowFilesButton,
  useSceneRows,
} from "./delivery-frame";
import type { Delivery, Disk } from "./delivery-kind";
import {
  DeliveryLedger,
  EvidenceTile,
  FileText,
  PathWell,
  RailNote,
} from "./delivery-parts";
import type { LedgerRow, RailTone } from "./delivery-parts";
import {
  atText,
  count,
  deliveryName,
  fileNames,
  folderPath,
  ledgerPath,
} from "./delivery-words";

/** This screen is moving the delivery on. */
export function Writing({ delivery }: { delivery?: Delivery }) {
  const { view, name, godot, kind } = useDelivery();
  const { ContentViewer, FirstEvidence } = kind;
  const { stopping, stop } = godot;
  const content = delivery?.content ?? view.content;
  const words = kind.words(content);
  const files = [
    {
      ...view.picture,
      state: delivery?.picture.state,
      expected: words.picture,
    },
    {
      ...view.resource,
      state: delivery?.resource.state,
      expected: words.resourceNew,
    },
  ];
  const done = files.filter(({ state }) => state === "written").length;
  const current = files.findIndex(({ state }) => state !== "written");
  const replaces =
    delivery === undefined
      ? view.disk.kind !== "new"
      : delivery.replaces !== null;
  return (
    <DeliveryFrame
      title="Delivering to Godot"
      summary={`Writing and checking · ${done} of 2 files done`}
      viewer={<ContentViewer content={content} />}
      evidence={<FirstEvidence content={content} />}
      ledger={
        <DeliveryLedger
          title="Writing now"
          description="A file is done only after we read it back"
          count={`${done} of 2 files done`}
          columns={["File", "Should be", "Read back from disk", "State"]}
          nameWidth={250}
          secondWidth={340}
          resultWidth={140}
          rows={[
            ...files.map((file, index): LedgerRow => {
              const path = ledgerPath(file);
              const { expected } = file;
              if (file.state === "written") {
                return {
                  name: path,
                  cells: [expected, expected],
                  kind: "pass",
                  label: "Done",
                };
              }
              return index === current
                ? {
                    name: path,
                    cells: [expected, "Reading…"],
                    kind: "pending",
                    label: "Checking",
                  }
                : {
                    name: path,
                    cells: [expected, "Not written yet"],
                    kind: "pending",
                    label: "Waiting",
                  };
            }),
            {
              name: kind.scene,
              cells: [
                replaces ? "Not written" : "You link it in Godot",
                "Not read",
              ],
              kind: "unseen",
              quiet: true,
            },
          ]}
        />
      }
      heading={`Delivering ${name}`}
      state={
        <>
          <PairWell status="Wait before you switch to Godot" tone="warning" />
          <FromFact content={content} />
        </>
      }
      actions={
        <>
          <Button disabled>Delivering…</Button>
          <Button
            variant="secondary"
            disabled={stopping}
            focusableWhenDisabled
            onClick={stop}
          >
            {stopping ? "Stopping…" : "Stop delivery"}
          </Button>
        </>
      }
      note={
        replaces
          ? "If you stop, the old files are put back."
          : "If you stop, the new files are removed again."
      }
    />
  );
}

type OpenDisk = Extract<Disk, { kind: "open" }>;

/** One file of an unfinished delivery, as the core just read it. */
type OpenFile = Delivery["picture"] & { now: OpenDisk["picture"] };

/** Sorts the files by what is really at their paths. */
function openFiles(delivery: Delivery, disk: OpenDisk) {
  const picture: OpenFile = { ...delivery.picture, now: disk.picture };
  const resource: OpenFile = { ...delivery.resource, now: disk.resource };
  const files = [picture, resource];
  const changing = files.filter(({ before }) => before !== "same");
  return {
    picture,
    resource,
    /** How many files the delivery changes. */
    total: changing.length,
    done: changing.filter(({ now }) => now === "after"),
    old: changing.filter(({ now }) => now === "before"),
    /** Ours, but not as we meant them. */
    misread: files.filter(({ now }) => now === "misread"),
    /** Changed or removed by someone else. */
    foreign: files.filter(({ now }) => now === "other" || now === "missing"),
  };
}
type OpenFiles = ReturnType<typeof openFiles>;

const its = (files: readonly unknown[], one: string, more: string) =>
  files.length === 1 ? one : more;

function foreignText(files: readonly OpenFile[]) {
  return files
    .map(({ name, now }) =>
      now === "missing"
        ? `${name} is not there any more.`
        : `${name} was changed outside this app.`
    )
    .join(" ");
}

/** What the files on the disk are together. Null when the picture is new and
 * the resource isn't: that depends on what the resource reads. */
function pairText(files: OpenFiles, before: Delivery | undefined) {
  const { picture, resource, total, done, old, misread, foreign } = files;
  if (foreign.length > 0) {
    return `${foreignText(foreign)} We don’t write over what someone else changed.`;
  }
  if (misread.length > 0) {
    return `${fileNames(misread)} did not read back as we wrote ${its(misread, "it", "them")}. Finishing writes ${its(misread, "it", "them")} again.`;
  }
  if (done.length === total) {
    return total === 2
      ? "Both files are new. Finish the delivery to get its receipt."
      : "Both files are as they should be. Finish the delivery to get its receipt.";
  }
  if (old.length === total) {
    return `Nothing was written.${before ? " Both files are as they were." : ""}`;
  }
  return picture.now === "after" &&
    (resource.before === "nothing" || resource.before === "delivered")
    ? null
    : `${fileNames(done)} is new and ${fileNames(old)} is still old. They do not match.`;
}

/** The delivery whose picture an unfinished one left on the disk. */
function shownPicture(
  delivery: Delivery,
  { picture }: OpenFiles,
  before: Delivery | undefined
) {
  if (picture.now === "after") {
    return {
      delivery,
      label:
        picture.before === "same"
          ? `${picture.name} stays the same`
          : `${picture.name} is new`,
    };
  }
  return picture.now === "before" && picture.before === "delivered" && before
    ? {
        delivery: before,
        label: `${picture.name} is still ${deliveryName(before)}`,
      }
    : undefined;
}

/** What going back does to the files. */
function goingBackText({
  picture,
  resource,
  total,
  done,
  misread,
  foreign,
}: OpenFiles) {
  const ours = [picture, resource].filter(
    (file) => done.includes(file) || misread.includes(file)
  );
  const removed = ours.filter(({ before }) => before === "nothing");
  const replaced = ours.filter(({ before }) => before !== "nothing");
  const text = [
    ...(ours.length === 0 ? ["Ends this delivery."] : []),
    ...(removed.length === 0
      ? []
      : [
          `Removes the new ${removed.length === 2 ? "files" : fileNames(removed)} again.`,
        ]),
    ...(replaced.length === 0
      ? []
      : [
          `Puts the old ${replaced.length === 2 ? "files" : fileNames(replaced)} back.`,
        ]),
    ...(misread.length === 0 ? [] : ["We keep a copy of what is there now."]),
  ];
  if (foreign.length > 0) {
    text.push(
      `Leaves ${fileNames(foreign)} as ${its(foreign, "it is", "they are")}.`
    );
  } else if (ours.length === 0) {
    text.push("The files stay as they are.");
  } else {
    if (total === 2 && removed.length === 0) {
      text.push("Both files will be old.");
    }
    text.push("Changes you made in Godot stay as they are.");
  }
  return text.join(" ");
}

function UntilThen({
  files: { resource, total, done, old, misread, foreign },
  mismatch,
}: {
  files: OpenFiles;
  mismatch: string;
}) {
  const strange = [...misread, ...foreign];
  let wrong: string | undefined;
  if (strange.length > 0) {
    wrong = `${fileNames(strange)} ${its(strange, "is", "are")} not what we wrote`;
  } else if (done.length > 0 && old.length > 0) {
    wrong =
      resource.now === "before" && resource.before === "nothing"
        ? `${resource.name} is not there yet`
        : mismatch;
  }
  let fine = "The files are as they were before this delivery.";
  if (total === 0 || done.length > 0) {
    fine = "The two files match, so nothing looks wrong in Godot.";
  }
  return (
    <EvidenceTile title="Until then">
      {wrong === undefined ? (
        <p>{fine}</p>
      ) : (
        <p data-tone="warning">
          <FileText
            text={`Stay out of Godot if you can. It reads changed files when you switch to its window, and ${wrong}.`}
          />
        </p>
      )}
    </EvidenceTile>
  );
}

function openRow(
  file: OpenFile,
  expected: string,
  last: string | undefined
): LedgerRow {
  const row = (
    now: string,
    kind: LedgerRow["kind"],
    label?: string
  ): LedgerRow => ({
    name: ledgerPath(file),
    cells: [expected, now],
    kind,
    label,
  });
  if (file.now === "after") {
    return file.before === "same"
      ? row(expected, "same")
      : row(expected, "pass", "New");
  }
  if (file.now === "before") {
    if (file.before === "nothing") {
      return row("Nothing", "old", "Not written");
    }
    return row(
      file.before === "delivered" && last !== undefined
        ? last
        : "The edited file",
      "old",
      "Still old"
    );
  }
  return {
    misread: row("Not what we wrote", "fail", "Read back wrong"),
    other: row("Not the file we wrote", "old", "Changed"),
    missing: row("Nothing", "old", "Missing"),
  }[file.now];
}

/** The file that needs attention first, and what is wrong with it. */
function openProblem(
  { resource, old, misread, foreign }: OpenFiles,
  { failure, updatedAt }: Delivery
): { file: OpenFile; status: string; tone: RailTone } {
  const [strange] = foreign;
  if (strange !== undefined) {
    return {
      file: strange,
      status:
        strange.now === "missing"
          ? "Not there any more"
          : "Changed outside this app",
      tone: "warning",
    };
  }
  const [broken] = misread;
  if (broken !== undefined) {
    return {
      file: broken,
      status: `Read back ${atText(updatedAt)} · not what we wrote`,
      tone: "danger",
    };
  }
  const [waiting] = old;
  if (waiting === undefined) {
    return {
      file: resource,
      status: "Both files are as they should be",
      tone: "success",
    };
  }
  const there =
    waiting.before === "nothing"
      ? "nothing is there yet"
      : "the old content is still there";
  return {
    file: waiting,
    status:
      failure === "READ_BACK_FAILED"
        ? `Read back ${atText(updatedAt)} · ${there}`
        : `Not written · ${there}`,
    tone: "danger",
  };
}

function OpenNotes({
  delivery: { failure },
  files: { old, foreign },
}: {
  delivery: Delivery;
  files: OpenFiles;
}) {
  const { godot, kind } = useDelivery();
  if (foreign.length > 0) {
    return (
      <RailNote tone="warning" title="This delivery can’t be finished">
        {`${foreignText(foreign)} Go back ends the delivery and leaves ${its(foreign, "that file", "both files")} alone.`}
      </RailNote>
    );
  }
  const [waiting] = old;
  return waiting !== undefined &&
    failure !== null &&
    failure !== "READ_BACK_FAILED" &&
    !godot.deliver.isError ? (
    <RailNote tone="danger" title={`${waiting.name} wasn’t written`}>
      {kind.errors[failure].message}
    </RailNote>
  ) : null;
}

function openCount({
  picture,
  done,
  resource,
  old,
  misread,
  foreign,
}: OpenFiles) {
  const same = [picture, resource].filter(
    ({ before, now }) => before === "same" && now === "after"
  );
  const fresh = old.filter(({ before }) => before === "nothing");
  return Object.entries({
    new: done.length,
    "still old": old.length - fresh.length,
    "not written": fresh.length,
    "read back wrong": misread.length,
    changed: foreign.length,
    same: same.length,
  })
    .filter(([word, many]) => many > 0 || word === "new")
    .map(([word, many]) => `${many} ${word}`)
    .join(" · ");
}

const settled = ({ kind }: LedgerRow) => kind === "pass" || kind === "same";

function finishText(
  { total }: OpenFiles,
  todo: readonly OpenFile[],
  target: string
) {
  if (todo.length === 0) {
    return "Writes nothing more. The delivery gets its receipt.";
  }
  return total === 1
    ? `Writes ${target}. The other file stays as it is.`
    : `Writes ${target}. Both files will be new.`;
}

function openSummary({ total, done, foreign }: OpenFiles, updatedAt: string) {
  const progress =
    total === 0
      ? "Both files were already right"
      : `${done.length} of ${count(total, "file")} ${done.length === 1 || total === 1 ? "is" : "are"} new`;
  return [
    progress,
    ...(foreign.length === 0
      ? []
      : [`${foreign.length} changed outside this app`]),
    `stopped ${atText(updatedAt)}`,
  ].join(" · ");
}

/** Started, not finished, and nobody is moving it on. */
export function Unfinished({ disk }: { disk: OpenDisk }) {
  const { view, godot, kind } = useDelivery();
  const { LeftViewer } = kind;
  const delivery = deliveryOf(view, disk.deliveryId);
  const { content, updatedAt, deliveryId } = delivery;
  const words = kind.words(content);
  const files = openFiles(delivery, disk);
  const { picture, resource, done, old, misread, foreign } = files;
  const before = replacedBy(view, delivery);
  const name = deliveryName(delivery);
  /** The files before this delivery were the last one's. */
  const known =
    before !== undefined &&
    [picture, resource].every(
      (file) => file.before === "delivered" || file.before === "same"
    );
  const mixed = done.length > 0 && old.length > 0;
  const busy = godot.deliver.isPending;
  const rows = [
    openRow(
      picture,
      `${name} · ${words.picture}`,
      before &&
        `${deliveryName(before)} · ${kind.words(before.content).picture}`
    ),
    openRow(
      resource,
      deliveredResource(kind, delivery),
      before && deliveredResource(kind, before)
    ),
  ];
  const sceneRows = useSceneRows((names) => ["Not written", names]);
  const todo = [...misread, ...old];
  const target = todo.length === 1 ? todo[0].name : `${todo.length} files`;
  const backName =
    known && foreign.length === 0
      ? `Go back to ${deliveryName(before)}`
      : "Go back";
  const problem = openProblem(files, delivery);
  return (
    <DeliveryFrame
      title="Delivery not finished"
      summary={openSummary(files, updatedAt)}
      viewer={
        <LeftViewer
          {...{ delivery, before }}
          shown={shownPicture(delivery, files, before)}
          text={pairText(files, before)}
          compare={known ? { now: `Before ${name}`, name } : undefined}
        />
      }
      evidence={
        <>
          <MeaningTile
            title={foreign.length === 0 ? "Two ways out" : "One way out"}
            rows={[
              ...(foreign.length === 0
                ? [
                    [
                      "Finish the delivery",
                      finishText(files, todo, target),
                    ] as const,
                  ]
                : []),
              [backName, goingBackText(files)],
            ]}
          />
          <UntilThen files={files} mismatch={words.mismatch} />
        </>
      }
      ledger={
        <DeliveryLedger
          title={`Stopped ${atText(updatedAt)}`}
          description={
            mixed
              ? "These two files belong together and do not match"
              : "These two files belong together"
          }
          count={openCount(files)}
          stopped
          columns={["File", "Should be", "On disk now", "State"]}
          nameWidth={270}
          rows={[
            ...rows.filter((row) => !settled(row)),
            ...rows.filter(settled),
            ...sceneRows,
          ]}
        />
      }
      heading={`No receipt for ${name}`}
      state={
        <>
          <PathWell
            file={problem.file.name}
            folder={folderPath(delivery.resFolder)}
            status={problem.status}
            tone={problem.tone}
          />
          <OpenNotes {...{ delivery, files }} />
        </>
      }
      list={<DeliveryHistory />}
      actions={
        <>
          <Button
            disabled={busy || foreign.length > 0}
            focusableWhenDisabled
            onClick={() => {
              godot.finish(delivery);
            }}
          >
            {todo.length === 0 ? (
              "Finish delivery"
            ) : (
              <span>
                <FileText text={`Finish: write ${target}`} />
              </span>
            )}
          </Button>
          <Button
            variant="secondary"
            disabled={busy}
            focusableWhenDisabled
            onClick={() => {
              godot.goBack(deliveryId);
            }}
          >
            {busy ? "Going back…" : backName}
          </Button>
          <ShowFilesButton deliveryId={deliveryId} />
        </>
      }
    />
  );
}
