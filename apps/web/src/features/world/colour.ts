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
const toHex = (channels: number[]) =>
  `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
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
const BROWN = new Set(FEATHERS[0]);
const BAG = new Set(parse("2d1b2b 57302e 784934 a96540 c89056"));

/** What the spoken edit changes on each candidate. */
export const ACCENTS = ["bag", "scarf", "eyes and claws", "eyes and claws"];

function isAccent(owl: number, key: number, [hue, saturation, light]: Hsl) {
  if (owl === 0) {
    return BAG.has(key);
  }
  return owl === 1
    ? hue > 205 && hue < 246 && saturation > 0.5
    : hue > 24 && hue < 52 && saturation > 0.6 && light < 0.66;
}

/** Moves feathers and accent to new hues, keeping every shade step. */
export function owlColours(
  owl: number,
  feather: number | null,
  bag: number | null
): Recolour {
  return (r, g, b) => {
    const key = code(r, g, b);
    const colour = toHsl(r, g, b);
    const [hue, saturation, lightness] = colour;
    if (isAccent(owl, key, colour)) {
      return bag === null ? [r, g, b] : toRgb(bag, 0.62, lightness);
    }
    // The pale candidates carry their feathers in violet greys.
    const isPale =
      hue > 235 && hue < 345 && saturation < 0.4 && lightness > 0.15;
    if (feather === null || !(owl === 0 ? BROWN.has(key) : isPale)) {
      return [r, g, b];
    }
    return toRgb(feather, 0.56, lightness * (lightness > 0.6 ? 0.92 : 1.04));
  };
}

/** The feather ramp before and after, as the variant tool lists it. */
export function featherMap(owl: number, feather: number | null) {
  const recolour = owlColours(owl, feather, null);
  return (FEATHERS[owl] ?? []).map((value) => {
    const [r = 0, g = 0, b = 0] = split(value);
    return { from: toHex([r, g, b]), to: toHex(recolour(r, g, b)) };
  });
}

export type PaletteId = "academy" | "ember" | "frost" | "moss";

export const palettes: Record<PaletteId, { name: string; colours: string[] }> =
  {
    academy: {
      name: "Academy 16",
      colours:
        "#0d0b18 #352d48 #63587a #978ca6 #d2cad2 #f5dcb2 #60242a #a45128 #f59639 #ffc435 #2b5c4f #4d8459 #86b26a #3868c9 #c42a6e #34b9a1".split(
          " "
        ),
    },
    ember: {
      name: "Ember 16",
      colours:
        "#1c1424 #3a2436 #8c2a3c #b8452a #e8782e #f8b048 #ffe9c0 #7a4630 #6a642e #a2923a #d2b654 #54465a #857484 #b9aaa6 #24606c #58b0a4".split(
          " "
        ),
    },
    frost: {
      name: "Frost 16",
      colours:
        "#141a2e #1f3d4a #2f6560 #5f9a88 #9abcdc #c0d8ec #e0eefa #ffffff #47506e #7782a2 #58304a #9a6246 #f2b24a #ffe7a6 #3558a0 #b8405e".split(
          " "
        ),
    },
    moss: {
      name: "Moss 16",
      colours:
        "#17201f #1f4a3a #2f7a48 #5a9c44 #84bc50 #c2dc6a #565a58 #8a8c80 #c2bfa6 #5c3826 #a0683a #f0b040 #fff0c0 #8a3428 #c85c3c #2e8a84".split(
          " "
        ),
    },
  };

type Material =
  | "leaf"
  | "land"
  | "stone"
  | "wall"
  | "wood"
  | "gold"
  | "violet"
  | "rose"
  | "water";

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

/**
 * Seven steps from shade to light for every material, each a colour of the
 * palette by its index in base 16. Stone stays stone and a roof stays one
 * roof, which picking the nearest colour cannot promise.
 */
const RAMPS: Record<Exclude<PaletteId, "academy">, Record<Material, string>> = {
  ember: {
    leaf: "0123345",
    land: "8899aaa",
    stone: "01bbccd",
    wall: "01bcdd6",
    wood: "0117734",
    gold: "1734556",
    violet: "01eeeff",
    rose: "0122334",
    water: "0eeff66",
  },
  frost: {
    leaf: "0112236",
    land: "4445567",
    stone: "0889945",
    wall: "0889567",
    wood: "00aabbc",
    gold: "abbccdd",
    violet: "008ee44",
    rose: "00aafff",
    water: "0ee4467",
  },
  moss: {
    leaf: "0112235",
    land: "1223445",
    stone: "0666778",
    wall: "066788c",
    wood: "0099aab",
    gold: "9aabbcc",
    violet: "011fff8",
    rose: "00dddee",
    water: "01fffcc",
  },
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
  const allowed = palettes[id].colours.map((colour) =>
    split(Number.parseInt(colour.slice(1), 16))
  );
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
    const index = RAMPS[id][material][Math.min(6, Math.max(0, step))] ?? "0";
    return allowed[Number.parseInt(index, 16)] ?? [r, g, b];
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
