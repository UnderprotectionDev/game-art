import { RotateCcw } from "lucide-react";
import { useState } from "react";

import { pick, picked } from "../choices";
import { dyes } from "../colour";
import { OUTFITS } from "../outfits";
import type { OutfitId } from "../outfits";
import { Owl, usePlumage } from "../owl";
import type { Plumage } from "../owl";

/** A bottle poured over the owl, with the coat it covers. */
interface Pour {
  before: Plumage;
  bottle: number;
  ink: string;
  /** Pours so far, so that every one plays from its start. */
  count: number;
}
const DROPS = [-66, -44, -22, 20, 42, 64];

/** The cell of a dye in the sheet of bottles. */
function Bottle({ index }: { index: number }) {
  return (
    <i
      aria-hidden="true"
      className="bottle"
      style={{ ["--cell" as string]: index }}
    />
  );
}

/** The owl as drawn on the left; bottles and outfits change the right one. */
export function Change() {
  const look = usePlumage();
  const { owl, feather, outfit } = look;
  const [pour, setPour] = useState<Pour | null>(null);
  const [worn, setWorn] = useState(-Infinity);
  const dip = (hue: number | null, bottle: number) => {
    setPour((last) => ({
      before: look,
      bottle,
      ink: dyes[bottle]?.ink ?? "",
      count: (last?.count ?? 0) + 1,
    }));
    pick({ feather: hue });
  };
  const wear = (next: OutfitId | null) => {
    setWorn(performance.now());
    pick({ outfit: next });
  };
  return (
    <div className="surface atelier">
      <header>
        <h3>Owl workshop</h3>
        <button
          type="button"
          onClick={() => {
            wear(null);
            dip(null, 0);
          }}
        >
          <RotateCcw size={14} aria-hidden="true" />
          Reset
        </button>
      </header>
      <div className="alcoves">
        <figure>
          <Owl feather={null} isAlive outfit={null} owl={owl} scale={3} />
          <figcaption>Original</figcaption>
        </figure>
        {pour ? (
          <div
            aria-hidden="true"
            className="pour"
            key={`before ${pour.count}`}
            style={{ color: pour.ink }}
          >
            <Owl {...pour.before} scale={3} />
            <Bottle index={pour.bottle} />
            <b />
            {DROPS.map((reach) => (
              <u key={reach} style={{ ["--reach" as string]: `${reach}px` }} />
            ))}
          </div>
        ) : null}
        <figure data-dyed={pour !== null} key={pour?.count ?? 0}>
          <Owl {...look} isAlive scale={3} wornAt={worn} />
          <figcaption>Your owl</figcaption>
        </figure>
      </div>
      <fieldset>
        <legend>Plumage</legend>
        <div className="rack">
          {dyes.map(({ name, hue }, index) => (
            <button
              key={name}
              type="button"
              aria-pressed={hue === feather}
              onClick={() => {
                dip(hue, index);
              }}
            >
              <Bottle index={index} />
              {name}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Outfit</legend>
        <div className="rack">
          {OUTFITS.map(({ id, name }, index) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === outfit}
              onClick={() => {
                // A second click takes off what the visitor picked. What the
                // scroll tried on is put on once more, to stay.
                wear(picked.state.outfit === id ? null : id);
              }}
            >
              <i
                aria-hidden="true"
                className="piece"
                style={{ ["--cell" as string]: index }}
              />
              {name}
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
