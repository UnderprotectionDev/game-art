import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { Lock } from "lucide-react";

import { pick, useLook } from "../choices";
import { palettes } from "../colour";
import type { PaletteId } from "../colour";

const order: PaletteId[] = ["academy", "ember", "frost", "moss"];

/** The palette page of Art Direction, at the same proportions as the app. */
export function Colours() {
  const palette = useLook("palette") ?? "academy";
  const { name, colours } = palettes[palette];
  return (
    <div className="surface palette">
      <header>
        <h3>{name}</h3>
        <span className="data">{colours.length} colours</span>
        <span className="locked">
          <Lock aria-hidden="true" size={14} strokeWidth={2.25} />
          Palette lock on
        </span>
      </header>
      <ul aria-label={`Colours of ${name}`} className="swatches" key={palette}>
        {colours.map((colour, index) => (
          <li key={colour}>
            <span style={{ background: colour }} />
            <code>{colour.slice(1).toUpperCase()}</code>
            <code aria-hidden="true">{String(index + 1).padStart(2, "0")}</code>
          </li>
        ))}
      </ul>
      <ToggleGroup
        aria-label="Project palette"
        onValueChange={([next]) => {
          const id = order.find((known) => known === next);
          if (id) {
            pick({ palette: id === "academy" ? null : id });
          }
        }}
        value={[palette]}
      >
        {order.map((id) => (
          <ToggleGroupItem key={id} value={id}>
            {palettes[id].name}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}
