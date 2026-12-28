import { Minus, Plus } from "lucide-react";
import { useState } from "react";

import { Chrome } from "./frame";
import {
  attributes,
  levelAt,
  numbersOf,
  place,
  pointsLeft,
  statsOf,
} from "./hero";
import type { AttributeId, Hero, Numbers } from "./hero";
import { hero, placePoint, road } from "./hero-state";
import { useShared } from "./state";

const seconds = (value: number) => `${(value / 1000).toFixed(1)} s`;
const rows: {
  key: keyof Numbers;
  name: string;
  from: AttributeId[];
  write: (value: number) => string;
}[] = [
  { key: "life", name: "Life", from: ["vit"], write: String },
  { key: "mana", name: "Mana", from: ["int"], write: String },
  { key: "power", name: "Damage", from: ["str", "int"], write: String },
  { key: "cooldown", name: "Cooldown", from: ["dex"], write: seconds },
  {
    key: "critical",
    name: "Golden hits",
    from: ["lck"],
    write: (value) => `${Math.round(value * 100)}%`,
  },
];

/** What one more point would do, before it is spent. */
function preview(state: Hero, id: AttributeId | null) {
  return id === null
    ? numbersOf(state)
    : numbersOf({
        ...state,
        placed: { ...state.placed, [id]: state.placed[id] + 1 },
      });
}

/** Points to spend on the left, what they really change below. */
export function Attributes() {
  const state = useShared(hero, (current) => current);
  const level = useShared(road, (at) => levelAt(at, state.earned).level);
  const [tried, setTried] = useState<AttributeId | null>(null);
  const left = pointsLeft(state, level);
  const stats = statsOf(state);
  const now = numbersOf(state);
  const next = preview(state, left > 0 ? tried : null);
  return (
    <>
      <p className="points" data-empty={left === 0}>
        <b>{left}</b> {left === 1 ? "point" : "points"} to spend
      </p>
      <ul aria-label="Attributes" className="attributes">
        {attributes.map(({ id, name, effect }) => (
          <li key={id}>
            <i>
              <Chrome part="slot" />
              <img
                alt=""
                className="item"
                height={28}
                src={`/art/world/hud/stat-${id}.webp`}
                width={28}
              />
            </i>
            <span>
              <b>{name}</b>
              {effect}
            </span>
            <button
              aria-label={`Take a point from ${name}`}
              disabled={place(state, id, -1, level) === state}
              onClick={() => {
                placePoint(id, -1);
              }}
              type="button"
            >
              <Minus size={14} strokeWidth={4} />
            </button>
            <output key={stats[id]}>{stats[id]}</output>
            <button
              aria-label={`Add a point to ${name}`}
              disabled={left === 0}
              onBlur={() => {
                setTried(null);
              }}
              onClick={() => {
                placePoint(id, 1);
              }}
              onFocus={() => {
                setTried(id);
              }}
              onPointerEnter={() => {
                setTried(id);
              }}
              onPointerLeave={() => {
                setTried(null);
              }}
              type="button"
            >
              <Plus size={14} strokeWidth={4} />
            </button>
          </li>
        ))}
      </ul>
      <dl className="numbers">
        {rows.map(({ key, name, from, write }) => (
          <div
            data-lit={tried !== null && left > 0 && from.includes(tried)}
            key={key}
          >
            <dt>{name}</dt>
            <dd>
              {write(now[key])}
              {next[key] === now[key] ? null : <em> → {write(next[key])}</em>}
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}
