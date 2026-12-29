import type {
  Facing,
  GodotClipSetView,
  GodotDirectionPlan,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";

import { joinLabels } from "../../../animations/store/join-labels";
import {
  CancelButton,
  checkedRow,
  editedWords,
  nextRow,
} from "./changed-files";
import { useClipSet } from "./clip-set-env";
import { FirstSetEvidence, MissingNote } from "./clip-set-evidence";
import {
  FirstSetViewer,
  hasPath,
  leftBehind,
  pathTabs,
  useDirectionsTab,
  useShownDirection,
} from "./clip-set-views";
import {
  actionCount,
  actionWord,
  animationNames,
  cellsText,
  clipSetOf,
  framesText,
  isDeleted,
  othersName,
  renewed,
} from "./clip-set-words";
import { ClipViewer } from "./clip-viewer";
import type { StripsTab } from "./clip-viewer";
import { compareTab } from "./clip-views";
import { editNote, lengthMs, retimed, timingText } from "./clip-words";
import { useDelivery } from "./delivery-env";
import { MeaningTile } from "./delivery-evidence";
import {
  DeliveryFrame,
  DeliveryHistory,
  fileRows,
  GodotOpenNote,
  moreRows,
  otherRows,
  PairWell,
  useSceneRows,
} from "./delivery-frame";
import type {
  ClipSetContent,
  Delivery,
  Disk,
  NextFile,
  OtherPictures,
} from "./delivery-kind";
import {
  DashedBox,
  DeliveryLedger,
  EvidenceTile,
  FileText,
  PathWell,
  RailNote,
} from "./delivery-parts";
import type { LedgerRow } from "./delivery-parts";
import {
  changeText,
  count,
  deliveryName,
  folderPath,
  ledgerPath,
  revisionName,
} from "./delivery-words";

export function FirstSetDelivery() {
  const { view, deliver, kind } = useDelivery();
  const { view: set, waiting } = useClipSet();
  const { content, pictures, resource, scenes } = view;
  const words = kind.words(content);
  const { action, directions } = clipSetOf(content);
  const sceneRows = useSceneRows((names) => ["Not written", names]);
  const files = pictures.length + 1;
  const what = actionCount(action, directions.length);
  const jumps = directions.some(hasPath);
  const picture = `${actionWord(action, 1)} PNG`;
  const parent = set.folder.resPath.replace(/[^/]+\/?$/u, "");
  return (
    <DeliveryFrame
      title="Deliver to Godot"
      summary={`First delivery · ${what} in one SpriteFrames · nothing written yet`}
      viewer={<FirstSetViewer content={content} />}
      evidence={<FirstSetEvidence content={content} />}
      ledger={
        <DeliveryLedger
          title="What this delivery writes"
          description="Nothing written yet"
          count={count(files, "new file")}
          columns={["File", "On disk now", "After this delivery", "Change"]}
          nameWidth={jumps ? 290 : 270}
          secondWidth={jumps ? 180 : 200}
          resultWidth={140}
          more={(hidden) => {
            const same = new Set(hidden.map(({ cells }) => cells[1]));
            const [size] = [...same][0].split(" · ");
            return {
              name: `… ${hidden.length} more ${picture}${hidden.length === 1 ? "" : "s"}`,
              cells: [
                "Nothing",
                `${same.size === 1 ? `${size} each · ` : ""}scroll to see all`,
              ],
              kind: "new",
              label: `${hidden.length} new`,
            };
          }}
          rows={[
            ...fileRows(
              view,
              pictures.map((file) => ({
                name: ledgerPath(file),
                cells: ["Nothing", words.picture(file)],
                kind: "new",
              })),
              {
                name: ledgerPath(resource),
                cells: ["Nothing", words.resourceNew],
                kind: "new",
              }
            ),
            ...(scenes.names.length > 0 ? sceneRows : []),
            ...(jumps && scenes.names.length === 0
              ? [
                  {
                    name: "Your scene and code",
                    cells: ["Not linked yet", "You link them in Godot"],
                    kind: "unseen",
                    quiet: true,
                  } as const,
                ]
              : []),
          ]}
        />
      }
      heading={`Deliver ${what}`}
      state={
        <>
          <PathWell
            file={`${set.folder.name}/`}
            folder={folderPath(parent)}
            status={
              set.folder.exists
                ? "Nothing with these names yet"
                : "Nothing here yet · folder will be made"
            }
            tone="success"
          />
          <MissingNote />
        </>
      }
      actions={
        <>
          <Button disabled={waiting} focusableWhenDisabled onClick={deliver}>
            Deliver {count(files, "file")}
          </Button>
          <CancelButton />
        </>
      }
      note="Every file is read back before we call it delivered."
    />
  );
}

type Retimed = GodotDirectionPlan & {
  after: NonNullable<GodotDirectionPlan["after"]>;
};

/** The picked directions whose timing was edited in Godot. */
function retimedPlans(directions: readonly GodotDirectionPlan[]) {
  return directions.filter(
    (plan): plan is Retimed =>
      plan.selected && plan.timingEdited && plan.after !== null
  );
}

/** Each choice for the timing, and what it does to the picked directions. */
function TimingTile() {
  const { view, kept } = useClipSet();
  const plans = retimedPlans(view.directions);
  const pairs = plans.flatMap(({ facing, animation, after }) => {
    const there = kept?.directions.find(
      (plan) => plan.facing === facing
    )?.after;
    return there ? [{ animation, ours: after, there }] : [];
  });
  if (kept === undefined) {
    return (
      <EvidenceTile title="What each choice writes">
        <p>Reading the timing in Godot…</p>
      </EvidenceTile>
    );
  }
  const [one, ...more] = pairs;
  const tell = (
    from: "ours" | "there",
    other: "ours" | "there",
    verbs: readonly [string, string]
  ) =>
    pairs
      .map((pair) => {
        const text =
          timingText(retimed(pair[from].frames, pair[other].frames), verbs) ||
          "The timing is the same either way.";
        return more.length === 0 ? text : `${pair.animation}: ${text}`;
      })
      .join(" ");
  const length = (side: "ours" | "there") =>
    one !== undefined && more.length === 0 ? ` · ${one[side].lengthMs} ms` : "";
  const pictures =
    one !== undefined && more.length === 0
      ? `${revisionName(one.ours)} pictures. `
      : "";
  return (
    <MeaningTile
      title="What each choice writes"
      rows={[
        [
          `Keep the edited timing${length("there")}`,
          `${pictures}${tell("there", "ours", ["stays at", "stay at"])}`,
        ],
        [
          `Use our timing${length("ours")}`,
          `${pictures}${tell("ours", "there", ["goes back to", "go back to"])}`,
        ],
      ]}
    />
  );
}

/** Starts the delivery, once what it would write is known and allowed. */
function RedeliverButtons({ label }: { label: string }) {
  const { view, kept, waiting, deliver } = useClipSet();
  const selected = view.directions.filter((plan) => plan.selected);
  const blocked =
    waiting ||
    selected.length === 0 ||
    view.directions.some((plan) => plan.losesEdit && !plan.selected);
  const start = (timing: "clip" | "godot") => () => {
    deliver(timing);
  };
  return (
    <>
      {retimedPlans(view.directions).length === 0 ? (
        <Button
          disabled={blocked}
          focusableWhenDisabled
          onClick={start("clip")}
        >
          {label}
        </Button>
      ) : (
        <>
          <Button
            disabled={blocked || kept === undefined}
            focusableWhenDisabled
            onClick={start("godot")}
          >
            Deliver, keep edited timing
          </Button>
          <Button
            variant="secondary"
            disabled={blocked}
            focusableWhenDisabled
            onClick={start("clip")}
          >
            Deliver with our timing
          </Button>
        </>
      )}
      <CancelButton />
    </>
  );
}

/** What the picked directions leave out, or can't leave out. */
function PickNotes() {
  const { view, pick } = useClipSet();
  const { directions } = view;
  const picked = directions
    .filter(({ selected }) => selected)
    .map(({ facing }) => facing);
  const also = (more: readonly { facing: Facing }[]) => () => {
    pick([...picked, ...more.map(({ facing }) => facing)]);
  };
  const lost = directions.filter((plan) => plan.losesEdit && !plan.selected);
  const deleted = directions.filter(isDeleted);
  const approved = deleted.filter(({ change }) => change.kind !== "missing");
  const one = deleted.length === 1;
  const newer = leftBehind(directions).filter(
    (plan) => !lost.some(({ facing }) => facing === plan.facing)
  );
  return (
    <>
      {picked.length === 0 && (
        <RailNote title="No direction is picked" tone="info">
          Pick at least one under Directions.
        </RailNote>
      )}
      {deleted.length > 0 && (
        <>
          <RailNote
            title={`${animationNames(deleted)} ${one ? "is" : "are"} gone from the file`}
            tone="info"
          >
            {`Deleted in Godot, so ${one ? "it stays" : "they stay"} deleted unless you pick ${one ? "it" : "them"}.`}
          </RailNote>
          {approved.length > 0 && (
            <Button variant="secondary" size="compact" onClick={also(approved)}>
              Bring {animationNames(approved)} back
            </Button>
          )}
        </>
      )}
      {lost.length > 0 && (
        <>
          <RailNote
            title={`${animationNames(lost)} ${lost.length === 1 ? "was" : "were"} edited in Godot`}
            tone="warning"
          >
            {`We can only write the file when we replace ${lost.length === 1 ? "that animation" : "those animations"} too. We keep a copy of the edited file.`}
          </RailNote>
          <Button variant="secondary" size="compact" onClick={also(lost)}>
            Also replace {animationNames(lost)}
          </Button>
        </>
      )}
      {newer.length > 0 && (
        <>
          <RailNote
            title={`${joinLabels(newer.map(({ animation }) => animation))} ${newer.length === 1 ? "has" : "have"} a newer approval`}
            tone="info"
          >
            {`Not picked, so ${newer.length === 1 ? "it stays" : "they stay"} as ${newer.length === 1 ? "it is" : "they are"} in Godot.`}
          </RailNote>
          <Button variant="secondary" size="compact" onClick={also(newer)}>
            Also deliver{" "}
            {newer.length < 3
              ? animationNames(newer)
              : count(newer.length, "direction")}
          </Button>
        </>
      )}
    </>
  );
}

const keptTitle = (plans: readonly GodotDirectionPlan[]) =>
  plans.length === 1
    ? `${plans[0].animation} was retimed in Godot`
    : `${count(plans.length, "direction")} were retimed in Godot`;

/** What an edit that can't be drawn here means for a direction. */
function editText({ onDisk, losesEdit, selected }: GodotDirectionPlan) {
  if (onDisk === "missing") {
    return "It is not there any more, so there is nothing to compare.";
  }
  const cannotShow =
    "More than the timing changed, so we can’t show the edit here";
  if (!losesEdit) {
    return `${cannotShow}. It stays as it is.`;
  }
  return selected
    ? `${cannotShow}. This delivery replaces it.`
    : `${cannotShow} or carry it over.`;
}

/** The clips before and after, for one picked direction at a time. */
function useCompare(
  before: Delivery,
  { retimedToo, editedTab }: { retimedToo: boolean; editedTab: boolean }
) {
  const { view } = useDelivery();
  const { view: set } = useClipSet();
  const content = clipSetOf(view.content);
  const clips = renewed(content);
  const edits = set.directions.filter(
    ({ timingEdited, onDisk }) =>
      timingEdited || (onDisk !== null && onDisk !== "same")
  );
  const edited = editedTab
    ? edits.flatMap(({ before: was, after }) => after ?? was ?? [])
    : [];
  const choices =
    [edited, clips].find(({ length }) => length > 0) ?? content.directions;
  const { clip, choice } = useShownDirection(choices);
  const directions = useDirectionsTab(content);
  const plan = set.directions.find(({ facing }) => facing === clip.facing);
  const was = plan?.before ?? null;
  let compare: StripsTab;
  if (clips.length === 0) {
    compare = {
      name: "Compare",
      layout: "compare",
      strips: [],
      children: () => (
        <p className="godot-strip-text">
          No direction is picked. Pick one under Directions.
        </p>
      ),
    };
  } else if (was === null) {
    compare = {
      name: "Compare",
      layout: "compare",
      largest: 70,
      choice,
      strips: [
        {
          label: "After this delivery",
          note: `${revisionName(clip)} · ${cellsText(clip)} · ${clip.lengthMs} ms`,
          clip,
        },
      ],
      children: () => (
        <p className="godot-strip-text">
          {clip.animation} is not in Godot yet.
        </p>
      ),
    };
  } else {
    compare = {
      ...compareTab({ ...before, content: was }, clip, {
        name: revisionName(clip),
        after: retimedToo ? "With our timing" : undefined,
      }),
      choice,
    };
  }
  const wrote = clipSetOf(before.content).directions.find(
    ({ facing }) => facing === clip.facing
  );
  const changed: StripsTab | undefined =
    editedTab && wrote !== undefined && was !== null
      ? {
          name: "What changed",
          layout: "compare",
          largest: 70,
          choice,
          strips: [
            {
              label: `${wrote.animation} as we wrote it`,
              note: `${deliveryName(before)} · ${lengthMs(wrote.frames)} ms`,
              clip: wrote,
              tone: "muted",
            },
            ...(plan?.timingEdited === true && plan.onDisk === "same"
              ? [
                  {
                    label: `${wrote.animation} on disk now`,
                    note: `${editNote(wrote.frames, was.frames)} · ${lengthMs(was.frames)} ms`,
                    clip: wrote,
                    frames: was.frames,
                    edited: retimed(was.frames, wrote.frames).map(
                      ({ id }) => id
                    ),
                    tone: "warning" as const,
                  },
                ]
              : []),
          ],
          children: () =>
            plan === undefined || plan.onDisk === "same" ? null : (
              <p className="godot-strip-text">{editText(plan)}</p>
            ),
        }
      : undefined;
  return (
    <ClipViewer
      {...{ clip, choice }}
      playsHint={retimedToo ? "With our timing" : undefined}
      tabs={[
        ...(changed ? [changed, directions] : [compare, directions]),
        ...(changed ? [] : pathTabs(clip, choice)),
      ]}
    />
  );
}

/** "walk_nw", or "3 walks" when the names don't fit. */
function useSubject() {
  const { view } = useDelivery();
  const set = clipSetOf(view.content);
  const clips = renewed(set);
  return clips.length > 0 && clips.length < 3
    ? animationNames(clips)
    : actionCount(set.action, clips.length);
}

/** Each file a next delivery renews, as it is and as it will be. */
function useNextRows(before: Delivery): LedgerRow[] {
  const { view } = useDelivery();
  const { view: set } = useClipSet();
  const { pictures, resource, content, others } = view;
  const next = clipSetOf(content);
  const clips = renewed(next);
  const last = deliveryName(before);
  const [only] = clips;
  const now = set.directions.flatMap(({ before: was, selected }) =>
    was !== null && selected ? [was] : []
  );
  const source = clips.length === 1 ? `${revisionName(only)} · ` : "";
  return [
    ...pictures.map((file) => {
      const plan = set.directions.find(({ facing }) => facing === file.facing);
      const was = plan?.before ?? null;
      const { before: there } = file;
      let old = "Nothing";
      if (there === "edited") {
        old = "Edited outside this app";
      } else if (there !== "nothing" && was !== null) {
        old = `${last} · ${cellsText(was)}`;
      }
      const row = nextRow(file, [
        old,
        plan?.after
          ? `${revisionName(plan.after)} · ${cellsText(plan.after)}`
          : "",
      ]);
      return there === "nothing" ? { ...row, kind: "new" as const } : row;
    }),
    nextRow(resource, [
      now.length === 1
        ? `${last} · ${framesText(now[0])}`
        : `${last} · ${actionCount(next.action, clipSetOf(before.content).directions.length)}`,
      `${source}${clips.length === 1 ? framesText(only) : actionCount(next.action, next.directions.length)}`,
    ]),
    ...otherRows(others, [
      `${last} · ${others?.unchanged === false ? "changed outside" : "checked, unchanged"}`,
      "Not written",
    ]),
  ];
}

function redeliverySummary(
  set: ClipSetContent,
  subject: string,
  files: number
) {
  const many = renewed(set).length;
  const rest = set.directions.length - many;
  let what = `Only ${subject} ${many === 1 ? "changes" : "change"}`;
  if (many === 0) {
    what = "No direction is picked";
  } else if (files === 0) {
    what = "The files are already right";
  } else if (rest === 0) {
    what = `All ${subject} are renewed`;
  }
  return [
    what,
    ...(rest > 0 && many > 0
      ? [
          `${rest} other ${actionWord(set.action, rest)} ${rest === 1 ? "stays as it is" : "stay as they are"}`,
        ]
      : []),
    "nothing written yet",
  ].join(" · ");
}

/** What is at the paths that a next delivery writes. */
function thereText(pictures: readonly NextFile[], files: number) {
  if (pictures.some(({ before }) => before === "nothing")) {
    return "Some are new";
  }
  return files === 2 ? "Both exist" : "They exist";
}

function writesNote(files: string, others: OtherPictures | undefined) {
  if (others === undefined) {
    return `Writes ${files}.`;
  }
  return `Writes ${files}. The other ${others.count === 1 ? "one is" : `${others.count} are`} not opened for writing.`;
}

export function SetRedelivery({ before }: { before: Delivery }) {
  const { view, nextFiles } = useDelivery();
  const { view: set } = useClipSet();
  const { pictures, resource, content } = view;
  const next = clipSetOf(content);
  const clips = renewed(next);
  const last = deliveryName(before);
  const plans = retimedPlans(set.directions);
  const subject = useSubject();
  const files = pictures.length + Number(resource.before !== "same");
  const viewer = useCompare(before, {
    retimedToo: plans.length > 0,
    editedTab: false,
  });
  const rows = useNextRows(before);
  const sceneRows = useSceneRows((names) => [names, "Not written · same path"]);
  return (
    <DeliveryFrame
      title="Deliver to Godot"
      summary={redeliverySummary(next, subject, files)}
      viewer={viewer}
      evidence={
        <>
          {plans.length === 0 ? (
            <EvidenceTile title="If it stops halfway">
              <p>
                We show which file is still old. You can finish, or go back to{" "}
                {last}. The old files are kept until the end.
              </p>
            </EvidenceTile>
          ) : (
            <TimingTile />
          )}
          <EvidenceTile title="We cannot see" note="open Godot to check">
            <DashedBox>
              <p>
                <FileText
                  text={`Scenes that load ${resource.name} from code. Its path, its ID in Godot and its ${clipSetOf(before.content).directions.length} names stay the same.`}
                />
              </p>
            </DashedBox>
          </EvidenceTile>
        </>
      }
      ledger={
        <DeliveryLedger
          title="What this delivery writes"
          description="Nothing written yet"
          count={changeText(view)}
          columns={["File", "On disk now", "After this delivery", "Change"]}
          nameWidth={270}
          resultWidth={140}
          more={moreRows}
          rows={[
            ...rows.map((row) =>
              row.name === ledgerPath(resource) &&
              plans.length > 0 &&
              row.kind === "changes"
                ? { ...row, label: "Your choice" }
                : row
            ),
            ...sceneRows,
          ]}
        />
      }
      heading={
        clips.length === 0
          ? `Redeliver a ${actionWord(next.action, 1)}`
          : `Redeliver ${subject}?`
      }
      state={
        <>
          {clips.length > 0 && (
            <PairWell
              status={`${thereText(pictures, files)} · last written here as ${last}`}
              tone="warning"
            />
          )}
          {plans.length > 0 && (
            <RailNote title={keptTitle(plans)} tone="warning">
              Choose which timing stays.
            </RailNote>
          )}
          <PickNotes />
          {files > 0 && (
            <GodotOpenNote tone={plans.length === 0 ? "warning" : "info"} />
          )}
        </>
      }
      list={<DeliveryHistory next={clips.length > 0} />}
      actions={
        <RedeliverButtons
          label={clips.length === 0 ? "Redeliver" : `Redeliver ${subject}`}
        />
      }
      note={
        files === 0 ? "Writes no file." : writesNote(nextFiles, view.others)
      }
    />
  );
}

/** The files that aren't the ones we wrote, then the ones that are. */
function editedRows(
  before: Delivery,
  { directions, files }: GodotClipSetView,
  states: Extract<Disk, { kind: "edited" }>["files"]
): LedgerRow[] {
  const last = deliveryName(before);
  const written = clipSetOf(before.content);
  const cellsOf = (file: NextFile) => {
    const clip = written.directions.find(
      ({ facing }) => facing === file.facing
    );
    return clip === undefined ? "Nothing" : cellsText(clip);
  };
  const names = `${written.directions.length} names`;
  const deleted = directions.filter(
    (plan) => plan.before !== null && isDeleted(plan)
  );
  const [one, ...more] = directions.filter(({ timingEdited }) => timingEdited);
  const wrote = written.directions.find(({ facing }) => facing === one?.facing);
  const there = more.length === 0 ? one?.before : undefined;
  const pictures = files.filter(
    ({ name, facing }) => facing !== null && states.has(name)
  );
  const named = pictures.filter(
    ({ name, facing }) =>
      states.get(name) !== "same" ||
      directions.some((plan) => plan.facing === facing && plan.selected)
  );
  const fine = pictures.length - named.length;
  const rows = [
    ...files
      .filter(({ facing }) => facing === null)
      .map((file) =>
        checkedRow(file, states, {
          last,
          ...(wrote && there
            ? {
                wrote: `${last} · ${wrote.animation} ${wrote.lengthMs} ms`,
                now: `${there.animation} ${there.lengthMs} ms · ${names}`,
              }
            : {
                wrote: `${last} · ${names}`,
                now:
                  deleted.length === 0
                    ? undefined
                    : `${count(written.directions.length - deleted.length, "name")} · ${animationNames(deleted)} ${deleted.length === 1 ? "is" : "are"} gone`,
              }),
        })
      ),
    ...named.map((file) =>
      checkedRow(file, states, {
        last,
        wrote: `${last} · ${cellsOf(file)}`,
      })
    ),
  ];
  return [
    ...rows.filter(({ kind }) => kind === "old"),
    ...rows.filter(({ kind }) => kind !== "old"),
    ...(fine === 0
      ? []
      : [
          {
            name:
              named.length === 0
                ? `${fine} ${actionWord(written.action, 1)} ${fine === 1 ? "PNG" : "PNGs"}`
                : othersName(written.action, fine),
            cells: [last, `Same as ${last}`],
            kind: "same",
            quiet: true,
          } as const,
        ]),
  ];
}

/** What a delivery would do with the edit. */
function EditedMeaning() {
  const { view } = useDelivery();
  const { directions } = useClipSet().view;
  const clips = renewed(clipSetOf(view.content));
  const stay = directions.filter(
    ({ timingEdited, selected }) => timingEdited && !selected
  );
  const kept = directions.filter(
    ({ facing, onDisk, losesEdit, selected }) =>
      onDisk === "edited" &&
      !losesEdit &&
      !selected &&
      !stay.some((plan) => plan.facing === facing)
  );
  return (
    <MeaningTile
      title="What this delivery writes"
      rows={[
        clips.length === 0
          ? ["Nothing yet", "Pick a direction under Directions."]
          : [
              count(view.pictures.length + 1, "file"),
              `${clips.map((clip) => `${clip.animation} from ${revisionName(clip)}`).join(", ")}. We keep a copy of an edited file in the GameArtCraft project first.`,
            ],
        ...(stay.length === 0
          ? []
          : [
              [
                "Timing you changed in Godot",
                `${animationNames(stay)} ${stay.length === 1 ? "keeps its" : "keep their"} edited timing.`,
              ] as const,
            ]),
        ...(kept.length === 0
          ? []
          : [
              [
                "What you changed in Godot",
                `${animationNames(kept)} ${kept.length === 1 ? "keeps its edit" : "keep their edits"}.`,
              ] as const,
            ]),
      ]}
    />
  );
}

export function SetEditedOutside({
  before,
  disk,
}: {
  before: Delivery;
  disk: Extract<Disk, { kind: "edited" }>;
}) {
  const { view } = useDelivery();
  const { view: set } = useClipSet();
  const { resource, content } = view;
  const last = deliveryName(before);
  const plans = retimedPlans(set.directions);
  const subject = useSubject();
  const files = {
    pictures: set.files.filter(
      ({ name, facing }) => facing !== null && disk.files.has(name)
    ),
    resource,
  };
  const picked = renewed(clipSetOf(content)).length > 0;
  const { changed, missing, file, heading, summary, note } = editedWords(
    disk.files,
    files
  );
  const viewer = useCompare(before, {
    retimedToo: plans.length > 0,
    editedTab: true,
  });
  const sceneRows = useSceneRows((names) => ["Never written by us", names]);
  return (
    <DeliveryFrame
      title="Deliver to Godot"
      summary={`${summary}${missing ? "" : ` as ${last}`} · nothing written yet`}
      viewer={viewer}
      evidence={plans.length > 0 ? <TimingTile /> : <EditedMeaning />}
      ledger={
        <DeliveryLedger
          title="Checked before writing"
          description="Nothing written yet"
          count={note}
          columns={["File", "We wrote", "On disk now", "State"]}
          nameWidth={270}
          resultWidth={140}
          rows={[...editedRows(before, set, disk.files), ...sceneRows]}
        />
      }
      heading={heading}
      state={
        <>
          <PathWell
            file={file}
            folder={folderPath(view.target.resFolder)}
            status={
              missing
                ? `Written as ${last} · not there any more`
                : `${changed > 1 ? "Differ" : "Differs"} from ${last} · edited outside this app`
            }
            tone="warning"
          />
          {!missing && (
            <RailNote title="The edit is still there" tone="warning">
              {plans.length > 0
                ? "Choose which timing stays. We keep a copy of the edited file either way."
                : "We keep a copy of the edited file. A direction you don’t pick stays as it is."}
            </RailNote>
          )}
          <PickNotes />
          <GodotOpenNote tone="info" />
        </>
      }
      list={<DeliveryHistory next={picked} />}
      actions={
        <RedeliverButtons
          label={picked ? `Redeliver ${subject}` : "Redeliver"}
        />
      }
    />
  );
}
