import type {
  GodotClipDelivery,
  GodotClipDeliveryFile,
  GodotClipOpenFile,
  GodotClipView,
} from "@gameartcraft/contracts";
import { godotClipErrors } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";

import { deliveryOf, replacedBy, useDelivery } from "./delivery-env";
import { FirstEvidence, framesTab, MeaningTile } from "./delivery-evidence";
import {
  deliveredAnimation,
  DeliveryFrame,
  DeliveryHistory,
  FromFact,
  PairWell,
  ShowFilesButton,
  useRevisionLabel,
  useSceneRows,
} from "./delivery-frame";
import {
  DeliveryLedger,
  EvidenceTile,
  FileText,
  PathWell,
  RailNote,
} from "./delivery-parts";
import type { LedgerRow, RailTone } from "./delivery-parts";
import { DeliveryViewer } from "./delivery-viewer";
import type { StripsTab } from "./delivery-viewer";
import {
  atText,
  cellCount,
  count,
  deliveryName,
  fileNames,
  folderPath,
  ledgerPath,
  pictureText,
} from "./delivery-words";
import { compareTab } from "./prepare-screens";

/** This screen is moving the delivery on. */
export function Writing({ delivery }: { delivery?: GodotClipDelivery }) {
  const { view, clipName, godot } = useDelivery();
  const { stopping, stop } = godot;
  const clip = delivery?.clip ?? view.clip;
  const files = [
    {
      ...view.picture,
      state: delivery?.picture.state,
      expected: pictureText(clip),
    },
    {
      ...view.animation,
      state: delivery?.animation.state,
      expected: `SpriteFrames · “${clip.animation}” · ${count(clip.frames.length, "duration")}`,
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
      viewer={<DeliveryViewer clip={clip} tabs={[framesTab(clip)]} />}
      evidence={<FirstEvidence clip={clip} />}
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
              const name = ledgerPath(file);
              const { expected } = file;
              if (file.state === "written") {
                return {
                  name,
                  cells: [expected, expected],
                  kind: "pass",
                  label: "Done",
                };
              }
              return index === current
                ? {
                    name,
                    cells: [expected, "Reading…"],
                    kind: "pending",
                    label: "Checking",
                  }
                : {
                    name,
                    cells: [expected, "Not written yet"],
                    kind: "pending",
                    label: "Waiting",
                  };
            }),
            {
              name: "Your scene",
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
      heading={`Delivering ${clipName}`}
      state={
        <>
          <PairWell status="Wait before you switch to Godot" tone="warning" />
          <FromFact clip={clip} />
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

/** What a SpriteFrames that is still old does with the new picture. */
function MismatchText({
  delivery,
  before,
  cellWidth,
}: {
  delivery: GodotClipDelivery;
  before?: GodotClipDelivery;
  cellWidth: number;
}) {
  const { clip, animation } = delivery;
  const now = clip.frames.length;
  const reads = before?.clip.frames.length ?? 0;
  const extra = now - reads;
  let effect = "show the new pictures with the old timing";
  if (extra > 0) {
    effect = `skip its last ${extra === 1 ? "frame" : `${extra} frames`} and use the old timing`;
  } else if (extra < 0) {
    effect = `end with ${extra === -1 ? "an empty frame" : `${-extra} empty frames`} and use the old timing`;
  }
  const bar = (cells: number) => ({ width: cells * cellWidth - 2 });
  return (
    <div className="godot-mismatch">
      {before === undefined ? (
        <>
          <div>
            <b style={bar(now)}>{animation.name} is not there yet</b>
          </div>
          <p>
            Godot can import the picture now, but there is no animation to play
            yet.
          </p>
        </>
      ) : (
        <>
          <div>
            <b style={bar(Math.min(now, reads))}>
              {animation.name} is old · reads {cellCount(before.clip)}
            </b>
            {extra > 0 && <span style={bar(extra)}>unused</span>}
          </div>
          <p>
            If Godot reads these two files now, {clip.animation} will likely{" "}
            {effect}.
          </p>
        </>
      )}
      <small>
        We worked this out from the files. We have not seen it in Godot.
      </small>
    </div>
  );
}

/** One file of an unfinished delivery, as the core just read it. */
interface OpenFile extends GodotClipDeliveryFile {
  now: GodotClipOpenFile;
}

/** Sorts the files by what is really at their paths. */
function openFiles(
  delivery: GodotClipDelivery,
  disk: Extract<GodotClipView["disk"], { kind: "open" }>
) {
  const picture: OpenFile = { ...delivery.picture, now: disk.picture };
  const animation: OpenFile = { ...delivery.animation, now: disk.animation };
  const files = [picture, animation];
  const changing = files.filter(({ before }) => before !== "same");
  return {
    picture,
    animation,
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

/** What the files on the disk make of the clip together. */
function PairText({
  delivery,
  files,
  before,
  cellWidth,
}: {
  delivery: GodotClipDelivery;
  files: OpenFiles;
  before?: GodotClipDelivery;
  cellWidth: number;
}) {
  const { picture, animation, total, done, old, misread, foreign } = files;
  const known =
    animation.before === "nothing" || animation.before === "delivered";
  let text: string;
  if (foreign.length > 0) {
    text = `${foreignText(foreign)} We don’t write over what someone else changed.`;
  } else if (misread.length > 0) {
    text = `${fileNames(misread)} did not read back as we wrote ${its(misread, "it", "them")}. Finishing writes ${its(misread, "it", "them")} again.`;
  } else if (done.length === total) {
    text =
      total === 2
        ? "Both files are new. Finish the delivery to get its receipt."
        : "Both files are as they should be. Finish the delivery to get its receipt.";
  } else if (old.length === total) {
    text = `Nothing was written.${before ? " Both files are as they were." : ""}`;
  } else if (picture.now === "after" && known) {
    return (
      <MismatchText
        {...{ delivery, cellWidth }}
        before={animation.before === "nothing" ? undefined : before}
      />
    );
  } else {
    text = `${fileNames(done)} is new and ${fileNames(old)} is still old. They do not match.`;
  }
  return (
    <p className="godot-strip-text">
      <FileText text={text} />
    </p>
  );
}

/** What an unfinished delivery left on the disk, in pictures. */
function useUnfinishedTab(
  delivery: GodotClipDelivery,
  files: OpenFiles,
  before: GodotClipDelivery | undefined
): StripsTab {
  const revision = useRevisionLabel();
  const { picture } = files;
  let shown: GodotClipDelivery | undefined;
  let label = "";
  if (picture.now === "after") {
    shown = delivery;
    label =
      picture.before === "same"
        ? `${picture.name} stays the same`
        : `${picture.name} is new`;
  } else if (picture.now === "before" && picture.before === "delivered") {
    shown = before;
    label = before
      ? `${picture.name} is still ${deliveryName(before)}`
      : picture.name;
  }
  return {
    name: "On disk now",
    layout: "disk",
    strips:
      shown === undefined
        ? []
        : [
            {
              label,
              note: `${cellCount(shown.clip)} · ${revision(shown.clip)}`,
              clip: shown.clip,
              tone: shown === delivery ? "info" : "muted",
              times: false,
            },
          ],
    children: (cellWidth) => (
      <PairText {...{ delivery, files, before, cellWidth }} />
    ),
  };
}

/** What going back does to the files. */
function goingBackText({
  picture,
  animation,
  total,
  done,
  misread,
  foreign,
}: OpenFiles) {
  const ours = [picture, animation].filter(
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
  files: { animation, total, done, old, misread, foreign },
  name,
}: {
  files: OpenFiles;
  /** The animation in Godot. */
  name: string;
}) {
  const strange = [...misread, ...foreign];
  let wrong: string | undefined;
  if (strange.length > 0) {
    wrong = `${fileNames(strange)} ${its(strange, "is", "are")} not what we wrote`;
  } else if (done.length > 0 && old.length > 0) {
    wrong =
      animation.now === "before" && animation.before === "nothing"
        ? `${animation.name} is not there yet`
        : `${name} would look wrong`;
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
  { animation, old, misread, foreign }: OpenFiles,
  { failure, updatedAt }: GodotClipDelivery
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
      file: animation,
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
  delivery: GodotClipDelivery;
  files: OpenFiles;
}) {
  const { deliver } = useDelivery().godot;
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
    !deliver.isError ? (
    <RailNote tone="danger" title={`${waiting.name} wasn’t written`}>
      {godotClipErrors[failure].message}
    </RailNote>
  ) : null;
}

function openCount({
  picture,
  done,
  animation,
  old,
  misread,
  foreign,
}: OpenFiles) {
  const same = [picture, animation].filter(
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
export function Unfinished({
  disk,
}: {
  disk: Extract<GodotClipView["disk"], { kind: "open" }>;
}) {
  const { view, godot } = useDelivery();
  const delivery = deliveryOf(view, disk.deliveryId);
  const { clip, updatedAt, deliveryId } = delivery;
  const files = openFiles(delivery, disk);
  const { picture, animation, done, old, misread, foreign } = files;
  const before = replacedBy(view, delivery);
  const name = deliveryName(delivery);
  /** The files before this delivery were the last one's. */
  const known =
    before !== undefined &&
    [picture, animation].every(
      (file) => file.before === "delivered" || file.before === "same"
    );
  const mixed = done.length > 0 && old.length > 0;
  const busy = godot.deliver.isPending;
  const rows = [
    openRow(
      picture,
      `${name} · ${pictureText(clip)}`,
      before && `${deliveryName(before)} · ${pictureText(before.clip)}`
    ),
    openRow(
      animation,
      deliveredAnimation(delivery),
      before && deliveredAnimation(before)
    ),
  ];
  const sceneRows = useSceneRows((names) => ["Not written", names]);
  const diskTab = useUnfinishedTab(delivery, files, before);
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
        <DeliveryViewer
          clip={clip}
          playable={false}
          tabs={[
            diskTab,
            ...(known
              ? [
                  compareTab(before, clip, {
                    now: `Before ${name}`,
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
          <UntilThen files={files} name={clip.animation} />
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
