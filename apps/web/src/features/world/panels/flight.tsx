import { Button } from "@gameartcraft/ui/components/button";
import { Slider } from "@gameartcraft/ui/components/slider";
import { Switch } from "@gameartcraft/ui/components/switch";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { Pause, Play as PlayIcon } from "lucide-react";
import { useState } from "react";

import { change, play, shown } from "../choices";
import { Owl, usePlumage } from "../owl";
import { clips, lengthOf, speedOf } from "../owl-clips";
import { useShared } from "../state";

const twoDigits = (index: number) => String(index + 1).padStart(2, "0");

/** The clip editor's timeline. */
export function Flight() {
  const { clip, frame: held, speed } = useShared(play, (state) => state);
  const running = useShared(shown, ({ frame }) => frame);
  const plumage = usePlumage();
  const [hasSkin, setHasSkin] = useState(true);
  const [pointed, setPointed] = useState<string | null>(null);
  const length = lengthOf(clip);
  const isPlaying = held === null;
  return (
    <div className="surface timeline">
      <header>
        <Button
          aria-label={isPlaying ? "Hold this frame" : "Play the clip"}
          onClick={() => {
            change({ frame: isPlaying ? Math.max(0, running) : null });
          }}
          size="icon"
          variant="secondary"
        >
          {isPlaying ? <Pause /> : <PlayIcon />}
        </Button>
        <ToggleGroup
          aria-label="Clip"
          className="clip-picker"
          onValueChange={([next]) => {
            const known = clips.find(({ id }) => id === next);
            if (known) {
              // Every clip starts at the pace it was drawn for.
              change({ clip: known.id, frame: null, speed: speedOf(known.id) });
            }
          }}
          value={[clip]}
        >
          {clips.map(({ id, name, pose }) => (
            <ToggleGroupItem
              key={id}
              onBlur={() => {
                setPointed(null);
              }}
              onFocus={() => {
                setPointed(id);
              }}
              onPointerEnter={() => {
                setPointed(id);
              }}
              onPointerLeave={() => {
                setPointed(null);
              }}
              value={id}
            >
              <span className="clip-picture">
                <Owl
                  {...plumage}
                  clip={id}
                  column={pose}
                  isAlive={id === clip || id === pointed}
                  scale={1}
                />
              </span>
              {name}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div className="pace">
          <div className="speed">
            <span className="data">{speed} fps</span>
            <Slider
              aria-label="Frames per second"
              max={18}
              min={2}
              onValueChange={(value) => {
                change({ speed: [value].flat().at(0) ?? speed });
              }}
              value={[speed]}
            />
          </div>
          <label className="skin" htmlFor="onion-skin">
            Onion skin
            <Switch
              checked={hasSkin}
              id="onion-skin"
              onCheckedChange={setHasSkin}
            />
          </label>
        </div>
      </header>
      <div
        className="film"
        data-arrive="roll"
        data-clip={clip}
        data-length={length}
      >
        {Array.from({ length }, (_, index) => (
          <button
            aria-label={`Hold frame ${twoDigits(index)}`}
            aria-pressed={held === index}
            data-running={running === index}
            key={index}
            onClick={() => {
              change({ frame: held === index ? null : index });
            }}
            type="button"
          >
            <code>{twoDigits(index)}</code>
            {hasSkin ? (
              // The frame before, in the app's own onion-skin red.
              <Owl
                {...plumage}
                className="ghost"
                clip={clip}
                column={(index + length - 1) % length}
                scale={2}
                tint="#ff6f61"
              />
            ) : null}
            <Owl {...plumage} clip={clip} column={index} scale={2} />
          </button>
        ))}
      </div>
    </div>
  );
}
