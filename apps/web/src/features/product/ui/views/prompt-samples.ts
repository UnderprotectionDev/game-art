import { assets, collections, emberwood, families } from "./collections";

export const prompts = [
  {
    name: "Heroes",
    prompt: "A fox knight in a red hood",
    pattern:
      /\b(?:heroes?|hero|fox|scout|knight|character)\b|tilki|kahraman|şövalye|karakter/iu,
    variants: [
      /sword|blade|kılıç/iu,
      /shield|guard|kalkan/iu,
      /spear|lance|mızrak/iu,
      /hammer|çekiç/iu,
    ],
    choices: emberwood.slice(0, 4),
  },
  ...[...families.slice(1), families[0]].map((f) => ({
    ...f,
    choices: assets.filter((a) => a.path.startsWith(f.dir)),
  })),
  {
    name: "Trees",
    prompt: "A maple tree in autumn",
    pattern: /\b(?:trees?|oak|spruce|maple|cherry)\b|ağaç/iu,
    variants: [/oak/iu, /spruce/iu, /maple/iu, /cherry/iu],
    choices: emberwood.slice(4, 8),
  },
  {
    name: "Relics",
    prompt: "Magic relics with a spellbook",
    pattern:
      /\b(?:relics?|keys?|rings?|compass|spellbook|book)\b|anahtar|yüzük|pusula|kitap/iu,
    variants: [
      /\bkeys?\b|anahtar/iu,
      /\brings?\b|yüzük/iu,
      /compass|pusula/iu,
      /book|kitap/iu,
    ],
    choices: [assets[0], assets[4], assets[5], assets[6]],
  },
  {
    name: "Loot",
    prompt: "Dungeon loot with a crystal",
    pattern:
      /loot|crystal|boots?|scroll|dagger|kristal|çizme|parşömen|hançer/iu,
    variants: [
      /crystal|kristal/iu,
      /boot|çizme/iu,
      /scroll|parşömen/iu,
      /dagger|hançer/iu,
    ],
    choices: [assets[1], assets[2], assets[3], assets[8]],
  },
  {
    name: "Forest",
    prompt: "A moss cottage in the forest",
    pattern: /\b(?:forest|cottage|village|house|hut)\b|orman|kulübe/iu,
    variants: [/moss|green/iu, /red/iu, /blue/iu, /witch/iu],
    choices: collections.Forest.slice(0, 4),
  },
  {
    name: "Kitchen",
    prompt: "A slice of strawberry cake",
    pattern: /\b(?:kitchen|cake|dessert|pastry|pie|flan)\b|tatlı|pasta/iu,
    variants: [/pie/iu, /strawberry/iu, /chocolate/iu, /flan/iu],
    choices: collections.Kitchen.slice(43, 47),
  },
  {
    name: "Space",
    prompt: "A fast space interceptor",
    pattern:
      /\b(?:space|ship|spaceship|starfighter|freighter|interceptor|shuttle)\b|uzay/iu,
    variants: [/fighter/iu, /freighter/iu, /interceptor/iu, /shuttle/iu],
    choices: collections.Space.slice(0, 4),
  },
];
export function matchSample(text: string) {
  const index = prompts.findIndex((p) => p.pattern.test(text));
  if (index === -1) {
    return null;
  }
  const sample = prompts[index];
  const match = sample.variants.findIndex((pattern) => pattern.test(text));
  return { index, slot: Math.max(0, match) };
}

export function sampleChoices(sample: (typeof prompts)[number], text: string) {
  if (sample.name !== "Potion") {
    return sample.choices;
  }
  const tone = [
    { color: "blue", pattern: /blue|sapphire|mavi/iu },
    { color: "violet", pattern: /violet|purple|amethyst|mor/iu },
  ].find((t) => t.pattern.test(text));
  if (!tone) {
    return sample.choices;
  }
  return sample.choices.map((asset) => ({
    ...asset,
    path: `${asset.path}-${tone.color}`,
  }));
}
