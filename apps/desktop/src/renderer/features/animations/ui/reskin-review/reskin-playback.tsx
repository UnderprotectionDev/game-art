import type { ClipFrame, ClipTrack, OpenedClip } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import type { CSSProperties } from "react";

import { share } from "../../canvas/clip-painter";
import type { ClipClock } from "../../store/clip-clock-store";
import { advanceClock, initialClock } from "../../store/clip-clock-store";
import { clipTimeline, unitDuration } from "../../store/clip-timeline";
import { placedFrame, sharedCanvas } from "../../store/loop-tracks";
import type { SharedCanvas } from "../../store/loop-tracks";
import { usePlaybackTicks } from "../clip-editor/use-clip-clock";
import { ClipTransport } from "../clip-player";

interface ReskinStyle extends CSSProperties {
  "--reskin-canvas-ratio"?: number;
  "--reskin-frame-count"?: number;
}

type View = "side-by-side" | "overlay";

export interface ReviewTrack {
  opened: OpenedClip;
  track: ClipTrack;
  name: string;
  revision?: string;
}

export function useReskinPlayback(source: ReviewTrack, result: ReviewTrack) {
  const duration = Math.max(source.track.lengthMs, result.track.lengthMs);
  const clock = useCreateStore<
    ClipClock & { fps: number | undefined; loop: boolean; view: View }
  >({
    ...initialClock,
    fps: undefined,
    loop: result.track.plays === "loop",
    view: "side-by-side",
  });
  const playing = useSelector(clock, (state) => state.playing);
  const fps = useSelector(clock, (state) => state.fps);
  const loop = useSelector(clock, (state) => state.loop);
  const view = useSelector(clock, (state) => state.view);

  const sourceLine = clipTimeline(source.track.frames);
  const resultLine = clipTimeline(result.track.frames);
  const cellMs = unitDuration(result.track.frames);
  const sourceFrame = useSelector(clock, ({ ms }) => sourceLine.frameAt(ms));
  const resultFrame = useSelector(clock, ({ ms }) => resultLine.frameAt(ms));

  usePlaybackTicks(playing, (elapsed) => {
    clock.setState((state) =>
      advanceClock(
        state,
        fps === undefined ? elapsed : (elapsed * fps * cellMs) / 1000,
        {
          lengthMs: duration,
          loops: loop,
        }
      )
    );
  });

  const seek = (ms: number) => {
    clock.setState((state) => ({ ...state, ms, playing: false }));
  };
  const step = (delta: -1 | 1) => {
    const { ms } = clock.get();
    const times = [
      ...new Set(
        [sourceLine, resultLine].flatMap(({ playing: frames, startOf }) =>
          frames.map(({ id }) => startOf(id))
        )
      ),
    ].toSorted((a, b) => a - b);
    const next =
      delta === 1
        ? times.find((time) => time > ms)
        : times.findLast((time) => time < ms);
    const wrap = delta === -1 ? times.at(-1) : 0;
    seek(next ?? (loop ? (wrap ?? 0) : ms));
  };

  return {
    source: { ...source, line: sourceLine, frame: sourceFrame },
    result: { ...result, line: resultLine, frame: resultFrame },
    controls: {
      duration,
      fps,
      loop,
      playing,
      seek,
      step,
      togglePlaying: () => {
        clock.setState((state) => ({
          ...state,
          playing: !state.playing,
          ms: state.ms >= duration ? 0 : state.ms,
        }));
      },
      setFps: (next: number | undefined) => {
        clock.setState((state) => ({ ...state, fps: next }));
      },
      setLoop: (next: boolean) => {
        clock.setState((state) => ({ ...state, loop: next }));
      },
      view,
      setView: (next: View) => {
        clock.setState((state) => ({ ...state, view: next }));
      },
    },
  };
}

type Playback = ReturnType<typeof useReskinPlayback>;
export type ActiveTrack = Playback["source"];

function StagePicture({
  clip,
  canvas,
  label,
}: {
  clip: ActiveTrack;
  canvas: SharedCanvas;
  label: string;
}) {
  if (clip.frame === undefined) {
    return null;
  }
  const { position } = placedFrame(clip.frame, clip.track, canvas);
  return (
    <img
      alt={label}
      src={clip.opened.pictures[clip.frame.picture]}
      draggable={false}
      style={{
        left: share(position.x, canvas.width),
        top: share(position.y, canvas.height),
        width: share(clip.opened.document.pictureSize, canvas.width),
      }}
    />
  );
}

