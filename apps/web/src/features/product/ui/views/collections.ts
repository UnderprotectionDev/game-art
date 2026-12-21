const objects = [
  "Key",
  "Crystal",
  "Boots",
  "Scroll",
  "Ring",
  "Compass",
  "Spellbook",
  "Sun",
  "Dagger",
];
export const families = [
  {
    name: "Chest",
    dir: "chests",
    prompt: "A brass treasure chest",
    pattern: /\b(?:chests?|treasure|coffers?)\b|sand[ıi]k|hazine/iu,
    variants: [
      /teal|green|jade|yeşil/iu,
      /brass|red|ruby|kırmızı/iu,
      /gold|black|altın/iu,
      /blue|white|mavi/iu,
    ],
  },
  {
    name: "Lantern",
    dir: "lights",
    prompt: "A glowing lantern",
    pattern: /\b(?:lanterns?|lamps?)\b|fener|lamba|^lights?$/iu,
    variants: [
      /brass|amber/iu,
      /blue|cyan|silver|mavi/iu,
      /purple|violet|amethyst|mor/iu,
      /red|gold|altın/iu,
    ],
  },
  {
    name: "Potion",
    dir: "potions",
    prompt: "A ruby potion bottle",
    pattern: /\b(?:potions?|elixirs?|bottles?|vials?)\b|iksir|şişe/iu,
    variants: [/round/iu, /flask|triangle/iu, /heart|kalp/iu, /wing|kanat/iu],
  },
];
export const assets = [
  ...objects.map((name, i) => ({
    name,
    group: "Objects",
    path: `items/0${i + 1}`,
  })),
  ...families.flatMap(({ dir, name }) =>
    [1, 2, 3, 4].map((n) => ({
      name: `${name} 0${n}`,
      group: name === "Chest" ? "Chests" : `${name}s`,
      path: `${dir}/0${n}`,
    }))
  ),
];

function collection(group: string, directory: string, rows: string[]) {
  return rows
    .flatMap((row) => row.split("|"))
    .map((name, i) => ({ name, group, path: `${directory}/${i + 1}` }));
}

export const collections = {
  Forest: collection("Forest", "grove", [
    "Moss cottage|Red cottage|Blue cottage|Witch house|Straw hut|Watchtower|Ruined arch|Fountain|Windmill|Gazebo",
    "Stone bridge|Well|Mine|Tent|Circus tent|Campfire|Signpost|Stump|Boulder|Waterfall",
    "Pine|Oak|Maple|Cherry tree|Wisteria|Willow|Palm|Birch|Flowering tree|Frost tree",
    "Berry bush|Blueberries|Hydrangeas|Sunflowers|Roses|Lilies|Lavender|Toadstools|Glowcaps|Fern",
    "Stones|Mossy rocks|Gold ore|Ice crystals|Violet crystals|Emeralds|Rubies|Diamond|Moss island|Rock pool",
  ]),
  Kitchen: collection("Kitchen", "pantry", [
    "Apple|Strawberry|Bilberries|Grapes|Orange|Peach|Cherries|Bananas|Watermelon|Melon",
    "Tomato|Corn|Carrots|Potatoes|Onion|Garlic|Pepper|Broccoli|Aubergine|Lettuce",
    "Wheat|Rice|Eggs|Milk|Cheddar|Brie|Butter|Jam|Honey|Mushrooms",
    "Ramen|Sushi|Bento|Sandwich|Pizza|Taco|Pancakes|Breakfast|Salad|Latte",
    "Bread|Croissant|Cinnamon roll|Pie|Strawberry cake|Chocolate cake|Flan|Fruit tart|Ice pop|Sundae",
  ]),
  Space: collection("Space", "orbit", [
    "Starfighter|Freighter|Interceptor|Shuttle|Rocket|Satellite|Rover|Warp drive|Scout|Cruiser",
    "Terra|Lava planet|Ring planet|Moon|Orbital station|Space lab|Observatory|Radar dish|Galaxy|Exoplanet",
    "Ion engine|Thruster|Chip|Battery|Blue shard|Red shard|Amber ore|Reactor|Server|Terminal",
    "Solar panel|Fuel cell|Robot arm|Fabricator|Oxygen tanks|Drill|Assembly line|Fusion core|Teleporter|Star map",
    "Pulse gun|Plasma cannon|Blaster|Beam emitter|Jetpack|Scanner|Radio|Grapple|Sensor|Toolbox",
  ]),
  Transit: collection("Transit", "transit", [
    "Red coupe|Taxi|Rally car|Vintage car|Convertible",
    "Fire engine|School bus|Cement mixer|Tractor|Ambulance",
    "Bulldozer|Excavator|Forklift|Dump truck|Delivery van",
    "Sailboat|Pirate ship|Submarine|Speedboat|Tugboat",
    "Helicopter|Propeller plane|Balloon|Steam engine|Scooter",
  ]),
  Loot: assets,
};

export const catalogue = Object.values(collections).flat();

export const emberwood = collection("Emberwood", "emberwood", [
  "Fox Blade|Fox Guard|Fox Lance|Fox Hammer",
  "Green oak|Blue spruce|Fire maple|Pink cherry",
  "Gatehouse|Hillside inn|Windmill|Watchtower",
  "Toadstools|Bonfire|Ice shards|Gold cache",
]);
