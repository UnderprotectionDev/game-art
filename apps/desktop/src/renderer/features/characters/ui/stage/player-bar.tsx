import { Button } from "@gameartcraft/ui/components/button";
import { Switch } from "@gameartcraft/ui/components/switch";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useId } from "react";
import type { ReactNode } from "react";

import { previewSpeeds } from "../../store/preview-speed";
import type { PreviewSpeed } from "../../store/preview-speed";

export function PlayerBar({
  playing,
  onToggle,
  onStep,
  place,
  count,
  speed,
  onSpeed,
  loop,
  onLoop,
  hint,
}: {
  playing: boolean;
  onToggle: () => void;
  onStep: (by: 1 | -1) => void;
  /** 1-based place of the frame on the stage. */
  place: number;
  count: number;
  speed: PreviewSpeed | undefined;
  /** Nothing when the chosen speed was let go. */
  onSpeed: (speed: PreviewSpeed | undefined) => void;
  loop: boolean;
  onLoop: (loop: boolean) => void;
  /** What else the keyboard does here. */
  hint?: ReactNode;
}) {
  const loopId = useId();
  return (
    <div className="character-player">
      <Button
        variant="secondary"
        size="icon"
        className="character-player-toggle"
        aria-label={playing ? "Pause" : "Play"}
        aria-keyshortcuts="Space"
        onClick={onToggle}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d={playing ? "M8 5v14M16 5v14" : "M7 4v16l13-8z"} />
        </svg>
      </Button>
      <div className="character-player-steps">
        <Button
          variant="ghost"
          aria-label="Previous frame"
          onClick={() => {
            onStep(-1);
          }}
        >
          <ChevronLeft aria-hidden="true" />
          Prev
        </Button>
        <Button
          variant="ghost"
          aria-label="Next frame"
          onClick={() => {
            onStep(1);
          }}
        >
          Next
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
      <span className="character-player-place">
        {place} / {count}
      </span>
      <div className="character-player-options">
        {hint}
        <ToggleGroup
          className="character-stage-choice"
          aria-label="Frames per second"
          value={speed === undefined ? [] : [String(speed)]}
          onValueChange={([next]: string[]) => {
            onSpeed(previewSpeeds.find((fps) => String(fps) === next));
          }}
        >
          {previewSpeeds.map((fps) => (
            <ToggleGroupItem key={fps} value={String(fps)}>
              {fps}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <span className="character-player-unit" aria-hidden="true">
          fps
        </span>
        <Switch
          id={loopId}
          aria-label="Loop"
          checked={loop}
          onCheckedChange={onLoop}
        />
        <label htmlFor={loopId}>Loop</label>
      </div>
    </div>
  );
}
