import { Button } from "@gameartcraft/ui/components/button";
import { Slider } from "@gameartcraft/ui/components/slider";
import { Switch } from "@gameartcraft/ui/components/switch";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { Pause, Play as PlayIcon } from "lucide-react";
import { useMemo, useState } from "react";

import { change, play, shown, useLook } from "../choices";
import type { Clip } from "../choices";
import { owlColours } from "../colour";
import { Sprite } from "../sprite";
import { useShared } from "../state";

const clips: { id: Clip; name: string }[] = [
  { id: "fly", name: "Fly" },
  { id: "carry", name: "Carry" },
  { id: "rest", name: "Rest" },
];

/** The clip editor's timeline, as wide as the screen. */
export function Flight() {
  const { clip, frame: held, speed } = useShared(play, (state) => state);
  const running = useShared(shown, ({ frame }) => frame);
  const feather = useLook("feather");
  const bag = useLook("bag");
  const owl = useLook("owl");
  const [hasSkin, setHasSkin] = useState(true);
  const recolour = useMemo(
    () => owlColours(owl, feather, bag),
    [owl, feather, bag]
  );
  const length = clip === "rest" ? 4 : 8;
  const isCarrying = clip === "carry" && owl === 0;
  const rows = { fly: owl * 2 + 1, carry: isCarrying ? 8 : owl * 2 + 1 };
  const row = clip === "rest" ? owl * 2 : rows[clip];
  const isPlaying = held === null;
  return (
    <div className="surface timeline">
      <header>
        <Button
          aria-label={isPlaying ? "Hold this frame" : "Play the clip"}
          onClick={() => {
            change({ frame: isPlaying ? running : null });
          }}
          size="icon"
          variant="secondary"
        >
          {isPlaying ? <Pause /> : <PlayIcon />}
        </Button>
        <ToggleGroup
          aria-label="Clip"
          onValueChange={([next]) => {
            const known = clips.find(({ id }) => id === next);
            if (known) {
              change({ clip: known.id, frame: null });
            }
          }}
          value={[clip]}
        >
          {clips.map(({ id, name }) => (
            <ToggleGroupItem key={id} value={id}>
              {name}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div className="speed">
          <span className="data">{speed} fps</span>
          <Slider
            aria-label="Frames per second"
            max={18}
            min={2}
            onValueChange={(value) => {
              change({ speed: [value].flat().at(0) ?? 10 });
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
      </header>
      <div className="film" data-arrive="roll" data-length={length}>
        {Array.from({ length }, (_, index) => (
          <button
            aria-label={`Hold frame ${String(index + 1).padStart(2, "0")}`}
            aria-pressed={held === index}
            data-running={running === index}
            key={index}
            onClick={() => {
              change({ frame: held === index ? null : index });
            }}
            type="button"
          >
            <code>{String(index + 1).padStart(2, "0")}</code>
            {hasSkin ? (
              <Sprite
                cell={64}
                className="ghost"
                column={(index + length - 1) % length}
                row={row}
                scale={2}
                sheet="owls"
              />
            ) : null}
            <Sprite
              cell={64}
              column={index}
              recolour={recolour}
              row={row}
              scale={2}
              sheet="owls"
            />
          </button>
        ))}
      </div>
    </div>
  );
}
