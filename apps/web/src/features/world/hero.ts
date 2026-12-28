/** Rules of the wizard: what points, clothes and talents do. No page in here. */

export const attributes = [
  { id: "str", name: "Strength", effect: "Harder hits" },
  { id: "dex", name: "Dexterity", effect: "Shorter cooldowns" },
  { id: "int", name: "Intellect", effect: "More mana, brighter spells" },
  { id: "vit", name: "Vitality", effect: "Fills the life orb" },
  { id: "lck", name: "Luck", effect: "More golden hits" },
] as const;
export type AttributeId = (typeof attributes)[number]["id"];
export type Stats = Record<AttributeId, number>;

export const places = [
  { id: "head", name: "Head" },
  { id: "neck", name: "Neck" },
  { id: "back", name: "Back" },
  { id: "chest", name: "Chest" },
  { id: "waist", name: "Waist" },
  { id: "main", name: "Main hand" },
  { id: "off", name: "Off hand" },
  { id: "hands", name: "Hands" },
  { id: "finger", name: "Finger" },
  { id: "feet", name: "Feet" },
] as const;
type PlaceId = (typeof places)[number]["id"];

type Rarity = "common" | "fine" | "rare" | "epic";
export interface Item {
  name: string;
  /** What it is, or what it does when it is used. */
  kind: string;
  rarity: Rarity;
  place?: PlaceId;
  stats?: Partial<Stats>;
  use?: "life" | "mana" | "mind" | "talent";
}

/** Everything the wizard owns; the key is also the name of its picture. */
export const items: Partial<Record<string, Item>> = {
  hat: {
    name: "Old Star Hat",
    kind: "Head",
    rarity: "rare",
    place: "head",
    stats: { int: 2 },
  },
  amulet: {
    name: "Tidestone Amulet",
    kind: "Neck",
    rarity: "epic",
    place: "neck",
    stats: { int: 3, vit: 1 },
  },
  cloak: {
    name: "Midnight Cloak",
    kind: "Back",
    rarity: "rare",
    place: "back",
    stats: { dex: 2 },
  },
  robe: {
    name: "Academy Robe",
    kind: "Chest",
    rarity: "fine",
    place: "chest",
    stats: { vit: 3 },
  },
  belt: {
    name: "Potion Belt",
    kind: "Waist",
    rarity: "common",
    place: "waist",
    stats: { str: 1, vit: 1 },
  },
  staff: {
    name: "Amberroot Staff",
    kind: "Main hand",
    rarity: "epic",
    place: "main",
    stats: { int: 4 },
  },
  tome: {
    name: "Tome of First Light",
    kind: "Off hand",
    rarity: "rare",
    place: "off",
    stats: { int: 2 },
  },
  gloves: {
    name: "Kiln Gloves",
    kind: "Hands",
    rarity: "fine",
    place: "hands",
    stats: { str: 1, dex: 1 },
  },
  ring: {
    name: "Ring of Late Hours",
    kind: "Finger",
    rarity: "epic",
    place: "finger",
    stats: { lck: 3 },
  },
  boots: {
    name: "Road Boots",
    kind: "Feet",
    rarity: "common",
    place: "feet",
    stats: { dex: 2 },
  },
  "owl-hat": {
    name: "Owl Feather Hat",
    kind: "Head",
    rarity: "epic",
    place: "head",
    stats: { lck: 5 },
  },
  "ember-robe": {
    name: "Ember Robe",
    kind: "Chest",
    rarity: "epic",
    place: "chest",
    stats: { str: 5, vit: 1 },
  },
  "moth-cloak": {
    name: "Moth Wing Cloak",
    kind: "Back",
    rarity: "epic",
    place: "back",
    stats: { dex: 6, vit: -1 },
  },
  "sun-amulet": {
    name: "Sun Amulet",
    kind: "Neck",
    rarity: "rare",
    place: "neck",
    stats: { lck: 4, vit: 3 },
  },
  "war-gloves": {
    name: "Golem Gauntlets",
    kind: "Hands",
    rarity: "rare",
    place: "hands",
    stats: { str: 6, dex: -1 },
  },
  "swift-boots": {
    name: "Swift Boots",
    kind: "Feet",
    rarity: "rare",
    place: "feet",
    stats: { dex: 6 },
  },
  "storm-ring": {
    name: "Storm Ring",
    kind: "Finger",
    rarity: "rare",
    place: "finger",
    stats: { str: 3, int: 3 },
  },
  "ice-tome": {
    name: "Tome of Still Water",
    kind: "Off hand",
    rarity: "epic",
    place: "off",
    stats: { int: 5, vit: 1 },
  },
  wand: {
    name: "Violet Wand",
    kind: "Main hand",
    rarity: "rare",
    place: "main",
    stats: { dex: 5, lck: 3 },
  },
  "potion-red": {
    name: "Red Potion",
    kind: "Vitality for 20 seconds",
    rarity: "common",
    use: "life",
  },
  "potion-blue": {
    name: "Blue Potion",
    kind: "Fills the mana orb",
    rarity: "common",
    use: "mana",
  },
  elixir: {
    name: "Glasshouse Elixir",
    kind: "Intellect for 20 seconds",
    rarity: "fine",
    use: "mind",
  },
  scroll: {
    name: "Sealed Scroll",
    kind: "Teaches one talent point",
    rarity: "rare",
    use: "talent",
  },
  "phoenix-feather": {
    name: "Phoenix Feather",
    kind: "Reagent",
    rarity: "epic",
  },
  "ember-ore": { name: "Ember Ore", kind: "Reagent", rarity: "fine" },
  crystal: { name: "Cavern Crystal", kind: "Reagent", rarity: "fine" },
  "dragon-scale": { name: "Dragon Scale", kind: "Reagent", rarity: "epic" },
  rune: { name: "Waking Rune", kind: "Socket stone", rarity: "rare" },
  moonstone: { name: "Moonstone", kind: "Socket stone", rarity: "rare" },
  mushroom: { name: "Moonmarsh Cap", kind: "Reagent", rarity: "common" },
  herb: { name: "Greenhouse Herbs", kind: "Reagent", rarity: "common" },
  key: { name: "Night Library Key", kind: "Quest item", rarity: "rare" },
  "map-piece": { name: "Torn Map", kind: "Quest item", rarity: "fine" },
};

