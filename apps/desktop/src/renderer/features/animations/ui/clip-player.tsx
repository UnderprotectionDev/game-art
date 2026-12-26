import type { ClipPreview } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";

export function ClipPlayer({
  poses,
  playbackCells,
  keyframes,
  initialPose,
  renderPausedControls,
}: Pick<ClipPreview, "poses" | "playbackCells" | "keyframes"> & {
  initialPose?: number;
  renderPausedControls?: (poseIndex: number) => ReactNode;
}) {
  const [playing, setPlaying] = useState(
    () =>
      initialPose === undefined &&
      !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
  const [cell, setCell] = useState(() =>
    initialPose === undefined ? 0 : playbackCells.indexOf(initialPose)
  );
  const poseIndex = playbackCells[cell] ?? 0;
  const pose = poses[poseIndex];

  useEffect(() => {
    const timer = playing
      ? window.setInterval(() => {
          setCell((previous) => (previous + 1) % playbackCells.length);
        }, 100)
      : undefined;
    return () => {
      window.clearInterval(timer);
    };
  }, [playing, playbackCells.length]);

  return (
    <>
      <p>
        {poses.filter(Boolean).length} source poses · {playbackCells.length}{" "}
        playback cells
      </p>
      {pose ? (
        <figure className="clip-preview-pose">
          <img alt={`Playback pose ${poseIndex + 1}`} src={pose.png} />
          <figcaption>64 × 64 px · Ground row {pose.groundRow}</figcaption>
        </figure>
      ) : (
        <output>Pose {poseIndex + 1} is missing.</output>
      )}
      <Button
        type="button"
        variant="secondary"
        onClick={() => {
          setPlaying(!playing);
        }}
      >
        {playing ? "Pause clip" : "Play clip"}
      </Button>
      <ol className="clip-preview-strip" aria-label="Source poses">
        {poses.map((frame, index) => (
          <li key={index}>
            <Button
              type="button"
              variant="secondary"
              aria-label={`Inspect pose ${index + 1}`}
              aria-pressed={index === poseIndex}
              onClick={() => {
                setPlaying(false);
                setCell(playbackCells.indexOf(index));
              }}
            >
              {frame && <img alt="" src={frame.png} />}
              {!frame && <span>Missing </span>}
              {index + 1}
              {keyframes[index] && (
                <span className="clip-keyframe-marker" aria-label="Keyframe">
                  ◆
                </span>
              )}
            </Button>
          </li>
        ))}
      </ol>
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
      {!playing && renderPausedControls?.(poseIndex)}
    </>
  );
}
