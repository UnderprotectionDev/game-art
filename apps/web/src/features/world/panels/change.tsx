import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { MoveRight, Sparkles } from "lucide-react";
import { useMemo } from "react";

import { pick, useLook } from "../choices";
import { ACCENTS, featherMap, owlColours } from "../colour";
import { Sprite } from "../sprite";

const hues = [
  { name: "Tawny", hue: null },
  { name: "Violet", hue: 268 },
  { name: "Teal", hue: 188 },
  { name: "Rose", hue: 350 },
  { name: "Moss", hue: 96 },
];
const edits = [
  { colour: "red", hue: 356 },
  { colour: "green", hue: 138 },
];

/** Colour variant above, prompt edit below: two tools, one owl. */
export function Change() {
  const feather = useLook("feather");
  const bag = useLook("bag");
  const owl = useLook("owl");
  const ramp = useMemo(() => featherMap(owl, feather), [owl, feather]);
  const recolour = useMemo(
    () => owlColours(owl, feather, bag),
    [owl, feather, bag]
  );
  const current = hues.find(({ hue }) => hue === feather)?.name ?? "Tawny";
  return (
    <div className="surface variant">
      <div className="variant-map">
        <h3>Colour variant</h3>
        <ol>
          {ramp.map(({ from, to }) => (
            <li key={from}>
              <i style={{ background: from }} />
              <code>{from.slice(1).toUpperCase()}</code>
              <MoveRight aria-hidden="true" size={14} />
              <i style={{ background: to }} />
              <code>{to.slice(1).toUpperCase()}</code>
            </li>
          ))}
        </ol>
      </div>
      <div className="variant-view checker">
        <Sprite
          cell={64}
          recolour={recolour}
          row={owl * 2}
          scale={3}
          sheet="owls"
        />
      </div>
      <ToggleGroup
        aria-label="Feather colour"
        onValueChange={([next]) => {
          const known = hues.find(({ name }) => name === next);
          if (known) {
            pick({ feather: known.hue });
          }
        }}
        value={[current]}
      >
        {hues.map(({ name }) => (
          <ToggleGroupItem key={name} value={name}>
            {name}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <div className="wish">
        <h3>
          <Sparkles aria-hidden="true" size={16} />
          AI edit
        </h3>
        <div>
          {edits.map(({ colour, hue }) => (
            <button
              aria-pressed={bag === hue}
              key={colour}
              onClick={() => {
                pick({ bag: hue });
              }}
              type="button"
            >
              Make the {ACCENTS[owl]} {colour}
            </button>
          ))}
          {bag === null ? null : (
            <button
              onClick={() => {
                pick({ bag: null });
              }}
              type="button"
            >
              Undo the edit
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
