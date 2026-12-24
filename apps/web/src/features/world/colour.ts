export type Recolour = (r: number, g: number, b: number) => number[];
type Hsl = [hue: number, saturation: number, lightness: number];

function toHsl(r: number, g: number, b: number): Hsl {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const lightness = (max + min) / 2;
  const chroma = max - min;
  if (chroma === 0) {
    return [0, 0, lightness];
  }
  const saturation = chroma / (1 - Math.abs(2 * lightness - 1));
  let hue = (r - g) / 255 / chroma + 4;
  if (max === r / 255) {
    hue = ((g - b) / 255 / chroma + 6) % 6;
  } else if (max === g / 255) {
    hue = (b - r) / 255 / chroma + 2;
  }
  return [hue * 60, saturation, lightness];
}

function toRgb(hue: number, saturation: number, lightness: number) {
  const s = Math.min(1, Math.max(0, saturation));
  const l = Math.min(1, Math.max(0, lightness));
  const channel = (offset: number) => {
    const k = (offset + (((hue % 360) + 360) % 360) / 30) % 12;
    const value =
      l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255);
  };
  return [channel(0), channel(8), channel(4)];
}

const code = (r: number, g: number, b: number) => r * 65_536 + g * 256 + b;
const split = (value: number) => [
  Math.floor(value / 65_536),
  Math.floor(value / 256) % 256,
  value % 256,
];
const parse = (colours: string) =>
  colours.split(" ").map((colour) => Number.parseInt(colour, 16));

// The feather ramps as drawn, one per candidate, dark to light.
const FEATHERS = [
  parse("362237 61403c 90543c bf784a df9e62"),
  parse("5f57aa 7d76bb 8c85c2 b6add3 d4c7da"),
  parse("292630 3e3948 57515f 76707e 9b95a3"),
  parse("302a55 4e4978 6f6991 9086a2 b4a8b8"),
];
/** Five painted steps per material. Shadows lean cool and lit edges warm. */
export const dyes = [
  { name: "Natural", hue: null, ink: "#c18b58", ramp: [] },
  {
    name: "Violet",
    hue: 268,
    ink: "#a57cff",
    ramp: parse("271948 473286 7853be b07af2 f5b9ff"),
  },
  {
    name: "Teal",
    hue: 188,
    ink: "#43dfdf",
    ramp: parse("142341 164066 147688 27b9b3 97ffdd"),
  },
  {
    name: "Rose",
    hue: 350,
    ink: "#f36180",
    ramp: parse("341c42 69244c ad364f e96863 ffb586"),
  },
  {
    name: "Moss",
    hue: 96,
    ink: "#a1cd50",
    ramp: parse("142939 215040 488049 93b746 e0ed82"),
  },
  {
    name: "Gold",
    hue: 42,
    ink: "#fac14c",
    ramp: parse("392035 79362d c66a24 f6af34 fff296"),
  },
];
const accents = [
  parse("2d1b2b 57302e 784934 a96540 c89056"),
  parse("272171 293ab7 2a55d6 3b95f2"),
  parse("81551f ac7624 d89e28 ffce35 fff092"),
  parse("d77422 f0ad36 eec292"),
];
export const ACCENTS = ["Satchel", "Scarf", "Eyes & talons", "Eyes & talons"];

export function owlColours(
  owl: number,
  feather: number | null,
  bag: number | null
): Recolour {
  const replacements = new Map<number, number[]>();
  const paint = (keys: number[] | undefined, hue: number | null) => {
    const ramp = dyes.find((dye) => dye.hue === hue)?.ramp;
    if (!keys || !ramp || ramp.length === 0) {
      return null;
    }
    for (const [step, key] of keys.entries()) {
      const target = ramp[Math.round((step * 4) / (keys.length - 1))];
      if (target !== undefined) {
        replacements.set(key, split(target));
      }
    }
    return ramp;
  };
  const ramp = paint(FEATHERS[owl], feather);
  if (owl === 3 && ramp) {
    for (const [i, colour] of parse(
      "393363 443c6d 565186 635d83 656099 7d7799 9d93ad aca1b8"
    ).entries()) {
      replacements.set(colour, split(ramp[Math.floor(i / 2) + 1] ?? colour));
    }
  }
  paint(accents[owl], bag);
  return (r, g, b) => replacements.get(code(r, g, b)) ?? [r, g, b];
}

