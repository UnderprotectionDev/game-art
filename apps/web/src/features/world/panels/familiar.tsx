import { Check } from "lucide-react";
import { useEffect, useState } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";

import { here, pick, shown, useLook } from "../choices";
import { Sprite } from "../sprite";
import { useShared } from "../state";
import { Typed } from "../typed";

const slots = ["Tawny courier", "Snow owl", "Horned scholar", "Grey owlet"];
const SPARKS = Array.from({ length: 10 }, (_, index) => index);

/** A shared beat for the four cards while the stop is on the screen. */
function useTicks() {
  const isHere = useShared(here, (state) => state === "familiar");
  const isStill = useStaticMotion();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!isHere || isStill) {
      return () => null;
    }
    const timer = window.setInterval(() => {
      setTick((last) => last + 1);
    }, 130);
    return () => {
      window.clearInterval(timer);
    };
  }, [isHere, isStill]);
  return isStill ? 0 : tick;
}

/** The request and its four candidates on one card. */
export function Familiar() {
  const owl = useLook("owl");
  const isCarried = useShared(shown, ({ zone }) => zone !== "lane");
  const [cheered, setCheered] = useState<{ owl: number; id: number } | null>(
    null
  );
  const [pointed, setPointed] = useState<number | null>(null);
  const tick = useTicks();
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
        {slots.map((name, index) => {
          const isChosen = owl === index;
          // The chosen owl and the one under the pointer are busy at work.
          const isBusy = tick > 0 && (isChosen || pointed === index);
          const isCheered = cheered?.owl === index;
          return (
            <li key={name}>
              <button
                aria-pressed={isChosen}
                className="slot"
                data-cheered={isCheered && isChosen}
                onBlur={() => {
                  setPointed(null);
                }}
                onClick={() => {
                  pick({ owl: index });
                  setCheered((last) => ({
                    owl: index,
                    id: (last?.id ?? 0) + 1,
                  }));
                }}
                onFocus={() => {
                  setPointed(index);
                }}
                onPointerEnter={() => {
                  setPointed(index);
                }}
                onPointerLeave={() => {
                  setPointed(null);
                }}
                type="button"
              >
                <Sprite
                  cell={64}
                  column={
                    isBusy ? tick % 8 : Math.floor((tick + index * 3) / 2) % 4
                  }
                  key={isCheered ? cheered.id : 0}
                  row={isBusy ? index : index * 2}
                  scale={2}
                  sheet={isBusy ? "acts" : "owls"}
                />
                <span>{name}</span>
                {isChosen ? (
                  <b>
                    <Check aria-hidden="true" size={12} strokeWidth={3.5} />
                    {isCarried ? "Approved" : "Selected"}
                  </b>
                ) : null}
                {isCheered && isChosen && tick > 0
                  ? SPARKS.map((spark) => (
                      <u
                        aria-hidden="true"
                        key={`${cheered.id}/${spark}`}
                        style={{
                          ["--turn" as string]: `${spark * 36}deg`,
                          ["--n" as string]: spark % 3,
                        }}
                      />
                    ))
                  : null}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
