import { Button } from "@gameartcraft/ui/components/button";
import { Slider } from "@gameartcraft/ui/components/slider";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { Check, Eye, EyeOff } from "lucide-react";
import { useState } from "react";

import { change, pick, play, useLook } from "../choices";
import type { SkinId } from "../choices";
import { Chrome } from "../frame";
import { parts, point } from "../hud";
import { useShared } from "../state";

const skins: { id: SkinId; name: string }[] = [
  { id: "brass", name: "Brass" },
  { id: "silver", name: "Silver" },
  { id: "jade", name: "Jade" },
];
const states = ["Ready", "Waiting", "Unavailable"];

/** The parts of the kit; the page itself wears them. */
export function Hud() {
  const hasKit = useLook("kit");
  const skin = useShared(play, (state) => state.skin);
  const [width, setWidth] = useState(0);
  return (
    <div className="surface kit">
      <header>
        <h3>Interface kit</h3>
        <output className="data">
          {hasKit ? parts.length : 0} of {parts.length} approved
        </output>
      </header>
      <details>
        <summary>Inspect the eight parts</summary>
        <ul className="parts">
          {parts.map(({ id, name, size }) => (
            <li key={id}>
              <button
                disabled={!hasKit}
                onBlur={() => {
                  point(null);
                }}
                onClick={() => {
                  point(id);
                }}
                onFocus={() => {
                  point(id);
                }}
                onPointerEnter={() => {
                  point(id);
                }}
                onPointerLeave={() => {
                  point(null);
                }}
                type="button"
              >
                <Check aria-hidden="true" size={13} strokeWidth={3.5} />
                {name}
                <code>{size}</code>
              </button>
            </li>
          ))}
        </ul>
      </details>
      <ul className="states">
        {states.map((state) => (
          <li data-state={state} key={state}>
            <span>
              <Chrome part="slot" />
              <img
                alt=""
                height={56}
                src="/art/world/hud/icon-briar.webp"
                width={56}
              />
            </span>
            {state}
          </li>
        ))}
      </ul>
      <div className="wipe">
        <span>Inventory width</span>
        <Slider
          aria-label="Inventory width"
          max={100}
          min={0}
          onValueChange={(value) => {
            const next = [value].flat().at(0) ?? 0;
            setWidth(next);
            document
              .querySelector<HTMLElement>(".overlay")
              ?.style.setProperty("--stretch", String(next / 100));
          }}
          value={[width]}
        />
        <span className="data">9-slice</span>
      </div>
      <div className="kit-row">
        <ToggleGroup
          aria-label="Finish"
          onValueChange={([next]) => {
            const found = skins.find(({ id }) => id === next);
            if (found) {
              change({ skin: found.id });
            }
          }}
          value={[skin]}
        >
          {skins.map(({ id, name }) => (
            <ToggleGroupItem key={id} value={id}>
              {name}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <Button
          aria-pressed={hasKit}
          onClick={() => {
            pick({ kit: !hasKit });
          }}
          variant="secondary"
        >
          {hasKit ? <EyeOff /> : <Eye />}
          {hasKit ? "Take it off" : "Put it on"}
        </Button>
      </div>
    </div>
  );
}
