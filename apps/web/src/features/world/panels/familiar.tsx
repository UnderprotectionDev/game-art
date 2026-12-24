import { Check } from "lucide-react";

import { pick, shown, useLook } from "../choices";
import { Sprite } from "../sprite";
import { useShared } from "../state";
import { Typed } from "../typed";

const slots = ["Tawny courier", "Snow owl", "Horned scholar", "Grey owlet"];

/** The request and its four candidates on one card. */
export function Familiar() {
  const owl = useLook("owl");
  const isCarried = useShared(shown, ({ zone }) => zone !== "lane");
  return (
    <div className="surface candidates">
      <header>
        <h3>Choose your courier</h3>
        <span className="data">64 × 64</span>
      </header>
      <p className="well prompt">
        <Typed text="A young courier owl facing forward, with a travel accessory. Pixel art, transparent background." />
      </p>
      <ul className="slots" data-arrive="deal">
        {slots.map((name, index) => (
          <li key={name}>
            <button
              aria-pressed={owl === index}
              className="slot"
              onClick={() => {
                pick({ owl: index });
              }}
              type="button"
            >
              <Sprite cell={64} row={index * 2} scale={2} sheet="owls" />
              <span>{name}</span>
              {owl === index ? (
                <b>
                  <Check aria-hidden="true" size={12} strokeWidth={3.5} />
                  {isCarried ? "Approved" : "Selected"}
                </b>
              ) : null}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
