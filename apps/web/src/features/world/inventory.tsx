import { useEffect, useState, useSyncExternalStore } from "react";

import { Chrome } from "./frame";
import { attributes, changesOf, items, move, PAGE, places } from "./hero";
import type { Spot } from "./hero";
import { hero, workOn } from "./hero-state";
import { Doll } from "./living";
import { useShared } from "./state";

/** What a second press on the held piece does. */
const USES = {
  life: "Press again to drink",
  mind: "Press again to drink",
  mana: "Press again to drink",
  talent: "Press again to read",
} as const;

/** A short screen shows half a page of pockets at a time. */
const SHORT = "(max-height: 820px)";
const usePage = () =>
  useSyncExternalStore(
    (listen) => {
      const query = matchMedia(SHORT);
      query.addEventListener("change", listen);
      return () => {
        query.removeEventListener("change", listen);
      };
    },
    () => (matchMedia(SHORT).matches ? PAGE / 2 : PAGE),
    () => PAGE
  );

const isSame = (one: Spot | null, other: Spot) => one === other;

/** What lies in a pocket or is worn at a place. */
export function idAt(spot: Spot | null) {
  if (spot === null) {
    return null;
  }
  const { worn, pockets } = hero.state;
  return typeof spot === "number" ? (pockets[spot]?.id ?? null) : worn[spot];
}

export function Picture({ id }: { id: string }) {
  return (
    <img
      alt=""
      className="item"
      height={28}
      src={`/art/world/items/${id}.webp`}
      width={28}
    />
  );
}

/** The card of a piece: what it is, and what would change with it on. */
function Card({ id, isWorn, isHeld }: CardProps) {
  const item = items[id];
  const state = useShared(hero, (current) => current);
  if (!item) {
    return null;
  }
  const changes = isWorn ? [] : changesOf(state, id);
  const old = item.place ? state.worn[item.place] : null;
  const against = old === null ? undefined : items[old];
  const next = isWorn ? "Press twice to take off" : "Press twice to wear";
  const use = item.use ? USES[item.use] : null;
  return (
    <span className="item-card" data-rarity={item.rarity}>
      <b>{item.name}</b>
      <span>{item.kind}</span>
      {isWorn ? (
        <span className="item-stats">
          {attributes.map(({ id: key, name }) => {
            const value = item.stats?.[key];
            return value === undefined ? null : (
              <span key={key}>
                <em>{value > 0 ? `+${value}` : value}</em> {name}
              </span>
            );
          })}
        </span>
      ) : null}
      {changes.length > 0 ? (
        <span className="item-stats">
          {against ? <i>Instead of {against.name}</i> : null}
          {changes.map(({ id: key, by }) => (
            <span data-change={by > 0 ? "up" : "down"} key={key}>
              <em>{by > 0 ? `+${by}` : `−${-by}`}</em>{" "}
              {attributes.find((one) => one.id === key)?.name}
            </span>
          ))}
        </span>
      ) : null}
      {item.place || use ? (
        <small>{isHeld && item.place ? "Pick a place" : (use ?? next)}</small>
      ) : null}
    </span>
  );
}
interface CardProps {
  id: string;
  isWorn: boolean;
  isHeld: boolean;
}

/** Dressed wizard above, pockets below. One press lifts, the next puts down. */
export function Inventory({
  held,
  onHold,
}: {
  held: Spot | null;
  onHold: (spot: Spot | null) => void;
}) {
  const { worn, pockets } = useShared(hero, (state) => state);
  const size = usePage();
  const [chosen, setChosen] = useState(0);
  const count = pockets.length / size;
  const page = Math.min(chosen, count - 1);
  const heldId = idAt(held);
  const heldPlace = heldId === null ? undefined : items[heldId]?.place;
  useEffect(() => {
    const drop = ({ key }: KeyboardEvent) => {
      if (key === "Escape") {
        onHold(null);
      }
    };
    window.addEventListener("keydown", drop);
    return () => {
      window.removeEventListener("keydown", drop);
    };
  }, [onHold]);
  const press = (spot: Spot) => {
    if (held === null) {
      onHold(idAt(spot) === null ? null : spot);
      return;
    }
    if (isSame(held, spot)) {
      workOn(spot);
    } else {
      hero.setState((now) => move(now, held, spot));
    }
    onHold(null);
  };
  return (
    <>
      <div className="wardrobe">
        <ul aria-label="Worn">
          {places.map(({ id: spot, name }) => {
            const id = worn[spot];
            const item = id === null ? undefined : items[id];
            return (
              <li
                data-fits={heldPlace === spot && held !== spot}
                data-held={held === spot}
                data-rarity={item?.rarity}
                key={spot}
              >
                <button
                  aria-label={`${name}: ${item?.name ?? "empty"}`}
                  aria-pressed={held === spot}
                  onClick={() => {
                    press(spot);
                  }}
                  type="button"
                >
                  <Chrome part="slot" />
                  {id === null ? null : <Picture id={id} />}
                </button>
                {id !== null && held === null ? (
                  <Card id={id} isHeld={false} isWorn />
                ) : null}
              </li>
            );
          })}
        </ul>
        <div aria-hidden="true" className="doll">
          <i className="candle" />
          <Doll worn={JSON.stringify(worn)} />
          <i className="candle" />
        </div>
      </div>
      <ul aria-label="Carried" className="pockets">
        {pockets.slice(page * size, (page + 1) * size).map((stack, place) => {
          const spot = page * size + place;
          const item = stack ? items[stack.id] : undefined;
          const pieces = stack?.count;
          const name = item?.name ?? `Empty pocket ${spot + 1}`;
          return (
            // Pockets stay where they are; only what is in them moves.
            <li
              data-held={held === spot}
              data-rarity={item?.rarity}
              // oxlint-disable-next-line react/no-array-index-key -- The index is the pocket.
              key={place}
            >
              <button
                aria-label={pieces === undefined ? name : `${name}, ${pieces}`}
                aria-pressed={held === spot}
                onClick={() => {
                  press(spot);
                }}
                type="button"
              >
                <Chrome part="slot" />
                {stack ? <Picture id={stack.id} /> : null}
                {pieces === undefined ? null : <b>{pieces}</b>}
              </button>
              {stack && (held === null || held === spot) ? (
                <Card id={stack.id} isHeld={held === spot} isWorn={false} />
              ) : null}
            </li>
          );
        })}
      </ul>
      <footer className="window-foot">
        <div className="pages">
          {["I", "II", "III", "IV"].slice(0, count).map((name, index) => (
            <button
              aria-label={`Bag page ${name}`}
              aria-pressed={page === index}
              key={name}
              onClick={() => {
                setChosen(index);
              }}
              type="button"
            >
              {name}
            </button>
          ))}
        </div>
        <p className="purse">
          <img
            alt="Gold"
            className="item"
            height={28}
            src="/art/world/items/coins.webp"
            width={28}
          />
          12,480
        </p>
      </footer>
    </>
  );
}