/** Something in a pocket; a missing count is a single piece. */
interface Stack {
  id: string;
  count?: number;
}
/** A pocket by its number, or a place on the body. */
export type Spot = number | PlaceId;

/** Pockets on one page of the bag. */
export const PAGE = 20;

export const talents = [
  {
    id: "fork",
    school: "storm",
    name: "Forked bolt",
    ranks: 2,
    after: [],
    says: ["One more spell lands beside the first", "Two more spells land"],
  },
  {
    id: "chain",
    school: "storm",
    name: "Chain spark",
    ranks: 2,
    after: ["fork"],
    says: ["A spark jumps to the next target", "The spark jumps twice"],
  },
  {
    id: "fury",
    school: "storm",
    name: "Golden fury",
    ranks: 2,
    after: ["fork"],
    says: ["Golden hits burst into stars", "Twice the chance of gold"],
  },
  {
    id: "tempest",
    school: "storm",
    name: "Tempest",
    ranks: 1,
    after: ["chain", "fury"],
    says: ["Every third cast calls thunder all around"],
  },
  {
    id: "bloom",
    school: "wild",
    name: "Wide bloom",
    ranks: 2,
    after: [],
    says: ["Spells send out a ring of petals", "The ring reaches twice as far"],
  },
  {
    id: "echo",
    school: "wild",
    name: "Echo",
    ranks: 2,
    after: ["bloom"],
    says: ["The spell comes back once, as a ghost", "It comes back twice"],
  },
  {
    id: "thorns",
    school: "wild",
    name: "Barbed roots",
    ranks: 2,
    after: ["bloom"],
    says: ["Roots hold on and sting three times", "The roots sting six times"],
  },
  {
    id: "spring",
    school: "wild",
    name: "Second spring",
    ranks: 1,
    after: ["echo", "thorns"],
    says: ["Every fourth cast grows four briar maws"],
  },
  {
    id: "owl",
    school: "moon",
    name: "Owl's aid",
    ranks: 2,
    after: [],
    says: ["Your owl casts along", "Your owl casts twice"],
  },
  {
    id: "siphon",
    school: "moon",
    name: "Siphon",
    ranks: 2,
    after: ["owl"],
    says: ["Hits send mana back to the staff", "Twice as much mana comes back"],
  },
  {
    id: "moonfire",
    school: "moon",
    name: "Moonfire",
    ranks: 2,
    after: ["owl"],
    says: ["Bolts burn violet and hit harder", "The fire leaves a trail"],
  },
  {
    id: "eclipse",
    school: "moon",
    name: "Eclipse",
    ranks: 1,
    after: ["siphon", "moonfire"],
    says: ["Every fifth cast brings the reaper and his moths"],
  },
] as const;
export type Talent = (typeof talents)[number];
export type TalentId = Talent["id"];
export type Ranks = Record<TalentId, number>;

