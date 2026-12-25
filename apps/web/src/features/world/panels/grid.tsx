import { Slider } from "@gameartcraft/ui/components/slider";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";

import { useLook } from "../choices";
import { COLOURS, glass, PANES, settled } from "../ridge-state";
import { useShared } from "../state";

const mix = (from: number, to: number, share: number) =>
  Math.round(from + (to - from) * share);

/** Counts what the wiped glass has already put in order. */
export function Grid() {
  const owl = useLook("owl");
  const { pane, share } = useShared(glass, (state) => state);
  const done = useShared(settled, (state) => state);
  const [raw, clean] = COLOURS[owl] ?? COLOURS[0];
  const size = mix(1254, 64, done);
  const rows = [
    { name: "Colours", value: mix(raw, clean, done).toLocaleString("en-US") },
    { name: "Size", value: `${size} × ${size}` },
    { name: "Backdrop", value: `${mix(100, 0, done)}%` },
  ];
  return (
    <div className="surface frost">
      <ToggleGroup
        aria-label="Picture"
        onValueChange={([next]) => {
          const known = PANES.find((name) => name === next);
          if (known) {
            glass.setState(() => ({ pane: known, share: null }));
          }
        }}
        value={[pane]}
      >
        {PANES.map((name) => (
          <ToggleGroupItem key={name} value={name}>
            {name}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <dl style={{ ["--done" as string]: done }}>
        {rows.map(({ name, value }) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <Slider
        aria-label="Wipe the glass"
        disabled={pane !== "Wipe"}
        max={100}
        min={0}
        onValueChange={(value) => {
          glass.setState(() => ({
            pane: "Wipe",
            share: ([value].flat().at(0) ?? 0) / 100,
          }));
        }}
        value={[Math.round((share ?? done) * 100)]}
      />
    </div>
  );
}
