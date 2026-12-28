import type { GodotClipView } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";

import { useClip } from "./clip-env";
import { FirstClipEvidence } from "./clip-evidence";
import { ClipViewer } from "./clip-viewer";
import type { StripsTab } from "./clip-viewer";
import { ClipContentViewer, compareTab } from "./clip-views";
import {
  animationText,
  cellCount,
  clipOf,
  editNote,
  frameNames,
  lengthMs,
  retimed,
  timingText,
} from "./clip-words";
import { useDelivery } from "./delivery-env";
import { MeaningTile } from "./delivery-evidence";
import {
  deliveredResource,
  DeliveryFrame,
  DeliveryHistory,
  FromFact,
  GodotOpenNote,
  PairWell,
  useSceneRows,
} from "./delivery-frame";
import type { Delivery, DeliveryView } from "./delivery-kind";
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
  changedFiles,
  changeText,
  deliveryName,
  filePair,
  folderPath,
  ledgerPath,
  revisionName,
} from "./delivery-words";
import type { Strip } from "./frame-strip";

type Edited = Extract<GodotClipView["disk"], { kind: "edited" }>;
type Timing = NonNullable<Edited["timing"]>;

function CancelButton() {
  const { onBack } = useDelivery().place;
  return (
    <Button variant="secondary" onClick={onBack}>
      Cancel
    </Button>
  );
}

export function FirstDelivery() {
  const { view, name, deliver, kind } = useDelivery();
  const { content, picture, resource, scenes } = view;
  const clip = clipOf(content);
  const words = kind.words(content);
  const sceneRows = useSceneRows((names) => ["Not written", names]);
  const left =
    clip.hidden.length === 0 ? "" : ` · ${frameNames(clip.hidden)} left out`;
  return (
    <DeliveryFrame
      title="Deliver to Godot"
      summary="First delivery · 2 linked files · nothing written yet"
      viewer={<ClipContentViewer content={content} />}
      evidence={<FirstClipEvidence content={content} />}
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
              cells: ["Nothing", `${words.picture}${left}`],
              kind: "new",
            },
            {
              name: ledgerPath(resource),
              cells: ["Nothing", words.resourceNew],
              kind: "new",
            },
            ...(scenes.names.length === 0
              ? [
                  {
                    name: kind.scene,
                    cells: ["Not linked yet", "You link it in Godot"],
                    kind: "unseen",
                    quiet: true,
                  } as const,
                ]
              : sceneRows),
          ]}
        />
      }
      heading={`Deliver ${name}`}
      state={
        <>
          <PairWell status="Nothing with these names yet" tone="success" />
          <FromFact content={content} />
        </>
      }
      actions={
        <>
          <Button onClick={deliver}>Deliver 2 files</Button>
          <CancelButton />
        </>
      }
      note="Both files are read back before we call it delivered."
    />
  );
}

/** Timing from Godot beside the asked Revision's own. */
function TimingChoices({ timing: { kept } }: { timing: Timing }) {
  const { clip } = useClip().view;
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
  const { deliver } = useClip();
  return (
    <>
      <Button
        onClick={() => {
          deliver("godot");
        }}
      >
        Deliver, keep edited timing
      </Button>
      <Button
        variant="secondary"
        onClick={() => {
          deliver("clip");
        }}
      >
        Deliver with our timing
      </Button>
    </>
  );
}

/** What a delivery does to one file that is still as we left it. */
function nextRow(
  file: DeliveryView["picture"],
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
  before: Delivery;
  /** Kept timing that this Revision would replace. */
  timing: Timing | null;
}) {
  const { view, deliver, nextFiles: files, kind } = useDelivery();
  const { content, picture, resource } = view;
  const clip = clipOf(content);
  const was = clipOf(before.content);
  const last = deliveryName(before);
  const next = revisionName(clip);
  const name = clip.animation;
  const renamed = was.animation !== name;
  const sceneRows = useSceneRows((names) => [names, "Not written · same path"]);
  const nothing = changedFiles(view).length === 0;
  const stays = timing?.keptChanges === false;
  return (
    <DeliveryFrame
      title="Deliver to Godot"
      summary={`${nothing ? "Both files are already right" : `Only ${name} changes`} · nothing written yet`}
      viewer={
        <ClipViewer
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
                  text={`Scenes that load ${resource.name} from code. `}
                />
                {renamed
                  ? `Its path and its ID in Godot stay the same. The animation is now called “${name}”, not “${was.animation}”.`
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
              `${last} · ${cellCount(was)}`,
              `${next} · ${cellCount(clip)}`,
            ]),
            {
              ...nextRow(resource, [
                deliveredResource(kind, before),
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
            <Button onClick={deliver}>Redeliver {name}</Button>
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
function editedWords({ picture, animation }: Edited, view: DeliveryView) {
  // The SpriteFrames first: it is the file people edit in Godot.
  const changed = [
    { name: view.resource.name, state: animation },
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
  before: Delivery,
  { timing, picture }: Edited,
  missing: boolean
): StripsTab {
  const clip = clipOf(before.content);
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
  const clip = clipOf(view.content);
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
  state: Edited["picture"],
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

export function EditedOutside({
  before,
  disk,
}: {
  before: Delivery;
  disk: Edited;
}) {
  const { view, deliver } = useDelivery();
  const { content, picture, resource, target } = view;
  const clip = clipOf(content);
  const { timing } = disk;
  const kept = timing !== null && disk.animation === "same";
  const last = deliveryName(before);
  const was = clipOf(before.content);
  const { animation: name, frames } = was;
  const { changed, missing, file, heading, summary, note } = editedWords(
    disk,
    view
  );
  const sceneRows = useSceneRows((names) => ["Never written by us", names]);
  const rows = [
    checkedRow(resource, disk.animation, {
      last,
      wrote: `${last} · ${name} ${lengthMs(frames)} ms`,
      now: timing ? `${name} ${lengthMs(timing.onDisk)} ms` : undefined,
    }),
    checkedRow(picture, disk.picture, {
      last,
      wrote: `${last} · ${cellCount(was)}`,
    }),
  ];
  return (
    <DeliveryFrame
      title="Deliver to Godot"
      summary={`${summary}${missing ? "" : ` as ${last}`} · nothing written yet`}
      viewer={
        <ClipViewer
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
            <Button onClick={deliver}>Redeliver {clip.animation}</Button>
          ) : (
            <TimingButtons />
          )}
          <CancelButton />
        </>
      }
    />
  );
}