export const schools = [
  { id: "storm", name: "Storm" },
  { id: "wild", name: "Wild" },
  { id: "moon", name: "Moon" },
] as const;

interface Buff {
  item: string;
  stats: Partial<Stats>;
  from: number;
  until: number;
}

export interface Hero {
  /** Points the visitor placed, on top of what the wizard came with. */
  placed: Stats;
  worn: Record<PlaceId, string | null>;
  pockets: (Stack | null)[];
  ranks: Ranks;
  /** Talent points read from scrolls. */
  read: number;
  /** Experience from hits, on top of the road walked. */
  earned: number;
  buffs: Buff[];
}

const BORN: Stats = { str: 8, dex: 9, int: 11, vit: 9, lck: 6 };
const none = (): Stats => ({ str: 0, dex: 0, int: 0, vit: 0, lck: 0 });
export const noRanks = (): Ranks => ({
  fork: 0,
  chain: 0,
  fury: 0,
  tempest: 0,
  bloom: 0,
  echo: 0,
  thorns: 0,
  spring: 0,
  owl: 0,
  siphon: 0,
  moonfire: 0,
  eclipse: 0,
});

const packed: Stack[] = [
  { id: "potion-red", count: 24 },
  { id: "potion-blue", count: 18 },
  { id: "elixir", count: 3 },
  { id: "scroll", count: 2 },
  { id: "wand" },
  { id: "owl-hat" },
  { id: "ember-robe" },
  { id: "moth-cloak" },
  { id: "storm-ring" },
  { id: "swift-boots" },
  { id: "sun-amulet" },
  { id: "war-gloves" },
  { id: "ice-tome" },
  { id: "rune" },
  { id: "moonstone", count: 2 },
  { id: "crystal", count: 12 },
  { id: "ember-ore", count: 41 },
  { id: "herb", count: 57 },
];
const second: Stack[] = [
  { id: "dragon-scale", count: 5 },
  { id: "phoenix-feather" },
  { id: "mushroom", count: 33 },
  { id: "key" },
  { id: "map-piece" },
];

export function newHero(): Hero {
  return {
    placed: none(),
    worn: {
      head: "hat",
      neck: "amulet",
      back: "cloak",
      chest: "robe",
      waist: "belt",
      main: "staff",
      off: "tome",
      hands: "gloves",
      finger: "ring",
      feet: "boots",
    },
    pockets: Array.from(
      { length: PAGE * 2 },
      (_, index) => packed[index] ?? second[index - PAGE] ?? null
    ),
    ranks: { ...noRanks(), fork: 1 },
    read: 0,
    // Enough to see the bar, not enough for a level.
    earned: 35,
    buffs: [],
  };
}

