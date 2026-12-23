import { Check } from "lucide-react";

import { pick, shown, useLook } from "../choices";
import { Sprite } from "../sprite";
import { useShared } from "../state";
import { Typed } from "../typed";

const slots = ["Tawny courier", "Snow owl", "Horned scholar", "Grey owlet"];

/** The composer over its tray of four slots, as Generate and Jobs show them. */
export function Familiar() {
  const owl = useLook("owl");
  const isCarried = useShared(shown, ({ zone }) => zone !== "lane");
  return (
    <>
      <div className="surface composer">
        <h3>Describe it</h3>
        <p className="well prompt">
          <Typed text="A courier owl with heavy brows and a small leather bag, facing the viewer" />
        </p>
        <dl className="facts">
          <div>
            <dt>Art type</dt>
            <dd>Pixel art</dd>
          </div>
          <div>
            <dt>Target size</dt>
            <dd>64 × 64</dd>
          </div>
          <div>
            <dt>Background</dt>
            <dd>Transparent</dd>
          </div>
          <div>
            <dt>Candidates</dt>
            <dd>4</dd>
          </div>
        </dl>
      </div>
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
              <span className="checker">
                <Sprite cell={64} row={index * 2} scale={2} sheet="owls" />
              </span>
              <span className="sr-only">{name}</span>
              <code>S{index + 1}</code>
              <b data-kept={owl === index}>
                {owl === index ? (
                  <>
                    <Check aria-hidden="true" size={14} strokeWidth={3} />
                    {isCarried ? "Approved" : "Selected"}
                  </>
                ) : (
                  "To review"
                )}
              </b>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
