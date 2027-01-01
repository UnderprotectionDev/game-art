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
import { usePreviewStep } from "./use-preview-player";
import type { PreviewPlayer } from "./use-preview-player";

export function PlayerBar({
  player,
  hint,
}: {
  player: PreviewPlayer;
  /** What else the keyboard does here. */
  hint?: ReactNode;
}) {
  const { playing, lead, speed, loop, step, toggle, setSpeed, setLoop } =
    player;
  const place = usePreviewStep(player);
  const loopId = useId();
  const empty = lead === undefined;
  return (
    <div className="character-player">
      <Button
        variant="secondary"
        size="icon"
        className="character-player-toggle"
        aria-label={playing && !empty ? "Pause" : "Play"}
        aria-keyshortcuts="Space"
        disabled={empty}
        onClick={toggle}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d={playing && !empty ? "M8 5v14M16 5v14" : "M7 4v16l13-8z"} />
        </svg>
      </Button>
      <div className="character-player-steps">
        <Button
          variant="ghost"
          aria-label="Previous frame"
          disabled={empty}
          onClick={() => {
            step(-1);
          }}
        >
          <ChevronLeft aria-hidden="true" />
          Prev
        </Button>
        <Button
          variant="ghost"
          aria-label="Next frame"
          disabled={empty}
          onClick={() => {
            step(1);
          }}
        >
          Next
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
      <span className="character-player-place">
        {empty ? "–" : `${place} / ${lead.playing.length}`}
      </span>
      <div className="character-player-options">
        {hint}
        <ToggleGroup
          className="character-stage-choice"
          aria-label="Frames per second"
          value={[speed === undefined ? "own" : String(speed)]}
          onValueChange={([next]: string[]) => {
            setSpeed(previewSpeeds.find((fps) => String(fps) === next));
          }}
        >
          <ToggleGroupItem value="own" title="The clip's own timing">
            Clip
          </ToggleGroupItem>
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
          onCheckedChange={setLoop}
        />
        <label htmlFor={loopId}>Loop</label>
      </div>
    </div>
  );
}