/** Experience between two levels; one stop of the road is worth the same. */
const STEP = 100;
/** Level at which the visitor meets the kit, with points to spend. */
const FIRST = 10;

/** Level and the share of the next one, from the road walked and the hits. */
export function levelAt(road: number, earned: number) {
  const steps = Math.max(0, road) + earned / STEP;
  const level = Math.floor(steps);
  return { level: level + 1, share: steps - level };
}

const total = (values: Record<string, number>) => {
  let sum = 0;
  for (const value of Object.values(values)) {
    sum += value;
  }
  return sum;
};

export const pointsLeft = ({ placed }: Hero, level: number) =>
  Math.max(0, 5 + 2 * Math.max(0, level - FIRST) - total(placed));

export const talentsLeft = ({ ranks, read }: Hero, level: number) =>
  Math.max(0, 7 + Math.max(0, level - FIRST) + read - total(ranks));

/** Puts a point on an attribute, or takes a placed one back. */
export function place(
  hero: Hero,
  id: AttributeId,
  step: 1 | -1,
  level: number
): Hero {
  const next = hero.placed[id] + step;
  if (next < 0 || (step === 1 && pointsLeft(hero, level) === 0)) {
    return hero;
  }
  return { ...hero, placed: { ...hero.placed, [id]: next } };
}

/** The attributes with everything the wizard wears and drank. */
export function statsOf({ placed, worn, buffs }: Hero): Stats {
  const stats = none();
  const parts = [
    BORN,
    placed,
    ...Object.values(worn).map((id) =>
      id === null ? undefined : items[id]?.stats
    ),
    ...buffs.map((buff) => buff.stats),
  ];
  for (const { id } of attributes) {
    for (const part of parts) {
      stats[id] += part?.[id] ?? 0;
    }
  }
  return stats;
}

export interface Numbers {
  life: number;
  mana: number;
  /** Damage of a plain hit. */
  power: number;
  /** Milliseconds until a spell is ready again. */
  cooldown: number;
  /** Chance of a golden hit, 0–1. */
  critical: number;
  /** How bright a spell lights the ground; 1 is the drawn amount. */
  glow: number;
}

/** What fills an orb to the brim. */
export const BRIM = { life: 160, mana: 160 };

export function numbersOf(hero: Hero): Numbers {
  const { str, dex, int, vit, lck } = statsOf(hero);
  const { fury, moonfire } = hero.ranks;
  return {
    life: 40 + vit * 6,
    mana: 40 + int * 4,
    power: Math.round((10 + str * 2 + int) * (1 + moonfire * 0.15)),
    cooldown: Math.round(3000 * Math.max(0.4, 1 - dex * 0.018)),
    critical: Math.min(0.75, 0.02 + lck * 0.014 + fury * 0.1),
    glow: Math.min(2, int / 20),
  };
}

/** Damage of one hit; both dice are 0–1. */
export function hit(
  { power, critical }: Pick<Numbers, "power" | "critical">,
  share: number,
  luck: number,
  spread: number
) {
  const isGold = luck < critical;
  const amount = power * share * (0.85 + spread * 0.3) * (isGold ? 2 : 1);
  return { amount: Math.max(1, Math.round(amount)), isGold };
}

const at = ({ worn, pockets }: Hero, spot: Spot): Stack | null => {
  if (typeof spot === "number") {
    return pockets[spot] ?? null;
  }
  const id = worn[spot];
  return id === null ? null : { id };
};

const fits = (stack: Stack | null, spot: Spot) =>
  typeof spot === "number" || stack === null || items[stack.id]?.place === spot;

function put(hero: Hero, spot: Spot, stack: Stack | null): Hero {
  return typeof spot === "number"
    ? {
        ...hero,
        pockets: hero.pockets.map((old, index) =>
          index === spot ? stack : old
        ),
      }
    : { ...hero, worn: { ...hero.worn, [spot]: stack?.id ?? null } };
}