export type PaletteId = "academy" | "harvest" | "snowfall" | "moonlit";

/** What a colour paints. */
export type Material =
  | "leaf"
  | "land"
  | "stone"
  | "wall"
  | "wood"
  | "gold"
  | "violet"
  | "rose"
  | "water";

/**
 * Seven steps from shade to light for every material. Shadows turn cool and
 * lights warm, and neighbours share their darkest step, so a scene holds
 * together. A roof stays one roof, which the nearest colour cannot promise.
 */
export const palettes: Record<
  PaletteId,
  { name: string; ramps: Record<Material, number[]> }
> = {
  academy: {
    name: "Academy",
    ramps: {
      leaf: parse("12182e 173a3c 1f5c45 38803f 66a33f a3c653 dff08a"),
      land: parse("2f5a3c 41723d 588a42 74a24a 93b757 b4cb6d d7e192"),
      stone: parse("1f1a33 3c3650 5f5670 837890 a99fad cdc5c8 efe9de"),
      wall: parse("2a1a2c 5b3f48 8d6a5f ba9478 dcbf95 f1dfb8 fff6dc"),
      wood: parse("26142a 482333 6d3730 93502f b87036 d8964a f0bf72"),
      gold: parse("6d3730 a5561f d58222 f7ad30 ffce4a ffe88a fff9d2"),
      violet: parse("1a1547 2c2a78 3f46a8 5a6cd0 8494e6 b4bff4 e6e9ff"),
      rose: parse("2a1036 581645 8c1f58 bf3868 e4617c f896a0 ffcfc6"),
      water: parse("10264f 164a86 1b75bd 36a5e0 6bcbee a8e8f4 e8fdff"),
    },
  },
  harvest: {
    name: "Harvest",
    ramps: {
      leaf: parse("2a1830 5a1f33 96302f c9502c e87f2f f7b03e ffdf76"),
      land: parse("3a4632 535f33 717a38 929543 b8b152 dccf68 f6ea9c"),
      stone: parse("2a1830 4a3648 6b5260 8e7278 b29690 d2bba8 f0dfc6"),
      wall: parse("2a1830 5a3a44 8a5f54 b98a68 dcb688 f0d7a8 fff3d0"),
      wood: parse("2a1830 43222f 653232 874733 a96039 c98148 e3a766"),
      gold: parse("653232 8f4329 c4641f ec8f26 ffb836 ffd960 fff5b8"),
      violet: parse("14233b 1a3f52 1f6066 2f8478 58a888 96cb9c d3eab9"),
      rose: parse("2a1830 56182f 86203a b9323f dd5546 f28560 ffbb8a"),
      water: parse("14233b 17435c 1d6a7c 2f9798 5cc2ab a3e3c4 e8fbe0"),
    },
  },
  snowfall: {
    name: "Snowfall",
    ramps: {
      leaf: parse("141c3c 1d3a56 2a5e6e 4a8a90 86b8bd c6e3e6 ffffff"),
      land: parse("8fa6d4 a9bee4 c3d5f0 d8e5f7 e6effb f3f8fe ffffff"),
      stone: parse("1c2146 3a4372 5d6a9c 8391bf a9b7d9 cedaee f3f8ff"),
      wall: parse("241a3a 4f3d5a 82697c b3989c d9c5bd f1e5d8 fffaf0"),
      wood: parse("1d1533 38223f 57344a 7a4a50 a0675a c58c6e e3b794"),
      gold: parse("6f3040 9c4635 d06e2c f49a32 ffc046 ffdf72 fff7c4"),
      violet: parse("1a1a48 2b2f78 3f4fa8 5b78cf 86a5e6 bcd1f5 eef5ff"),
      rose: parse("2c1238 5c1c48 962b52 cc4358 ec6d68 fba088 ffd3b5"),
      water: parse("1b2f66 2b559a 3d82c4 62afe0 98d5f2 c9effb f4fdff"),
    },
  },
  moonlit: {
    name: "Moonlit",
    ramps: {
      leaf: parse("0c1030 10244a 163f5e 1f6272 2f8a85 58b596 a5e3b0"),
      land: parse("15214d 1b3260 234775 2e5f88 3f7a97 5c99a5 8abcb4"),
      stone: parse("0c1030 232453 3b3c75 575a97 7a80b6 a2aad2 d3daf0"),
      wall: parse("0c1030 2b2657 4d4180 7462a3 a089c0 ccb8d8 f3e7ee"),
      wood: parse("0c1030 241a45 3c2857 5a3a68 7c5076 a26f82 c89893"),
      gold: parse("6b2a4a 8f3a48 c95a38 f08a2e ffb43a ffd75f fff4b0"),
      violet: parse("160f42 2c1c6e 47309c 6a4cc6 9473e4 c0a1f6 ebd6ff"),
      rose: parse("1e0d3c 481456 7d1f6c b8347f e55b92 fb92ab ffcdcb"),
      water: parse("0b1b4a 123a7c 1a62ae 2a91d2 52c3e8 98ebf2 e6fffb"),
    },
  },
};

