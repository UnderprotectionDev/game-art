import type { ClipPreview } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Switch } from "@gameartcraft/ui/components/switch";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { Pause, Play } from "lucide-react";
import { useId, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";

import { advanceClock } from "../store/clip-clock-store";
import type { ClipClock } from "../store/clip-clock-store";
import { generatedFrameMs } from "../store/clip-timeline";
import { usePlaybackTicks } from "./clip-editor/use-clip-clock";
import { openPoses, poseLabel } from "./clip-frame-state";
import type { PoseState } from "./clip-frame-state";
import { ClipHeader } from "./clip-header";
import type { ClipHeading } from "./clip-header";

export interface ClipStageComparison {
  target: HTMLElement;
  /** The stage stands on the compared pose now. */
  active: boolean;
  checker: boolean;
  toggleChecker: () => void;
}

export function ClipTransport({
  playing = false,
  cell,
  count,
  fps,
  loop,
  actions,
}: {
  playing?: boolean;
  cell?: number;
  count: number;
  /** The speed picked for the preview. Without one the clip keeps its own. */
  fps?: number;
  loop: boolean;
  actions?: {
    togglePlaying: () => void;
    step: (delta: -1 | 1) => void;
    setFps: (fps: number | undefined) => void;
    setLoop: (loop: boolean) => void;
  };
}) {
  const loopId = useId();
  const disabled = actions === undefined;
  return (
    <div className="clip-transport">
      <Button
        type="button"
        variant="secondary"
        size="icon"
        className="clip-play-toggle"
        aria-label={playing ? "Pause clip" : "Play clip"}
        disabled={disabled}
        onClick={actions?.togglePlaying}
      >
        {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
      </Button>
      <fieldset
        className="clip-step-controls"
        aria-label="Step through frames"
        disabled={disabled}
      >
        <Button
          type="button"
          variant="ghost"
          aria-label="Previous playback frame"
          onClick={() => {
            actions?.step(-1);
          }}
        >
          ◀ Prev
        </Button>
        <Button
          type="button"
          variant="ghost"
          aria-label="Next playback frame"
          onClick={() => {
            actions?.step(1);
          }}
        >
          Next ▶
        </Button>
      </fieldset>
      <span className="clip-frame-counter">
        {cell === undefined ? "–" : cell + 1} / {count}
      </span>
      <div className="clip-playback-options">
        <ToggleGroup
          className="clip-speed"
          aria-label="Preview frame rate"
          disabled={disabled}
          value={[fps === undefined ? "own" : String(fps)]}
          onValueChange={([value]) => {
            actions?.setFps(
              value === undefined || value === "own" ? undefined : Number(value)
            );
          }}
        >
          <ToggleGroupItem value="own" title="The clip's own timing">
            Clip
          </ToggleGroupItem>
          {[8, 10, 12].map((rate) => (
            <ToggleGroupItem value={String(rate)} key={rate}>
              {rate}
            </ToggleGroupItem>
          ))}
          <span aria-hidden="true">fps</span>
        </ToggleGroup>
        <div className="clip-loop-toggle">
          <Switch
            id={loopId}
            aria-label="Loop"
            checked={loop}
            disabled={disabled}
            onCheckedChange={actions?.setLoop}
          />
          <label htmlFor={loopId}>Loop</label>
        </div>
      </div>
    </div>
  );
}

type View = "playback" | "checker" | "sheet" | "onion";

const frameMarks: Record<PoseState["kind"], string> = {
  ready: "✓",
  missing: "Missing",
  marked: "Review",
  waiting: "queued",
  drawing: "drawing",
  failed: "failed",
  new: "New",
};

function StageTabs({
  view,
  loops,
  change,
}: {
  view: View;
  loops: boolean;
  change: (view: View) => void;
}) {
  const tabs: { value: View; label: string }[] =
    view === "sheet"
      ? [
          { value: "playback", label: loops ? "Loop" : "Playback" },
          { value: "sheet", label: "Sheet" },
          { value: "onion", label: "Onion" },
        ]
      : [
          { value: "playback", label: "Ground" },
          { value: "checker", label: "Checker" },
          { value: "onion", label: "Onion" },
        ];
  return (
    <fieldset className="clip-stage-tabs" aria-label="Preview view">
      {tabs.map(({ value, label }) => (
        <Button
          key={value}
          type="button"
          variant="ghost"
          size="compact"
          aria-pressed={view === value}
          onClick={() => {
            change(value);
          }}
        >
          {label}
        </Button>
      ))}
    </fieldset>
  );
}

/** One short line on the stage: what plays now and which frame it stands on. */
function stageLabel(
  view: View,
  playing: boolean,
  frame: string,
  state: PoseState | undefined,
  label: string
): [strong: string, rest: string] {
  if (view === "sheet") {
    return ["Source sheet", "unchanged"];
  }
  if (state?.kind === "drawing" || state?.kind === "waiting") {
    return [
      `Redrawing ${label}`,
      `the clip plays with the old ${label} meanwhile`,
    ];
  }
  if (state?.kind === "failed") {
    return [`Old ${label} still playing`, "nothing was replaced"];
  }
  if (state?.kind === "new") {
    return [
      playing ? `Playing with new ${label}′` : `New ${label}′`,
      "waits for your check",
    ];
  }
  return [playing ? "Playing" : "Paused", frame];
}

function framesHelp(state: PoseState | undefined, label: string) {
  if (state?.kind === "drawing" || state?.kind === "waiting") {
    return `${label} is being redrawn · the other frames are locked`;
  }
  if (state?.kind === "failed") {
    return `Redraw failed · the clip still uses the old ${label}`;
  }
  return (
    <>
      ◆ keyframe · <span>orange</span> playing now · <span>blue</span> open on
      the right
    </>
  );
}

function FrameStrip({
  poses,
  playbackCells,
  keyframes,
  states,
  newPoses,
  cell,
  playing,
  inspectorCell,
  inspect,
}: Pick<ClipPreview, "poses" | "playbackCells" | "keyframes"> & {
  states: readonly PoseState[];
  newPoses: readonly (string | undefined)[];
  cell: number;
  playing: boolean;
  inspectorCell?: number;
  inspect: (cell: number) => void;
}) {
  const drawing = states.some(({ kind }) => kind === "drawing");
  return (
    <ol
      className="clip-preview-strip"
      aria-label="Playback frames"
      data-drawing={drawing}
    >
      {playbackCells.map((sourceIndex, index) => {
        const picture = newPoses[sourceIndex] ?? poses[sourceIndex]?.png;
        const kind = states[sourceIndex]?.kind ?? "ready";
        const firstCell = playbackCells.indexOf(sourceIndex) === index;
        return (
          <li
            key={index}
            data-playing={playing && index === cell}
            data-upcoming={index > cell}
            data-state={kind}
          >
            <span className="clip-frame-timing" aria-hidden="true" />
            <Button
              type="button"
              variant="ghost"
              aria-label={
                firstCell
                  ? `Inspect pose ${sourceIndex + 1}`
                  : `Inspect playback frame ${index + 1}`
              }
              aria-pressed={index === inspectorCell}
              onClick={() => {
                inspect(index);
              }}
            >
              <span className="clip-frame-tile">
                {picture !== undefined && <img alt="" src={picture} />}
              </span>
              <span className="clip-frame-caption">
                <span>
                  F{index + 1}
                  {kind === "new" && "′"}
                  {firstCell && keyframes[sourceIndex] && " ◆"}
                </span>
                <span className="clip-frame-mark">{frameMarks[kind]}</span>
              </span>
            </Button>
          </li>
        );
      })}
    </ol>
  );
}

/** Empty rows under the lowest standing pose, so feet meet the ground while a
 * jump keeps its height. */
function groundOffset(poses: ClipPreview["poses"], size: number) {
  const floor = Math.max(...poses.map((pose) => pose?.groundRow ?? 0));
  return floor === 0 ? "0%" : `${((size - 1 - floor) / size) * 100}%`;
}

interface StageStyle extends CSSProperties {
  "--clip-ground": string;
}

function StagePose({
  pose,
  poseIndex,
  kind,
  label,
}: {
  pose: ClipPreview["poses"][number];
  poseIndex: number;
  kind: PoseState["kind"];
  label: string;
}) {
  if (!pose) {
    return (
      <output className="clip-stage-missing">
        Pose {poseIndex + 1} is missing.
      </output>
    );
  }
  return (
    <figure className="clip-preview-pose" data-state={kind}>
      <img alt={`Playback pose ${poseIndex + 1}`} src={pose.png} />
      {kind === "marked" && <figcaption>{label} · Review</figcaption>}
    </figure>
  );
}

function LoopTransition({ poses }: Pick<ClipPreview, "poses">) {
  return (
    <details>
      <summary>Compare loop transition</summary>
      <div className="clip-loop-pair">
        <figure>
          <img alt="Last pose" src={poses.at(-1)?.png} />
          <figcaption>Last pose</figcaption>
        </figure>
        <figure>
          <img alt="First pose" src={poses[0]?.png} />
          <figcaption>First pose</figcaption>
        </figure>
      </div>
    </details>
  );
}

function InspectorOverview({
  inspectCurrent,
  children,
}: {
  inspectCurrent: () => void;
  children: ReactNode;
}) {
  return (
    <>
      <div className="clip-inspector-heading">
        <h3>Frame inspector</h3>
      </div>
      <p className="clip-note">
        Click any frame to stop the clip there and check it.
      </p>
      <Button
        type="button"
        variant="secondary"
        size="compact"
        onClick={inspectCurrent}
      >
        Inspect current frame
      </Button>
      {children}
    </>
  );
}

/** The last different pose before the playhead, as one pose can fill several
 * cells; the loop wraps to the last one. */
function previousPose(
  { poses, playbackCells }: Pick<ClipPreview, "poses" | "playbackCells">,
  cell: number,
  loop: boolean
) {
  const earlier = playbackCells.slice(0, cell);
  const index = (
    loop ? [...playbackCells.slice(cell), ...earlier] : earlier
  ).findLast((pose) => pose !== playbackCells[cell]);
  return index === undefined ? undefined : poses[index];
}

/** The clock counts every playback cell as 100 ms. The preview frame rate only
 * changes how fast it runs, so the frame on screen stays when it changes. */
const cellMs = 100;

/** A clip opened on one pose stands still there. */
function openingClock(
  playbackCells: readonly number[],
  initialPose: number | undefined
): ClipClock {
  if (initialPose !== undefined) {
    return { playing: false, ms: playbackCells.indexOf(initialPose) * cellMs };
  }
  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  return { playing: !still, ms: 0 };
}

export interface InspectorControls {
  comparison: ClipStageComparison | null;
  inspect: (pose: number) => void;
  /** Moves on from a decided pose: to the next open one, or to what the clip
   * is ready for. */
  moveOn: (decided: number) => void;
}

export function ClipPlayer({
  poses,
  size,
  playbackCells,
  plays,
  keyframes,
  states,
  newPoses,
  initialPose,
  heading,
  notices,
  sheet,
  overview,
  renderPausedControls,
}: Pick<
  ClipPreview,
  "poses" | "size" | "playbackCells" | "keyframes" | "plays"
> & {
  states: readonly PoseState[];
  /** Redrawn poses that wait for a decision, by source pose. */
  newPoses: readonly (string | undefined)[];
  initialPose?: number;
  heading: ClipHeading;
  notices?: ReactNode;
  sheet: ReactNode;
  /** The inspector while no frame is open. */
  overview: ReactNode;
  renderPausedControls: (
    pose: number,
    controls: InspectorControls
  ) => ReactNode;
}) {
  const lastCell = playbackCells.length - 1;
  const cellAt = ({ ms }: ClipClock) =>
    Math.min(lastCell, Math.floor(ms / cellMs));
  const clock = useCreateStore<ClipClock>(
    openingClock(playbackCells, initialPose)
  );
  const playing = useSelector(clock, (state) => state.playing);
  const cell = useSelector(clock, cellAt);
  const [view, setView] = useState<View>("playback");
  const [fps, setFps] = useState<number>();
  const [loop, setLoop] = useState(plays === "loop");
  const playingPreview = playing && (view === "playback" || view === "checker");
  // A frame that needs a decision opens by itself while the clip plays. Only an
  // explicit choice changes it, so its unsaved text and approvals stay.
  const [inspectedCell, setInspectedCell] = useState(() => {
    const pose = initialPose ?? openPoses(states)[0];
    if (pose === undefined) {
      return playing ? undefined : cell;
    }
    return playbackCells.indexOf(pose);
  });
  const [comparisonTarget, setComparisonTarget] = useState<HTMLElement | null>(
    null
  );
  const poseIndex = playbackCells[cell] ?? 0;
  const inspectorPose =
    inspectedCell === undefined ? undefined : playbackCells[inspectedCell];
  const inspectedState =
    inspectorPose === undefined ? undefined : states[inspectorPose];
  const inspectedLabel =
    inspectorPose === undefined ? "" : poseLabel(playbackCells, inspectorPose);
  const previous = previousPose({ poses, playbackCells }, cell, loop);
  const [strong, rest] = stageLabel(
    view,
    playingPreview,
    `F${cell + 1}`,
    inspectedState,
    inspectedLabel
  );
  const stageStyle: StageStyle = { "--clip-ground": groundOffset(poses, size) };
  const ready = playbackCells.filter(
    (pose) => states[pose]?.kind === "ready"
  ).length;
  const leaveSheet = () => {
    if (view === "sheet") {
      setView("playback");
    }
  };
  /** Opens the frame the user stops on, unless another one is open. A clip that
   * plays once ends by itself and leaves the whole clip to approve. */
  const stop = () => {
    clock.setState((state) => ({ ...state, playing: false }));
    setInspectedCell((current) => current ?? cellAt(clock.get()));
  };
  const inspector = useRef<HTMLElement>(null);
  const closeInspector = () => {
    setInspectedCell(undefined);
    // The pressed button leaves with the frame.
    inspector.current?.focus({ preventScroll: true });
  };
  const moveOn = (decided: number) => {
    const next = openPoses(states).find((pose) => pose !== decided);
    if (next === undefined) {
      closeInspector();
      return;
    }
    inspect(playbackCells.indexOf(next));
  };
  const inspect = (index: number) => {
    leaveSheet();
    setInspectedCell(index);
    clock.setState(() => ({ playing: false, ms: index * cellMs }));
  };

  usePlaybackTicks(playingPreview, (elapsed) => {
    clock.setState((state) =>
      advanceClock(
        state,
        (elapsed * cellMs) /
          (fps === undefined ? generatedFrameMs : 1000 / fps),
        {
          lengthMs: playbackCells.length * cellMs,
          loops: loop,
        }
      )
    );
  });

  return (
    <div className="clip-layout">
      <div className="clip-main">
        {notices}
        <ClipHeader
          heading={heading}
          state={inspectedState}
          label={inspectedLabel}
          progress={`${ready} of ${playbackCells.length} ready`}
          sheet={{
            open: view === "sheet",
            toggle: () => {
              setView(view === "sheet" ? "playback" : "sheet");
            },
          }}
        />
        <div className="clip-scene" data-view={view} style={stageStyle}>
          {view === "sheet" ? (
            sheet
          ) : (
            <>
              <div className="clip-loop-preview">
                {view === "onion" && previous && (
                  <img
                    className="clip-onion-pose"
                    alt="Previous pose overlay"
                    src={previous.png}
                  />
                )}
                <StagePose
                  pose={poses[poseIndex] ?? null}
                  poseIndex={poseIndex}
                  kind={states[poseIndex]?.kind ?? "ready"}
                  label={poseLabel(playbackCells, poseIndex)}
                />
              </div>
              <div
                className="clip-comparison-target"
                ref={setComparisonTarget}
              />
            </>
          )}
          <p
            className="clip-stage-label"
            data-tone={inspectedState?.kind ?? "ready"}
          >
            <strong>{strong}</strong> <span>{rest}</span>
          </p>
          <StageTabs
            view={view}
            loops={plays === "loop"}
            change={(next) => {
              setView(next);
              if (next === "onion") {
                stop();
              }
            }}
          />
        </div>
        <ClipTransport
          playing={playingPreview}
          cell={cell}
          count={playbackCells.length}
          fps={fps}
          loop={loop}
          actions={{
            setFps,
            setLoop,
            togglePlaying: () => {
              if (view !== "checker") {
                setView("playback");
              }
              if (playingPreview) {
                stop();
              } else {
                clock.setState(({ ms }) => ({
                  playing: true,
                  ms: !loop && cell === lastCell ? 0 : ms,
                }));
              }
            },
            step: (delta) => {
              inspect(
                (cell + delta + playbackCells.length) % playbackCells.length
              );
            },
          }}
        />
        <section className="clip-frames" aria-label="Frames">
          <div className="clip-frames-heading">
            <h3>Frames</h3>
            <p>{framesHelp(inspectedState, inspectedLabel)}</p>
            <p className="clip-frames-count">
              {poses.filter(Boolean).length} source poses ·{" "}
              {playbackCells.length} playback cells
            </p>
          </div>
          <FrameStrip
            poses={poses}
            playbackCells={playbackCells}
            keyframes={keyframes}
            states={states}
            newPoses={newPoses}
            cell={cell}
            playing={playingPreview}
            inspectorCell={inspectedCell}
            inspect={inspect}
          />
        </section>
        {plays === "loop" && <LoopTransition poses={poses} />}
      </div>
      <aside
        ref={inspector}
        tabIndex={-1}
        className="clip-inspector"
        aria-label="Frame inspector"
      >
        {inspectorPose === undefined ? (
          <InspectorOverview
            inspectCurrent={() => {
              inspect(cell);
            }}
          >
            {overview}
          </InspectorOverview>
        ) : (
          <>
            {openPoses(states).length === 0 && (
              <Button
                type="button"
                variant="ghost"
                size="compact"
                className="clip-inspector-back"
                onClick={closeInspector}
              >
                ‹ Whole clip
              </Button>
            )}
            {renderPausedControls(inspectorPose, {
              comparison:
                comparisonTarget === null
                  ? null
                  : {
                      target: comparisonTarget,
                      active: inspectorPose === poseIndex,
                      checker: view === "checker",
                      toggleChecker: () => {
                        setView(view === "checker" ? "playback" : "checker");
                      },
                    },
              inspect: (pose) => {
                inspect(playbackCells.indexOf(pose));
              },
              moveOn,
            })}
          </>
        )}
      </aside>
    </div>
  );
}
