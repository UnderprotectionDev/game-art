import { useRef, useState } from "react";

import { Chrome } from "./frame";
import { Sprite } from "./sprite";

type Rarity = "common" | "fine" | "rare" | "epic";
interface Item {
  id: string;
  name: string;
  kind: string;
  rarity: Rarity;
  count?: number;
}

/** What the wizard wears, from hat to boots, on both sides of him. */
const worn: Item[] = [
  { id: "hat", name: "Old Star Hat", kind: "Head", rarity: "rare" },
  { id: "amulet", name: "Tidestone Amulet", kind: "Neck", rarity: "epic" },
  { id: "cloak", name: "Midnight Cloak", kind: "Back", rarity: "rare" },
  { id: "robe", name: "Academy Robe", kind: "Chest", rarity: "fine" },
  { id: "belt", name: "Potion Belt", kind: "Waist", rarity: "common" },
  { id: "staff", name: "Amberroot Staff", kind: "Main hand", rarity: "epic" },
  { id: "tome", name: "Tome of First Light", kind: "Off hand", rarity: "rare" },
  { id: "gloves", name: "Kiln Gloves", kind: "Hands", rarity: "fine" },
  { id: "ring", name: "Ring of Late Hours", kind: "Finger", rarity: "epic" },
  { id: "boots", name: "Road Boots", kind: "Feet", rarity: "common" },
];
const carried: Item[] = [
  {
    id: "potion-red",
    name: "Red Potion",
    kind: "Restores life",
    rarity: "common",
    count: 24,
  },
  {
    id: "potion-blue",
    name: "Blue Potion",
    kind: "Restores mana",
    rarity: "common",
    count: 18,
  },
  {
    id: "elixir",
    name: "Glasshouse Elixir",
    kind: "Lasts ten minutes",
    rarity: "fine",
    count: 3,
  },
  {
    id: "scroll",
    name: "Sealed Scroll",
    kind: "Teaches a spell",
    rarity: "rare",
    count: 2,
  },
  {
    id: "wand",
    name: "Violet Wand",
    kind: "Main hand",
    rarity: "rare",
  },
  {
    id: "phoenix-feather",
    name: "Phoenix Feather",
    kind: "Reagent",
    rarity: "epic",
  },
  {
    id: "ember-ore",
    name: "Ember Ore",
    kind: "Reagent",
    rarity: "fine",
    count: 41,
  },
  {
    id: "crystal",
    name: "Cavern Crystal",
    kind: "Reagent",
    rarity: "fine",
    count: 12,
  },
  {
    id: "dragon-scale",
    name: "Dragon Scale",
    kind: "Reagent",
    rarity: "epic",
    count: 5,
  },
  { id: "rune", name: "Waking Rune", kind: "Socket stone", rarity: "rare" },
  {
    id: "moonstone",
    name: "Moonstone",
    kind: "Socket stone",
    rarity: "rare",
    count: 2,
  },
  {
    id: "mushroom",
    name: "Moonmarsh Cap",
    kind: "Reagent",
    rarity: "common",
    count: 33,
  },
  {
    id: "herb",
    name: "Greenhouse Herbs",
    kind: "Reagent",
    rarity: "common",
    count: 57,
  },
  { id: "key", name: "Night Library Key", kind: "Quest item", rarity: "rare" },
  {
    id: "map-piece",
    name: "Torn Map",
    kind: "Quest item",
    rarity: "fine",
  },
];
/** Pockets on one page of the bag. */
const PAGE = 20;

function labelOf(item: Item | null, index: number) {
  if (!item) {
    return `Empty pocket ${index + 1}`;
  }
  return item.count === undefined ? item.name : `${item.name}, ${item.count}`;
}

function Picture({ item }: { item: Item }) {
  return (
    <img
      alt=""
      height={42}
      src={`/art/world/items/${item.id}.webp`}
      width={42}
    />
  );
}

function Note({ item }: { item: Item }) {
  return (
    <span className="item-note">
      <b>{item.name}</b>
      {item.kind}
    </span>
  );
}

/** Dressed wizard above, bag below; a click lifts an item, the next drops it. */
export function Inventory() {
  const root = useRef<HTMLElement>(null);
  const [pockets, setPockets] = useState<(Item | null)[]>(() =>
    Array.from({ length: PAGE * 2 }, (_, index) => carried[index] ?? null)
  );
  const [page, setPage] = useState(0);
  const [held, setHeld] = useState<number | null>(null);
  const lifted = held === null ? null : pockets[held];
  const swap = (to: number) => {
    if (held === null) {
      if (pockets[to]) {
        setHeld(to);
      }
      return;
    }
    setPockets((current) =>
      current.map((item, index) => {
        if (index === to) {
          return current[held] ?? null;
        }
        return index === held ? (current[to] ?? null) : item;
      })
    );
    setHeld(null);
  };
  return (
    <section
      aria-label="Inventory"
      className="bag-window"
      data-part="bag"
      onPointerMove={({ clientX, clientY }) => {
        const node = root.current;
        const box = node?.getBoundingClientRect();
        if (node && box) {
          // The window may be drawn smaller than its own pixels.
          const scale = box.width / node.offsetWidth;
          node.style.setProperty("--x", `${(clientX - box.left) / scale}px`);
          node.style.setProperty("--y", `${(clientY - box.top) / scale}px`);
        }
      }}
      ref={root}
    >
      <Chrome part="window" />
      <h3>
        <Chrome part="title" />
        <span>Inventory</span>
      </h3>
      <div className="wardrobe">
        <ul aria-label="Worn">
          {worn.map((item) => (
            <li data-rarity={item.rarity} key={item.id}>
              <Chrome part="slot" />
              <Picture item={item} />
              <Note item={item} />
            </li>
          ))}
        </ul>
        <div aria-hidden="true" className="doll">
          <Sprite cell={80} scale={2} sheet="hero" />
        </div>
      </div>
      <ul aria-label="Carried" className="pockets">
        {pockets.slice(page * PAGE, (page + 1) * PAGE).map((item, spot) => {
          const index = page * PAGE + spot;
          return (
            // Pockets stay where they are; only what is in them moves.
            <li
              data-held={index === held}
              data-rarity={item?.rarity}
              // oxlint-disable-next-line react/no-array-index-key -- The index is the pocket.
              key={spot}
            >
              <button
                aria-label={labelOf(item, index)}
                aria-pressed={index === held}
                onClick={() => {
                  swap(index);
                }}
                type="button"
              >
                <Chrome part="slot" />
                {item ? <Picture item={item} /> : null}
                {item?.count === undefined ? null : <b>{item.count}</b>}
              </button>
              {item && held === null ? <Note item={item} /> : null}
            </li>
          );
        })}
      </ul>
      <div className="pages">
        {["I", "II"].map((name, index) => (
          <button
            aria-label={`Bag page ${name}`}
            aria-pressed={page === index}
            key={name}
            onClick={() => {
              setPage(index);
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
          height={28}
          src="/art/world/items/coins.webp"
          width={28}
        />
        12,480
      </p>
      <Chrome part="grip" />
      {lifted ? (
        <span aria-hidden="true" className="lifted">
          <Picture item={lifted} />
        </span>
      ) : null}
    </section>
  );
}