export const hex = (colour: number) =>
  `#${colour.toString(16).padStart(6, "0")}`;

/** Darkest and lightest shade each material is drawn in, 0–1. */
const SHADES: Record<Material, [number, number]> = {
  leaf: [0.08, 0.6],
  land: [0.24, 0.73],
  stone: [0.19, 0.82],
  wall: [0.12, 0.88],
  wood: [0.07, 0.58],
  gold: [0.3, 0.88],
  violet: [0.09, 0.56],
  rose: [0.1, 0.58],
  water: [0.15, 0.85],
};

const shade = (r: number, g: number, b: number) =>
  (r * 0.3 + g * 0.59 + b * 0.11) / 255;

/** Gold, wood and plaster share their hues and differ in strength. */
function warmOf(hue: number, saturation: number, light: number): Material {
  if (hue >= 64 && hue < 350) {
    return "wall";
  }
  if (hue > 28 && hue < 64 && saturation > 0.62 && light > 0.42) {
    return "gold";
  }
  return saturation > 0.34 && light < 0.66 ? "wood" : "wall";
}

/** What a drawn colour stands for, going by its hue. */
function materialOf([hue, saturation]: Hsl, light: number): Material {
  if (hue > 64 && hue < 200 && saturation > 0.1) {
    return hue > 158 && saturation > 0.42 && light > 0.34 ? "water" : "leaf";
  }
  if (hue >= 200 && hue < 240 && saturation > 0.3) {
    return "water";
  }
  if (hue >= 240 && hue < 306 && saturation > 0.26) {
    return "violet";
  }
  if (hue >= 306 && hue < 350 && saturation > 0.34) {
    return "rose";
  }
  return warmOf(hue, saturation, light);
}

/** Repaints the lane in a palette, with only the colours it allows. */
export function paletteColours(id: PaletteId, isLand = false): Recolour {
  return (r, g, b) => {
    if (id === "academy") {
      return [r, g, b];
    }
    const drawn = toHsl(r, g, b);
    const light = shade(r, g, b);
    let material = materialOf(drawn, light);
    if (isLand) {
      material = material === "leaf" ? "land" : "stone";
    }
    const [low, high] = SHADES[material];
    const step = Math.round(((light - low) / (high - low)) * 6);
    const colour = palettes[id].ramps[material][Math.min(6, Math.max(0, step))];
    return colour === undefined ? [r, g, b] : split(colour);
  };
}

/** Turns every vivid colour of a creature to one hue. */
export function tintColours(hue: number): Recolour {
  return (r, g, b) => {
    const [from, saturation, lightness] = toHsl(r, g, b);
    const isBody = from > 170 && from < 280 && saturation > 0.12;
    return isBody ? toRgb(hue, saturation * 0.92, lightness) : [r, g, b];
  };
}

// The blue liquid drawn in the cauldrons.
const BREW = new Set(parse("12286d 154a9f 1b75cd 41aaf4 a0e2ff"));
/** Tints the brew, so the pot matches the feathers. */
export function brewColours(hue: number): Recolour {
  return (r, g, b) => {
    if (!BREW.has(code(r, g, b))) {
      return [r, g, b];
    }
    const [, saturation, lightness] = toHsl(r, g, b);
    return toRgb(hue, saturation, lightness);
  };
}
