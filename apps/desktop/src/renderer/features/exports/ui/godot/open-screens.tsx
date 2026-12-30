import type { GodotClipOpenFile } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";

import { deliveryOf, replacedBy, useDelivery } from "./delivery-env";
import { MeaningTile } from "./delivery-evidence";
import {
  deliveredResource,
  DeliveryFrame,
  DeliveryHistory,
  FromFact,
  moreRows,
  otherRows,
  otherState,
  PairWell,
  ShowFilesButton,
  useContentName,
  useSceneRows,
} from "./delivery-frame";
import type {
  ContentWords,
  Delivery,
  DeliveryFile,
  Disk,
} from "./delivery-kind";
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
  everyFile,
  fileNames,
  filesOf,
  folderPath,
  ledgerPath,
} from "./delivery-words";

/** This screen is moving the delivery on. */
export function Writing({ delivery }: { delivery?: Delivery }) {
  const { view, godot, kind } = useDelivery();
  const { ContentViewer, FirstEvidence } = kind;
  const { stopping, stop } = godot;
  const nameOf = useContentName();
  const content = delivery?.content ?? view.content;
  const words = kind.words(content);
  const { pictures, resource, others } = delivery ?? view;
  const states = new Map(
    delivery && filesOf(delivery).map(({ name, state }) => [name, state])
  );
  const files = [
    ...pictures.map((file) => ({ ...file, expected: words.picture(file) })),
    { ...resource, expected: words.resourceNew },
  ];
  const isDone = ({ name }: { name: string }) => states.get(name) === "written";
  const done = files.filter(isDone).length;
  const progress = `${done} of ${count(files.length, "file")} done`;
  const current = files.findIndex((file) => !isDone(file));
  const replaces =
    delivery === undefined
      ? view.disk.kind !== "new"
      : delivery.replaces !== null;
  return (
    <DeliveryFrame
      of={delivery}
      title="Delivering to Godot"
      summary={`Writing and checking · ${progress}`}
      viewer={<ContentViewer content={content} />}
      evidence={<FirstEvidence content={content} />}
      ledger={
        <DeliveryLedger
          title="Writing now"
          description="A file is done only after we read it back"
          count={progress}
          follow={current === -1 ? undefined : ledgerPath(files[current])}
          columns={["File", "Should be", "Read back from disk", "State"]}
          nameWidth={250}
          secondWidth={340}
          resultWidth={140}
          rows={[
            ...files.map((file, index): LedgerRow => {
              const path = ledgerPath(file);
              const { expected } = file;
              if (isDone(file)) {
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
            ...otherRows(others, ["Not written", "Not read"]),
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
      heading={`Delivering ${nameOf(content)}`}
      state={
        <>
          <PairWell
            delivery={delivery}
            status="Wait before you switch to Godot"
            tone="warning"
          />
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
type OpenFile = DeliveryFile & { now: GodotClipOpenFile };

/** Sorts the files by what is really at their paths. */
function openFiles(delivery: Delivery, disk: OpenDisk) {
  const read = (file: DeliveryFile): OpenFile => ({
    ...file,
    now: disk.files.get(file.name) ?? "missing",
  });
  const pictures = delivery.pictures.map(read);
  const resource = read(delivery.resource);
  const files = [...pictures, resource];
  const changing = files.filter(({ before }) => before !== "same");
  return {
    files,
    pictures,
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

/** What the files on the disk are together. Null when the only picture is new
 * and the resource isn't: that depends on what the resource reads. */
function pairText(
  open: OpenFiles,
  before: Delivery | undefined,
  {
    mixed = {
      missing: "is not there yet, so Godot has no animation to play.",
      old: "is still old, so the new pictures would play with the old frames and timing.",
    },
  }: ContentWords
) {
  const { files, pictures, resource, total, done, old, misread, foreign } =
    open;
  const every = everyFile(files.length);
  if (foreign.length > 0) {
    return `${foreignText(foreign)} We don’t write over what someone else changed.`;
  }
  if (misread.length > 0) {
    return `${fileNames(misread)} did not read back as we wrote ${its(misread, "it", "them")}. Finishing writes ${its(misread, "it", "them")} again.`;
  }
  if (done.length === total) {
    return `${every} are ${total === files.length ? "new" : "as they should be"}. Finish the delivery to get its receipt.`;
  }
  if (old.length === total) {
    return `Nothing was written.${before ? ` ${every} are as they were.` : ""}`;
  }
  const [picture] = pictures;
  if (pictures.length > 1) {
    const rest =
      resource.before === "nothing"
        ? `${resource.name} ${mixed.missing}`
        : `${resource.name} ${mixed.old}`;
    return `${done.length} of ${count(total, "file")} ${done.length === 1 ? "is" : "are"} new. ${rest}`;
  }
  return picture.now === "after" &&
    (resource.before === "nothing" || resource.before === "delivered")
    ? null
    : `${fileNames(done)} is new and ${fileNames(old)} is still old. They do not match.`;
}

/** The delivery whose picture an unfinished one left on the disk. */
function shownPicture(
  delivery: Delivery,
  { pictures: [picture] }: OpenFiles,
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

const someFiles = (files: readonly OpenFile[]) =>
  files.length === 1 ? files[0].name : "files";

/** What going back does to the files. */
function goingBackText({ files, total, done, misread, foreign }: OpenFiles) {
  const ours = files.filter(
    (file) => done.includes(file) || misread.includes(file)
  );
  const removed = ours.filter(({ before }) => before === "nothing");
  const replaced = ours.filter(({ before }) => before !== "nothing");
  const text = [
    ...(ours.length === 0 ? ["Ends this delivery."] : []),
    ...(removed.length === 0
      ? []
      : [`Removes the new ${someFiles(removed)} again.`]),
    ...(replaced.length === 0
      ? []
      : [`Puts the old ${someFiles(replaced)} back.`]),
    ...(misread.length === 0 ? [] : ["We keep a copy of what is there now."]),
  ];
  if (foreign.length > 0) {
    text.push(
      `Leaves ${fileNames(foreign)} as ${its(foreign, "it is", "they are")}.`
    );
  } else if (ours.length === 0) {
    text.push("The files stay as they are.");
  } else {
    if (total === files.length && removed.length === 0) {
      text.push(`${everyFile(total)} will be old.`);
    }
    text.push("Changes you made in Godot stay as they are.");
  }
  return text.join(" ");
}

function UntilThen({
  files: { files, resource, total, done, old, misread, foreign },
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
    fine = `The ${files.length === 2 ? "two " : ""}files match, so nothing looks wrong in Godot.`;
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
  { files, resource, old, misread, foreign }: OpenFiles,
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
      status: `${everyFile(files.length)} are as they should be`,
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
        {`${foreignText(foreign)} Go back ends the delivery and leaves ${its(foreign, "that file", foreign.length === 2 ? "both files" : "those files")} alone.`}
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

function openCount(
  { files, done, old, misread, foreign }: OpenFiles,
  others: Delivery["others"]
) {
  const same = files.filter(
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
    "left alone": others?.count ?? 0,
  })
    .filter(([word, many]) => many > 0 || word === "new")
    .map(([word, many]) => `${many} ${word}`)
    .join(" · ");
}

const settled = ({ kind }: LedgerRow) => kind === "pass" || kind === "same";

function finishText(
  { files, total }: OpenFiles,
  todo: readonly OpenFile[],
  target: string
) {
  if (todo.length === 0) {
    return "Writes nothing more. The delivery gets its receipt.";
  }
  if (total === files.length) {
    return `Writes ${target}. ${everyFile(total)} will be new.`;
  }
  const rest = files.length - total;
  return `Writes ${target}. The other ${rest === 1 ? "file stays as it is" : "files stay as they are"}.`;
}

function openSummary(
  { files, total, done, foreign }: OpenFiles,
  updatedAt: string
) {
  const progress =
    total === 0
      ? `${everyFile(files.length)} were already right`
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
  const { pictures, resource, done, old, misread, foreign } = files;
  const { others } = delivery;
  const before = replacedBy(view, delivery);
  const name = deliveryName(delivery);
  /** The files before this delivery were the last one's. */
  const known =
    before !== undefined &&
    files.files.every(
      (file) => file.before === "delivered" || file.before === "same"
    );
  const mixed = done.length > 0 && old.length > 0;
  const busy = godot.deliver.isPending;
  const rows = [
    ...pictures.map((picture) =>
      openRow(
        picture,
        `${name} · ${words.picture(picture)}`,
        before &&
          `${deliveryName(before)} · ${kind.words(before.content).picture(picture)}`
      )
    ),
    openRow(
      resource,
      deliveredResource(kind, delivery),
      before && deliveredResource(kind, before, content)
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
  const together = `These ${rows.length === 2 ? "two " : ""}files belong together`;
  return (
    <DeliveryFrame
      of={delivery}
      title="Delivery not finished"
      summary={openSummary(files, updatedAt)}
      viewer={
        <LeftViewer
          {...{ delivery, before }}
          shown={shownPicture(delivery, files, before)}
          states={pictures.map(({ facing }, index) => ({
            facing,
            kind: rows[index].kind,
            label: rows[index].label,
          }))}
          text={pairText(files, before, words)}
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
          description={mixed ? `${together} and do not match` : together}
          count={openCount(files, others)}
          stopped
          more={moreRows}
          columns={["File", "Should be", "On disk now", "State"]}
          nameWidth={270}
          rows={[
            ...rows.filter((row) => !settled(row)),
            ...rows.filter(settled),
            ...otherRows(others, [
              "Not written",
              otherState(others, before && deliveryName(before)),
            ]),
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
