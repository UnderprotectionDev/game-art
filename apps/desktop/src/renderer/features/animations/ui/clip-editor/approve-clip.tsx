import type { ClipFrame, ClipTrack } from "@gameartcraft/contracts";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import type { RefObject } from "react";

import { hasFeet } from "../../store/clip-align";
import { sideDetail } from "../../store/clip-approval";
import { placedFrame, sharedCanvas } from "../../store/loop-tracks";
import type { SharedCanvas } from "../../store/loop-tracks";
import { ApprovePanel } from "./approve-panel";
import { useReviewed } from "./approve-review";
import type { ReviewState, ReviewStore } from "./approve-review";
import {
  useClipEditor,
  useClipPlayback,
  useStageScale,
} from "./clip-editor-env";
import { ClipDot, ClipEditorLayout } from "./clip-editor-shell";
import type { ClipTone } from "./clip-editor-shell";
import { ClipPlaybackBar } from "./clip-playback-bar";
import { ClipCanvas, useStageMeasure } from "./clip-stage";
import { TimelineLanes } from "./timeline-lanes";

import "./approve-clip.css";
import "./timeline-mode.css";

const views = [
  ["before", "Before"],
  ["after", "After"],
  ["split", "Split"],
] as const satisfies readonly (readonly [ReviewState["view"], string])[];

function Side({
  tone,
  name,
  track,
  frame,
  detail,
  shared,
  scale,
}: {
  tone: ClipTone;
  name: string;
  track: ClipTrack;
  frame?: ClipFrame;
  detail: string;
  shared: SharedCanvas;
  scale: number;
}) {
  const { pictures } = useClipEditor();
  return (
    <figure>
      <figcaption>
        <ClipDot tone={tone} />
        <b>{name}</b>
        <span>{detail}</span>
      </figcaption>
      <ClipCanvas
        layers={
          frame === undefined
            ? []
            : [{ frame: placedFrame(frame, track, shared) }]
        }
        canvas={shared}
        pictures={pictures}
        scale={scale}
        label={`${name}, ${detail}`}
      >
        {frame === undefined && (
          <p className="clip-side-empty">Not in this version</p>
        )}
      </ClipCanvas>
    </figure>
  );
}

function ReviewStage({ review }: { review: ReviewStore }) {
  const { document, names, store } = useClipEditor();
  const { base, edit } = document;
  const feet = hasFeet(document);
  const view = useSelector(review, (state) => state.view);
  const { change, frame: id } = useReviewed(review);
  const shared = sharedCanvas([base, edit]);
  const scale = useStageScale(shared);
  const inBase = base.frames.find((frame) => frame.id === id);
  const inEdit = edit.frames.find((frame) => frame.id === id);
  const ground =
    base.groundY === edit.groundY
      ? `y ${edit.groundY}`
      : `y ${base.groundY} → ${edit.groundY}`;
  return (
    <section
      className="clip-stage"
      aria-label={`${names.base} and the working edit`}
      ref={useStageMeasure(store, view === "split" ? 2 : 1)}
    >
      <div className="clip-stage-view">
        <div className="clip-review-sides">
          {view !== "after" && (
            <Side
              tone={base.revision ? "approved" : "review"}
              name={names.base}
              track={base}
              frame={inBase}
              detail={sideDetail(base, inBase, change, feet)}
              shared={shared}
              scale={scale}
            />
          )}
          {view !== "before" && (
            <Side
              tone="edit"
              name="Working edit"
              track={edit}
              frame={inEdit}
              detail={sideDetail(edit, inEdit, change, feet)}
              shared={shared}
              scale={scale}
            />
          )}
          {feet && (
            <span className="clip-review-ground">
              <span
                className="clip-ground"
                style={{
                  top: `${(shared.root.y / shared.height) * 100}%`,
                }}
              >
                <small>ground · {ground}</small>
              </span>
            </span>
          )}
        </div>
      </div>
      <ToggleGroup
        aria-label="Compared versions"
        className="clip-review-view"
        value={[view]}
        onValueChange={(next: unknown[]) => {
          const picked = views.find(([value]) => value === next[0]);
          if (picked !== undefined) {
            review.setState((state) => ({ ...state, view: picked[0] }));
          }
        }}
      >
        {views.map(([value, label]) => (
          <ToggleGroupItem key={value} value={value}>
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </section>
  );
}

function ReviewNote({ review }: { review: ReviewStore }) {
  const { document, names } = useClipEditor();
  const { playing } = useClipPlayback();
  const { frame: id } = useReviewed(review);
  const has = (track: ClipTrack) =>
    track.frames.some((frame) => frame.id === id);
  let note = `Both sides show F${id}`;
  if (!has(document.edit)) {
    note = `Only ${names.base} has F${id}`;
  } else if (!has(document.base)) {
    note = `Only the working edit has F${id}`;
  }
  return (
    <ClipPlaybackBar note={note} live={!playing} repeat={false}>
      {document.changes.length > 0 && (
        <span className="clip-review-legend">
          <i className="clip-cell-changed" />
          changed since {names.base}
        </span>
      )}
    </ClipPlaybackBar>
  );
}

/** The approval review of the open clip; fills the editor's body while
 * `approving` is set. */
export function ApproveClip({
  surface,
}: {
  surface: RefObject<HTMLElement | null>;
}) {
  const review = useCreateStore<ReviewState>({
    view: "split",
    separate: false,
  });
  return (
    <ClipEditorLayout
      stage={<ReviewStage review={review} />}
      panel={
        <section className="clip-panel" aria-label="Timeline">
          <ReviewNote review={review} />
          <TimelineLanes review />
        </section>
      }
      inspector={<ApprovePanel surface={surface} review={review} />}
    />
  );
}
