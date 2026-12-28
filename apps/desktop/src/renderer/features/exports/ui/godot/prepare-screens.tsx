import type {
  GodotClipContent,
  GodotClipDelivery,
  GodotClipFileOnDisk,
  GodotClipView,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";

import { deliveryOf, useDelivery } from "./delivery-env";
import { FirstEvidence, framesTab, MeaningTile } from "./delivery-evidence";
import {
  deliveredAnimation,
  DeliveryFrame,
  DeliveryHistory,
  FromFact,
  GodotOpenNote,
  nextFiles,
  PairWell,
  useSceneRows,
} from "./delivery-frame";
import {
  DashedBox,
  DeliveryLedger,
  EvidenceTile,
  FileText,
  PathWell,
  RailNote,
} from "./delivery-parts";
import type { LedgerRow } from "./delivery-parts";
import { DeliveryViewer } from "./delivery-viewer";
import type { StripsTab } from "./delivery-viewer";
import {
  addedFrames,
  animationText,
  cellCount,
  changedFiles,
  changeText,
  count,
  deliveryName,
  editNote,
  filePair,
  folderPath,
  frameNames,
  framesNote,
  ledgerPath,
  lengthMs,
  pictureText,
  retimed,
  revisionName,
  timingText,
} from "./delivery-words";
import type { Strip } from "./frame-strip";

type Disk<Kind> = Extract<GodotClipView["disk"], { kind: Kind }>;
type Edited = Disk<"edited">;
type Timing = NonNullable<Edited["timing"]>;

function CancelButton() {
  const { onBack } = useDelivery().place;
  return (
    <Button variant="secondary" onClick={onBack}>
      Cancel
    </Button>
  );
}

/** The files a delivery replaces over the ones it writes. */
export function compareTab(
  before: GodotClipDelivery,
  clip: GodotClipContent,
  {
    now = "On disk now",
    after = "After this delivery",
    name,
  }: { now?: string; after?: string; name: string }
): StripsTab {
  const changed = framesNote(before.clip, clip);
  return {
    name: "Compare",
    layout: "compare",
    largest: 70,
    strips: [
      {
        label: now,
        note: `${deliveryName(before)} · ${cellCount(before.clip)} · ${lengthMs(before.clip.frames)} ms`,
        clip: before.clip,
        tone: "muted",
      },
      {
        label: after,
        note: [
          name,
          cellCount(clip),
          `${lengthMs(clip.frames)} ms`,
          ...(changed === "" ? [] : [changed]),
        ].join(" · "),
        clip,
        added: addedFrames(before.clip, clip),
      },
    ],
  };
}

export function FirstDelivery() {
  const { view, clipName, godot } = useDelivery();
  const { clip, picture, animation, scenes } = view;
  const sceneRows = useSceneRows((names) => ["Not written", names]);
  const left =
    clip.hidden.length === 0 ? "" : ` · ${frameNames(clip.hidden)} left out`;
  return (
    <DeliveryFrame
      title="Deliver to Godot"
      summary="First delivery · 2 linked files · nothing written yet"
      viewer={<DeliveryViewer clip={clip} tabs={[framesTab(clip)]} />}
      evidence={<FirstEvidence clip={clip} />}
      ledger={
        <DeliveryLedger
          title="What this delivery writes"
          description="Nothing written yet"
          count="2 new files"
          columns={["File", "On disk now", "After this delivery", "Change"]}
          nameWidth={270}
          secondWidth={220}
          resultWidth={140}
          rows={[
            {
              name: ledgerPath(picture),
              cells: ["Nothing", `${pictureText(clip)}${left}`],
              kind: "new",
            },
            {
              name: ledgerPath(animation),
              cells: [
                "Nothing",
                `SpriteFrames · “${clip.animation}” · ${count(clip.frames.length, "duration")}`,
              ],
              kind: "new",
            },
            ...(scenes.names.length === 0
              ? [
                  {
                    name: "Your scene",
                    cells: ["Not linked yet", "You link it in Godot"],
                    kind: "unseen",
                    quiet: true,
                  } as const,
                ]
              : sceneRows),
          ]}
        />
      }
      heading={`Deliver ${clipName}`}
      state={
        <>
          <PairWell status="Nothing with these names yet" tone="success" />
          <FromFact clip={clip} />
        </>
      }
      actions={
        <>
          <Button
            onClick={() => {
              godot.start(view);
            }}
          >
            Deliver 2 files
          </Button>
          <CancelButton />
        </>
      }
      note="Both files are read back before we call it delivered."
    />
  );
}

/** Timing from Godot beside the asked Revision's own. */
function TimingChoices({ timing: { kept } }: { timing: Timing }) {
  const { clip } = useDelivery().view;
  const next = revisionName(clip);
  const same = "The timing is the same either way.";
  const text = (
    frames: Timing["kept"],
    others: Timing["kept"],
    words: readonly [string, string]
  ) => timingText(retimed(frames, others), words) || same;
  return (
    <MeaningTile
      title="What each choice writes"
      rows={[
        [
          `Keep the edited timing · ${lengthMs(kept)} ms`,
          `${next} pictures. ${text(kept, clip.frames, ["stays at", "stay at"])}`,
        ],
        [
          `Use our timing · ${lengthMs(clip.frames)} ms`,
          `${next} pictures. ${text(clip.frames, kept, ["goes back to", "go back to"])}`,
        ],
      ]}
    />
  );
}

/** The two buttons for timing that was edited in Godot. */
function TimingButtons() {
  const { view, godot } = useDelivery();
  return (
    <>
      <Button
        onClick={() => {
          godot.start(view, "godot");
        }}
      >
        Deliver, keep edited timing
      </Button>
      <Button
        variant="secondary"
        onClick={() => {
          godot.start(view, "clip");
        }}
      >
        Deliver with our timing
      </Button>
    </>
  );
}

/** What a delivery does to one file that is still as we left it. */
function nextRow(
  file: GodotClipView["picture"],
  [now, after]: readonly [now: string, after: string]
): LedgerRow {
  const same = file.before === "same";
  return {
    name: ledgerPath(file),
    cells: [now, same ? "Not written · already right" : after],
    kind: same ? "same" : "changes",
  };
}

const keptTitle = "You kept this timing from Godot";

export function Redelivery({
  before,
  timing,
}: {
  before: GodotClipDelivery;
  /** Kept timing that this Revision would replace. */
  timing: Timing | null;
}) {
  const { view, godot } = useDelivery();
  const { clip, picture, animation } = view;
  const last = deliveryName(before);
  const next = revisionName(clip);
  const name = clip.animation;
  const renamed = before.clip.animation !== name;
  const sceneRows = useSceneRows((names) => [names, "Not written · same path"]);
  const nothing = changedFiles(view).length === 0;
  const files = nextFiles(view);
  const stays = timing?.keptChanges === false;
  return (
    <DeliveryFrame
      title="Deliver to Godot"
      summary={`${nothing ? "Both files are already right" : `Only ${name} changes`} · nothing written yet`}
      viewer={
        <DeliveryViewer
          clip={clip}
          playsHint={timing ? "With our timing" : undefined}
          tabs={[
            compareTab(before, clip, {
              name: next,
              after: timing ? "With our timing" : undefined,
            }),
          ]}
        />
      }
      evidence={
        <>
          {timing === null ? (
            <EvidenceTile title="If it stops halfway">
              <p>
                We show which file is still old. You can finish, or go back to{" "}
                {last}. The old files are kept until the end.
              </p>
            </EvidenceTile>
          ) : (
            <TimingChoices timing={timing} />
          )}
          <EvidenceTile title="We cannot see" note="open Godot to check">
            <DashedBox>
              <p>
                <FileText
                  text={`Scenes that load ${animation.name} from code. `}
                />
                {renamed
                  ? `Its path and its ID in Godot stay the same. The animation is now called “${name}”, not “${before.clip.animation}”.`
                  : "Its path, its ID in Godot and its name stay the same."}
              </p>
            </DashedBox>
          </EvidenceTile>
        </>
      }
      ledger={
        <DeliveryLedger
          title="What this delivery writes"
          description="Nothing written yet"
          count={stays ? files : changeText(view)}
          columns={["File", "On disk now", "After this delivery", "Change"]}
          nameWidth={270}
          resultWidth={140}
          rows={[
            nextRow(picture, [
              `${last} · ${cellCount(before.clip)}`,
              `${next} · ${cellCount(clip)}`,
            ]),
            {
              ...nextRow(animation, [
                deliveredAnimation(before),
                `${next} · ${animationText(clip)}`,
              ]),
              ...(stays && { label: "Your choice" }),
            },
            ...sceneRows,
          ]}
        />
      }
      heading={`Redeliver ${name}?`}
      state={
        <>
          <PairWell
            status={`Both exist · last written here as ${last}`}
            tone="warning"
          />
          {timing !== null && (
            <RailNote title={keptTitle} tone="warning">
              Choose which timing stays.
            </RailNote>
          )}
          <GodotOpenNote tone={timing === null ? "warning" : "info"} />
        </>
      }
      list={<DeliveryHistory next />}
      actions={
        <>
          {timing === null ? (
            <Button
              onClick={() => {
                godot.start(view);
              }}
            >
              Redeliver {name}
            </Button>
          ) : (
            <TimingButtons />
          )}
          <CancelButton />
        </>
      }
      note={
        nothing
          ? "Writes no file. It is only kept as a new delivery."
          : `Writes ${files}. No other file is opened for writing.`
      }
    />
  );
}

/** Says which files aren't the ones we wrote. */
function editedWords({ picture, animation }: Edited, view: GodotClipView) {
  // The SpriteFrames first: it is the file people edit in Godot.
  const changed = [
    { name: view.animation.name, state: animation },
    { name: view.picture.name, state: picture },
  ].filter(({ state }) => state !== "same");
  const missing = changed.every(({ state }) => state === "missing");
  const [{ name }] = changed;
  if (changed.length === 2) {
    return {
      changed: changed.length,
      missing,
      file: filePair(view),
      heading: missing ? "Both files are missing" : "Both files changed",
      summary: missing
        ? "Both files are not there any more"
        : "The files are not the ones we wrote",
      note: "2 files are not the ones we wrote",
    };
  }
  return {
    changed: changed.length,
    missing,
    file: name,
    heading: missing ? `${name} is missing` : `${name} was edited`,
    summary: missing
      ? `${name} is not there any more`
      : `${name} is not the file we wrote`,
    note: "1 file is not the one we wrote",
  };
}

/** The delivered frames over the ones that are on disk now. */
function changedTab(
  before: GodotClipDelivery,
  { timing, picture }: Edited,
  missing: boolean
): StripsTab {
  const { clip } = before;
  const { frames, animation } = clip;
  const written: Strip = {
    label: `${animation} as we wrote it`,
    note: `${deliveryName(before)} · ${lengthMs(frames)} ms`,
    clip,
    tone: "muted",
  };
  const tab = {
    name: "What changed",
    layout: "compare",
    largest: 70,
  } as const;
  let hidden: string | undefined;
  if (missing) {
    hidden = "Nothing is left to compare it with.";
  } else if (timing === null) {
    hidden =
      "More than the timing changed, so we can’t show the edit here or carry it over.";
  } else if (picture !== "same") {
    hidden =
      picture === "missing"
        ? "The picture is missing, so we can’t show what is there now."
        : "The picture changed, so we can’t show what is there now.";
  }
  if (timing === null || hidden !== undefined) {
    return {
      ...tab,
      strips: [written],
      children: () => <p className="godot-strip-text">{hidden}</p>,
    };
  }
  const { onDisk } = timing;
  return {
    ...tab,
    strips: [
      written,
      {
        label: `${animation} on disk now`,
        note: `${editNote(frames, onDisk)} · ${lengthMs(onDisk)} ms`,
        clip,
        frames: onDisk,
        edited: retimed(onDisk, frames).map(({ id }) => id),
        tone: "warning",
      },
    ],
  };
}

/** What a delivery would do with the edit. */
function EditedMeaning({ missing }: { missing: boolean }) {
  const { view } = useDelivery();
  const { clip } = view;
  const changed = changedFiles(view);
  const files = changed.length === 1 ? changed[0].name : "Both files";
  return (
    <MeaningTile
      title="What this delivery writes"
      rows={[
        [
          `${files} from ${revisionName(clip)} · ${lengthMs(clip.frames)} ms`,
          missing
            ? `${changed.length === 1 ? "It comes" : "They come"} back under the same ${changed.length === 1 ? "name" : "names"}.`
            : "We keep a copy of an edited file in the GameArtCraft project first.",
        ],
      ]}
    />
  );
}

/** One of our files, as we wrote it and as it is now. */
function checkedRow(
  file: { resPath: string },
  state: GodotClipFileOnDisk,
  { last, wrote, now }: { last: string; wrote: string; now?: string }
): LedgerRow {
  const row = { name: ledgerPath(file) };
  if (state === "same") {
    return { ...row, cells: [wrote, `Same as ${last}`], kind: "same" };
  }
  return state === "missing"
    ? { ...row, cells: [wrote, "Nothing"], kind: "old", label: "Missing" }
    : {
        ...row,
        cells: [wrote, now ?? "Not the file we wrote"],
        kind: "old",
        label: "Edited",
      };
}

export function EditedOutside({ disk }: { disk: Edited }) {
  const { view, godot } = useDelivery();
  const { clip, picture, animation, target } = view;
  const { timing } = disk;
  const kept = timing !== null && disk.animation === "same";
  const before = deliveryOf(view, disk.deliveryId);
  const last = deliveryName(before);
  const { animation: name, frames } = before.clip;
  const { changed, missing, file, heading, summary, note } = editedWords(
    disk,
    view
  );
  const sceneRows = useSceneRows((names) => ["Never written by us", names]);
  const rows = [
    checkedRow(animation, disk.animation, {
      last,
      wrote: `${last} · ${name} ${lengthMs(frames)} ms`,
      now: timing ? `${name} ${lengthMs(timing.onDisk)} ms` : undefined,
    }),
    checkedRow(picture, disk.picture, {
      last,
      wrote: `${last} · ${cellCount(before.clip)}`,
    }),
  ];
  return (
    <DeliveryFrame
      title="Deliver to Godot"
      summary={`${summary}${missing ? "" : ` as ${last}`} · nothing written yet`}
      viewer={
        <DeliveryViewer
          clip={timing ? { ...clip, frames: timing.kept } : clip}
          playsHint={timing ? "With the edited timing" : undefined}
          tabs={[changedTab(before, disk, missing)]}
        />
      }
      evidence={
        timing === null ? (
          <EditedMeaning missing={missing} />
        ) : (
          <TimingChoices timing={timing} />
        )
      }
      ledger={
        <DeliveryLedger
          title="Checked before writing"
          description="Nothing written yet"
          count={note}
          columns={["File", "We wrote", "On disk now", "State"]}
          nameWidth={270}
          resultWidth={140}
          rows={[
            ...rows.filter(({ kind }) => kind === "old"),
            ...rows.filter(({ kind }) => kind !== "old"),
            ...sceneRows,
          ]}
        />
      }
      heading={heading}
      state={
        <>
          <PathWell
            file={file}
            folder={folderPath(target.resFolder)}
            status={
              missing
                ? `Written as ${last} · not there any more`
                : `${changed === 2 ? "Differ" : "Differs"} from ${last} · edited outside this app`
            }
            tone="warning"
          />
          {!missing && (
            <RailNote title="The edit is still there" tone="warning">
              {timing === null || kept
                ? "We keep a copy of the edited file, then write ours."
                : "Choose which timing stays. We keep a copy of the edited file either way."}
            </RailNote>
          )}
          {kept && (
            <RailNote title={keptTitle} tone="warning">
              Choose which timing stays.
            </RailNote>
          )}
          {!(kept && !missing) && <GodotOpenNote tone="info" />}
        </>
      }
      list={<DeliveryHistory next />}
      actions={
        <>
          {timing === null ? (
            <Button
              onClick={() => {
                godot.start(view);
              }}
            >
              Redeliver {clip.animation}
            </Button>
          ) : (
            <TimingButtons />
          )}
          <CancelButton />
        </>
      }
    />
  );
}
