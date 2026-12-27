import type {
  GodotClipDelivery,
  GodotClipDeliveryFile,
  GodotClipView,
} from "@gameartcraft/contracts";
import { godotClipErrors } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";

import { replacedBy, useDelivery } from "./delivery-env";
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
  PathWell,
  RailNote,
} from "./delivery-parts";
import type { LedgerRow } from "./delivery-parts";
import { DeliveryViewer } from "./delivery-viewer";
import type { StripsTab } from "./delivery-viewer";
import {
  atText,
  cellCount,
  count,
  deliveryName,
  folderPath,
  ledgerPath,
  lengthMs,
  pictureText,
  writtenFiles,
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

/** What an unfinished delivery left on the disk, in pictures. */
function useUnfinishedTab(
  delivery: GodotClipDelivery,
  before: GodotClipDelivery | undefined
): StripsTab {
  const revision = useRevisionLabel();
  const { picture } = delivery;
  const isNew = picture.state === "written";
  const shown = isNew ? delivery : before;
  const text = {
    0: `Nothing was written.${before ? " Both files still match." : ""}`,
    2: "Both files are new. Finish the delivery to get its receipt.",
  }[writtenFiles(delivery)];
  return {
    name: "On disk now",
    layout: "disk",
    strips:
      shown === undefined
        ? []
        : [
            {
              label: isNew
                ? `${picture.name} is new`
                : `${picture.name} is still ${deliveryName(shown)}`,
              note: `${cellCount(shown.clip)} · ${revision(shown.clip)}`,
              clip: shown.clip,
              tone: isNew ? "info" : "muted",
              times: false,
            },
          ],
    children: (cellWidth) =>
      text === undefined ? (
        <MismatchText {...{ delivery, before, cellWidth }} />
      ) : (
        <p className="godot-strip-text">{text}</p>
      ),
  };
}

/** What going back does to the files. */
function goingBackText(
  delivery: GodotClipDelivery,
  before: GodotClipDelivery | undefined
) {
  const done = writtenFiles(delivery);
  if (done === 0) {
    return "Ends this delivery. The files stay as they are.";
  }
  const names = done === 2 ? "files" : delivery.picture.name;
  return before
    ? `Puts the old ${names} back. Both files will be old. Changes you made in Godot stay as they are.`
    : `Removes the new ${names} again. Changes you made in Godot stay as they are.`;
}

function UntilThen({
  delivery: { clip, animation },
  before,
  mixed,
}: {
  delivery: GodotClipDelivery;
  before?: GodotClipDelivery;
  /** One file is new and the other isn't. */
  mixed: boolean;
}) {
  let wrong = `${clip.animation} would look wrong`;
  if (before === undefined) {
    wrong = `${animation.name} is not there yet`;
  }
  return (
    <EvidenceTile title="Until then">
      {mixed ? (
        <p data-tone="warning">
          Stay out of Godot if you can. It reads changed files when you switch
          to its window, and {wrong}.
        </p>
      ) : (
        <p>The two files match, so nothing looks wrong in Godot.</p>
      )}
    </EvidenceTile>
  );
}

/** Started, not finished, and nobody is moving it on. */
export function Unfinished({ delivery }: { delivery: GodotClipDelivery }) {
  const { view, godot } = useDelivery();
  const { clip, picture, animation, failure, updatedAt, deliveryId } = delivery;
  const before = replacedBy(view, delivery);
  const name = deliveryName(delivery);
  const last = before && deliveryName(before);
  const done = writtenFiles(delivery);
  const mixed = done === 1;
  const waiting = [picture, animation].filter(
    ({ state }) => state !== "written"
  );
  const busy = godot.deliver.isPending;
  const row = (
    file: GodotClipDeliveryFile,
    text: (of: GodotClipDelivery) => string
  ): LedgerRow => {
    const expected = text(delivery);
    if (file.state === "written") {
      return {
        name: ledgerPath(file),
        cells: [expected, expected],
        kind: "pass",
        label: "New",
      };
    }
    return {
      name: ledgerPath(file),
      cells: [expected, before ? text(before) : "Nothing"],
      kind: "old",
      label: before ? "Still old" : "Not written",
    };
  };
  const rows = [
    row(picture, (of) => `${deliveryName(of)} · ${pictureText(of.clip)}`),
    row(animation, deliveredAnimation),
  ];
  const sceneRows = useSceneRows((names) => ["Not written", names]);
  const diskTab = useUnfinishedTab(delivery, before);
  const file = waiting[0] ?? animation;
  const old = before
    ? "the old content is still there"
    : "nothing is there yet";
  const readBack = failure === "READ_BACK_FAILED";
  const target =
    waiting.length === 1 ? file.name : `${waiting.length || 2} files`;
  const backName = last === undefined ? "Go back" : `Go back to ${last}`;
  return (
    <DeliveryFrame
      title="Delivery not finished"
      summary={`${done} of 2 files ${mixed ? "is" : "are"} new · stopped ${atText(updatedAt)}`}
      viewer={
        <DeliveryViewer
          clip={clip}
          playable={false}
          tabs={[
            diskTab,
            ...(before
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
            title="Two ways out"
            rows={[
              [
                "Finish the delivery",
                `Writes ${target}. Both files will be new.`,
              ],
              [backName, goingBackText(delivery, before)],
            ]}
          />
          <UntilThen {...{ delivery, before, mixed }} />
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
          count={`${done} new · ${waiting.length} ${before ? "still old" : "not written"}`}
          stopped
          columns={["File", "Should be", "On disk now", "State"]}
          nameWidth={270}
          rows={[
            ...rows.filter(({ kind }) => kind === "old"),
            ...rows.filter(({ kind }) => kind !== "old"),
            ...sceneRows,
          ]}
        />
      }
      heading={`No receipt for ${name}`}
      state={
        <>
          <PathWell
            file={file.name}
            folder={folderPath(delivery.resFolder)}
            status={
              readBack
                ? `Read back ${atText(updatedAt)} · ${old}`
                : `Not written · ${old}`
            }
            tone="danger"
          />
          {failure !== null && !readBack && !godot.deliver.isError && (
            <RailNote tone="danger" title={`${file.name} wasn’t written`}>
              {godotClipErrors[failure].message}
            </RailNote>
          )}
        </>
      }
      list={<DeliveryHistory />}
      actions={
        <>
          <Button
            disabled={busy}
            focusableWhenDisabled
            onClick={() => {
              godot.finish(deliveryId);
            }}
          >
            Finish: write {target}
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

/** The newest delivery of this Revision was put back. */
export function Stopped({
  delivery,
  disk,
}: {
  delivery: GodotClipDelivery;
  disk: Exclude<GodotClipView["disk"], { kind: "open" | "edited" }>;
}) {
  const { view, place, godot } = useDelivery();
  const { onBack } = place;
  const { clip, picture, animation, updatedAt } = delivery;
  const before = replacedBy(view, delivery);
  const name = deliveryName(delivery);
  const last = before && deliveryName(before);
  const restored = [picture, animation].filter(
    ({ state }) => state === "restored"
  );
  const row = (
    file: GodotClipDeliveryFile,
    text: (of: GodotClipDelivery) => string
  ): LedgerRow => {
    const content = before ? text(before) : "Nothing";
    return {
      name: ledgerPath(file),
      cells: [content, content],
      ...(file.state === "restored"
        ? { kind: "pass", label: before ? "Put back" : "Removed" }
        : { kind: "same", label: "Left alone", quiet: true }),
    };
  };
  const story = ({ state }: GodotClipDeliveryFile) => {
    if (state !== "restored") {
      return "Was not touched.";
    }
    return last === undefined
      ? "Was written, then removed again."
      : `Was written, then put back to ${last}.`;
  };
  const sceneRows = useSceneRows((names) => [names, "Not written"]);
  let told = "Nothing was written yet when you stopped.";
  if (restored.length > 0) {
    told =
      last === undefined
        ? "The new picture was already written when you stopped, so we removed it again."
        : `The new picture was already written when you stopped, so we put the ${last} picture back. Both files match again.`;
  }
  return (
    <DeliveryFrame
      title="Delivery stopped"
      summary={`You stopped it ${atText(updatedAt)} · files are as they were before`}
      viewer={
        <DeliveryViewer
          clip={clip}
          playable={false}
          tabs={[
            {
              name: "On disk now",
              layout: "disk",
              largest: 78,
              strips: before
                ? [
                    {
                      label:
                        picture.state === "restored"
                          ? `${picture.name} is back to ${last}`
                          : `${picture.name} is still ${last}`,
                      note: `${cellCount(before.clip)} · ${lengthMs(before.clip.frames)} ms`,
                      clip: before.clip,
                      tone: "muted",
                    },
                  ]
                : [],
              children: () => <p className="godot-strip-text">{told}</p>,
            },
            ...(before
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
              [picture.name, story(picture)],
              [animation.name, story(animation)],
            ]}
          />
          <EvidenceTile title="If Godot is open">
            <p>
              {restored.length > 0
                ? `If Godot was open, it may have picked up the new picture. Switch to its window once so it ${before ? "reads the old one again" : "sees that it is gone"}.`
                : "Godot has nothing new to read."}
            </p>
          </EvidenceTile>
        </>
      }
      ledger={
        <DeliveryLedger
          title="Files after stopping"
          description={`Read back from disk ${atText(updatedAt)}`}
          count={last === undefined ? "0 new" : `0 new · 2 same as ${last}`}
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
          status={`Read back ${atText(updatedAt)} · ${last === undefined ? "nothing is left" : `same as ${last}`}`}
          tone="success"
        />
      }
      list={<DeliveryHistory />}
      actions={
        <>
          <Button
            onClick={() => {
              godot.start(disk.kind === "new" ? null : disk.deliveryId);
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
