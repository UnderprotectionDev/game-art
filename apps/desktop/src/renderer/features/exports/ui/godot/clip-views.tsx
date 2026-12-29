import type { GodotClipContent } from "@gameartcraft/contracts";

import { ClipViewer } from "./clip-viewer";
import type { StripsTab } from "./clip-viewer";
import {
  addedFrames,
  cellCount,
  clipOf,
  framesNote,
  hiddenText,
  lengthMs,
} from "./clip-words";
import { useRevisionLabel } from "./delivery-frame";
import type { Content, Delivery, LeftOnDisk } from "./delivery-kind";
import { FileText } from "./delivery-parts";
import { deliveryName } from "./delivery-words";

export function framesTab(clip: GodotClipContent): StripsTab {
  const { frames, plays, animation } = clip;
  const hidden = hiddenText(clip);
  const order =
    frames.length === 1 ? "1 frame" : `${frames.length} frames in this order`;
  return {
    name: "Frames",
    layout: "single",
    strips: [
      {
        label: animation,
        note: `${order} · ${lengthMs(frames)} ms · ${plays === "loop" ? "loops" : "plays once"}`,
        clip,
      },
    ],
    children: () =>
      hidden !== null && <p className="godot-strip-note">{hidden}</p>,
  };
}

export function ClipContentViewer({ content }: { content: Content }) {
  const clip = clipOf(content);
  return <ClipViewer clip={clip} tabs={[framesTab(clip)]} />;
}

/** The files a delivery replaces over the ones it writes. */
export function compareTab(
  before: Delivery,
  clip: GodotClipContent,
  {
    now = "On disk now",
    after = "After this delivery",
    name,
  }: { now?: string; after?: string; name: string }
): StripsTab {
  const was = clipOf(before.content);
  const changed = framesNote(was, clip);
  return {
    name: "Compare",
    layout: "compare",
    largest: 70,
    strips: [
      {
        label: now,
        note: `${deliveryName(before)} · ${cellCount(was)} · ${lengthMs(was.frames)} ms`,
        clip: was,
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
        added: addedFrames(was, clip),
      },
    ],
  };
}

/** What a SpriteFrames that is still old does with the new picture. */
function MismatchText({
  delivery,
  before,
  cellWidth,
}: {
  delivery: Delivery;
  /** What it reads now, unless it isn't there yet. */
  before?: GodotClipContent;
  cellWidth: number;
}) {
  const { content, resource } = delivery;
  const clip = clipOf(content);
  const now = clip.frames.length;
  const reads = before?.frames.length ?? 0;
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
            <b style={bar(now)}>{resource.name} is not there yet</b>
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
              {resource.name} is old · reads {cellCount(before)}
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

/** What a stopped or unfinished delivery left, in frames. */
export function LeftClipViewer({
  delivery,
  before,
  shown,
  text,
  compare,
  stopped = false,
}: LeftOnDisk) {
  const revision = useRevisionLabel();
  const clip = clipOf(delivery.content);
  const strips = (shown === undefined ? [] : [shown]).map((shot) => {
    const of = clipOf(shot.delivery.content);
    return {
      label: shot.label,
      note: `${cellCount(of)} · ${stopped ? `${lengthMs(of.frames)} ms` : revision(of)}`,
      clip: of,
      tone: shot.delivery === delivery ? ("info" as const) : ("muted" as const),
      times: stopped,
    };
  });
  const was =
    before === undefined || delivery.resource.before === "nothing"
      ? undefined
      : clipOf(before.content);
  return (
    <ClipViewer
      clip={clip}
      playable={false}
      tabs={[
        {
          name: "On disk now",
          layout: "disk",
          largest: stopped ? 78 : undefined,
          strips,
          children: (cellWidth) =>
            text === null ? (
              <MismatchText {...{ delivery, cellWidth }} before={was} />
            ) : (
              <p className="godot-strip-text">
                <FileText text={text} />
              </p>
            ),
        },
        ...(compare && before ? [compareTab(before, clip, compare)] : []),
      ]}
    />
  );
}

/** The delivered frames, and the ones they replaced. */
export function ClipReceiptViewer({
  delivery,
  before,
}: {
  delivery: Delivery;
  before?: Delivery;
}) {
  const revision = useRevisionLabel();
  const clip = clipOf(delivery.content);
  const name = deliveryName(delivery);
  const kept = before && {
    label: `Before ${name}`,
    note: `${deliveryName(before)} · ${revision(before.content)} · kept in GameArtCraft`,
    clip: clipOf(before.content),
    tone: "muted" as const,
  };
  return (
    <ClipViewer
      clip={clip}
      tabs={[
        {
          name: "On disk now",
          layout: "receipt",
          strips: [
            {
              label: clip.animation,
              note: `${name} · ${revision(clip)} · read from ${delivery.pictures[0].resPath}`,
              clip,
              tone: "muted",
            },
            ...(kept ? [{ ...kept, times: false, dim: true }] : []),
          ],
        },
        ...(kept
          ? [{ name: kept.label, layout: "receipt" as const, strips: [kept] }]
          : []),
      ]}
    />
  );
}
