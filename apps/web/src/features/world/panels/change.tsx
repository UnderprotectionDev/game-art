import { RotateCcw } from "lucide-react";
import { useMemo, useState } from "react";

import { pick, useLook } from "../choices";
import { ACCENTS, dyes, owlColours } from "../colour";
import { Sprite } from "../sprite";

function Sample({
  owl,
  feather,
  bag,
  scale,
}: {
  owl: number;
  feather: number | null;
  bag: number | null;
  scale: number;
}) {
  const recolour = useMemo(
    () => owlColours(owl, feather, bag),
    [owl, feather, bag]
  );
  return (
    <Sprite
      cell={64}
      row={owl * 2}
      scale={scale}
      recolour={recolour}
      sheet="owls"
    />
  );
}

interface Coat {
  feather: number | null;
  bag: number | null;
}
/** A bottle poured over the owl, with the coat it covers. */
interface Pour {
  before: Coat;
  bottle: number;
  ink: string;
  /** Pours so far, so that every one plays from its start. */
  count: number;
}
const DROPS = [-46, -30, -16, 14, 28, 44];

/** The cell of a dye in the sheet of bottles. */
function Bottle({ index, scale = 2 }: { index: number; scale?: number }) {
  return (
    <i
      aria-hidden="true"
      className="bottle"
      style={{
        width: 32 * scale,
        height: 34 * scale,
        backgroundPositionX: -32 * scale * index,
      }}
    />
  );
}

/** The mirror keeps the drawn owl; the bottles dye the one on the stool. */
export function Change() {
  const feather = useLook("feather");
  const bag = useLook("bag");
  const owl = useLook("owl");
  const [pour, setPour] = useState<Pour | null>(null);
  const accent = ACCENTS[owl];
  const selected = dyes.find((dye) => dye.hue === bag);
  const dip = (next: Partial<Coat>, bottle: number) => {
    setPour((last) => ({
      before: { feather, bag },
      bottle,
      ink: dyes[bottle]?.ink ?? "",
      count: (last?.count ?? 0) + 1,
    }));
    pick(next);
  };
  return (
    <div className="surface atelier">
      <header>
        <h3>Owl workshop</h3>
        <button
          type="button"
          onClick={() => {
            dip({ feather: null, bag: null }, 0);
          }}
        >
          <RotateCcw size={14} aria-hidden="true" />
          Reset
        </button>
      </header>
      <div className="perches">
        <figure>
          <Sprite cell={64} row={owl * 2} scale={2} sheet="owls" />
          <figcaption>Original</figcaption>
        </figure>
        {pour ? (
          <div
            aria-hidden="true"
            className="pour"
            key={`before ${pour.count}`}
            style={{ color: pour.ink }}
          >
            <Sample {...pour.before} owl={owl} scale={2} />
            <Bottle index={pour.bottle} />
            <b />
            {DROPS.map((reach) => (
              <u key={reach} style={{ ["--reach" as string]: `${reach}px` }} />
            ))}
          </div>
        ) : null}
        <figure data-dyed={pour !== null} key={pour?.count ?? 0}>
          <Sample bag={bag} feather={feather} owl={owl} scale={2} />
          <figcaption>Your owl</figcaption>
        </figure>
      </div>
      <fieldset>
        <legend>Plumage</legend>
        <div className="plumage">
          {dyes.map(({ name, hue }, index) => (
            <button
              key={name}
              type="button"
              aria-pressed={hue === feather}
              onClick={() => {
                dip({ feather: hue }, index);
              }}
            >
              <Bottle index={index} />
              {name}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="trims">
        <div>
          <h3>{accent}</h3>
          <span aria-live="polite">{selected?.name}</span>
        </div>
        {dyes.map(({ name, hue }, index) => (
          <button
            type="button"
            key={name}
            title={name}
            aria-label={`${name} ${accent}`}
            aria-pressed={bag === hue}
            onClick={() => {
              dip({ bag: hue }, index);
            }}
          >
            <Bottle index={index} scale={1} />
          </button>
        ))}
      </div>
    </div>
  );
}