function FrameStrip({
  clip,
  role,
  duration,
  seek,
}: {
  clip: ActiveTrack;
  role: "Source motion frames" | "Reskin frames";
  duration: number;
  seek: (ms: number) => void;
}) {
  return (
    <div className="reskin-strip">
      <p className="reskin-strip-label">
        <strong>{clip.name}</strong>
        {clip.revision !== undefined && <small>{clip.revision}</small>}
      </p>
      <ol
        className="clip-preview-strip"
        aria-label={role}
        style={{ width: share(clip.line.lengthMs, duration) }}
      >
        {clip.line.playing.map((frame, index) => (
          <li key={frame.id} style={{ flexGrow: frame.durationMs }}>
            <Button
              type="button"
              variant="ghost"
              aria-label={`Frame ${index + 1}`}
              aria-pressed={clip.frame?.id === frame.id}
              onClick={() => {
                seek(clip.line.startOf(frame.id));
              }}
            >
              <span className="clip-frame-tile">
                <img alt="" src={clip.opened.pictures[frame.picture]} />
              </span>
            </Button>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function frameNumber({ frame, line }: ActiveTrack) {
  return frame === undefined ? 0 : line.placeOf(frame.id);
}

export function ReskinPlayback({ source, result, controls }: Playback) {
  const { view, setView, duration, seek } = controls;
  const canvas = sharedCanvas([source.track, result.track]);
  const sourceFrame = frameNumber(source);
  const resultFrame = frameNumber(result);
  const stageStyle: ReskinStyle = {
    "--reskin-canvas-ratio": canvas.width / canvas.height,
  };
  const stripStyle: ReskinStyle = {
    "--reskin-frame-count": Math.max(
      source.line.playing.length,
      result.line.playing.length
    ),
  };
  return (
    <>
      <div className="clip-scene reskin-scene" data-compare={view}>
        <p className="clip-stage-label" data-tone="ready">
          <strong>
            {sourceFrame === resultFrame
              ? `Both on frame ${sourceFrame}`
              : `Source frame ${sourceFrame} · New frame ${resultFrame}`}
          </strong>
        </p>
        <ToggleGroup
          className="reskin-view-toggle"
          aria-label="Compare clips"
          value={[view]}
          onValueChange={([next]) => {
            if (next === "overlay" || next === "side-by-side") {
              setView(next);
            }
          }}
        >
          <ToggleGroupItem value="side-by-side">Side by side</ToggleGroupItem>
          <ToggleGroupItem value="overlay">Overlay</ToggleGroupItem>
        </ToggleGroup>
        <div className="reskin-stage-views" style={stageStyle}>
          {view === "overlay" ? (
            <figure
              className="reskin-stage-picture"
              // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- The overlay is two composited sprite frames.
              role="img"
              aria-label="Overlay of source and reskin frames"
            >
              <StagePicture clip={source} canvas={canvas} label="" />
              <StagePicture clip={result} canvas={canvas} label="" />
            </figure>
          ) : (
            <>
              <figure className="reskin-stage-picture">
                <StagePicture
                  clip={source}
                  canvas={canvas}
                  label={`Source motion frame ${sourceFrame}`}
                />
              </figure>
              <figure className="reskin-stage-picture">
                <StagePicture
                  clip={result}
                  canvas={canvas}
                  label={`Reskin frame ${resultFrame}`}
                />
              </figure>
            </>
          )}
        </div>
        <div className="reskin-stage-names">
          <span>
            Step from <strong>{source.name}</strong>
          </span>
          <span>
            New clip <strong>{result.name}</strong>
          </span>
        </div>
      </div>
      <ClipTransport
        playing={controls.playing}
        cell={resultFrame > 0 ? resultFrame - 1 : undefined}
        count={result.line.playing.length}
        fps={controls.fps}
        loop={controls.loop}
        actions={controls}
      />
      <div className="reskin-frame-strips" style={stripStyle}>
        <div>
          <FrameStrip
            clip={source}
            role="Source motion frames"
            seek={seek}
            duration={duration}
          />
          <FrameStrip
            clip={result}
            role="Reskin frames"
            seek={seek}
            duration={duration}
          />
        </div>
      </div>
    </>
  );
}

export function frameImage(
  { opened }: ReviewTrack,
  frame: ClipFrame | undefined
) {
  return frame && opened.pictures[frame.picture];
}