/** Swaps what two spots hold; nothing happens where a piece does not fit. */
export function move(hero: Hero, from: Spot, to: Spot): Hero {
  const held = at(hero, from);
  const other = at(hero, to);
  if (from === to || !fits(held, to) || !fits(other, from)) {
    return hero;
  }
  return put(put(hero, from, other), to, held);
}

/** Puts a piece on, or takes it off into the first empty pocket. */
export function wear(hero: Hero, spot: Spot): Hero {
  const held = at(hero, spot);
  if (typeof spot !== "number") {
    const free = hero.pockets.indexOf(null);
    return free === -1 ? hero : move(hero, spot, free);
  }
  const body = held ? items[held.id]?.place : undefined;
  return body ? move(hero, spot, body) : hero;
}

/** One piece less in a pocket. */
export function take(hero: Hero, pocket: number): Hero {
  const stack = hero.pockets[pocket];
  if (!stack) {
    return hero;
  }
  const count = (stack.count ?? 1) - 1;
  return put(hero, pocket, count > 0 ? { ...stack, count } : null);
}

/** What wearing a piece would change, against what is worn there now. */
export function changesOf(hero: Hero, id: string) {
  const item = items[id];
  if (!item?.place) {
    return [];
  }
  const now = hero.worn[item.place];
  const old = now === null || now === id ? undefined : items[now]?.stats;
  return attributes
    .map(({ id: key }) => ({
      id: key,
      by: (item.stats?.[key] ?? 0) - (old?.[key] ?? 0),
    }))
    .filter(({ by }) => by !== 0);
}

const talentOf = (id: TalentId) => talents.find((talent) => talent.id === id);

/** A node opens once one of the nodes above it was learned. */
export function isOpen(ranks: Ranks, id: TalentId) {
  const after: readonly TalentId[] = talentOf(id)?.after ?? [];
  return after.length === 0 || after.some((parent) => ranks[parent] > 0);
}

export function canLearn(hero: Hero, id: TalentId, level: number) {
  return (
    hero.ranks[id] < (talentOf(id)?.ranks ?? 0) &&
    isOpen(hero.ranks, id) &&
    talentsLeft(hero, level) > 0
  );
}

export function learn(hero: Hero, id: TalentId, level: number): Hero {
  return canLearn(hero, id, level)
    ? { ...hero, ranks: { ...hero.ranks, [id]: hero.ranks[id] + 1 } }
    : hero;
}

/** What one cast sets off, from the talents and its place in the row. */
export interface Plan {
  /** More spells beside the first. */
  forks: number;
  echoes: number;
  /** Jumps to the next target. */
  jumps: number;
  /** Times the roots sting. */
  stings: number;
  /** Radius of the ring of petals; 0 for none. */
  ring: number;
  owls: number;
  /** Mana that comes back. */
  siphon: number;
  moonfire: number;
  hasStars: boolean;
  /** Spells of the last nodes, by their row, set down all around. */
  finale: number[];
}

/** `shown` is a talent that is being tried, so its turn always comes. */
export function planCast(ranks: Ranks, turn: number, shown?: TalentId): Plan {
  const isTurn = (id: TalentId, every: number) =>
    ranks[id] > 0 && (shown === id || turn % every === 0);
  return {
    forks: ranks.fork,
    echoes: ranks.echo,
    jumps: ranks.chain,
    stings: ranks.thorns * 3,
    ring: ranks.bloom * 60,
    owls: ranks.owl,
    siphon: ranks.siphon * 7,
    moonfire: ranks.moonfire,
    hasStars: ranks.fury > 0,
    finale: [
      ...(isTurn("tempest", 3) ? [0, 0, 0, 0] : []),
      ...(isTurn("spring", 4) ? [1, 1, 1, 1] : []),
      ...(isTurn("eclipse", 5) ? [3, 7] : []),
    ],
  };
}
