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
        "#0d0b18 #2e2041 #43355c #7c7089 #a99aa5 #f5dcb2 #60242a #a45128 #f59639 #ffc435 #22357c #3868c9 #76abf9 #136378 #34b9a1 #9958bf".split(
          " "
        ),
    },
    ember: {
      name: "Ember 16",
      colours:
        "#1a1010 #342020 #563232 #784343 #9a5454 #bc6565 #de7676 #ffb385 #2a1408 #5c2a10 #8f4418 #c96224 #ff7b38 #ffc93c #ffe9a8 #fff6e0".split(
          " "
        ),
    },
    frost: {
      name: "Frost 16",
      colours:
        "#0c1220 #16233c #22395c #30527e #4370a0 #5f92bf #86b4d8 #b4d5ea #e2f3fb #ffffff #3b3560 #5d5490 #8a80c0 #bdb4e6 #3ccbea #aef2ff".split(
          " "
        ),
    },
    moss: {
      name: "Moss 8",
      colours:
        "#10180f #20301c #38502a #587238 #84984a #b6bc6a #e2dc9c #fbf6d8".split(
          " "
        ),
    },
  };

/** Maps every colour to the closest one the palette allows. */
export function paletteColours(id: PaletteId): Recolour {
  const allowed = palettes[id].colours.map((colour) =>
    split(Number.parseInt(colour.slice(1), 16))
  );
  return (r, g, b) => {
    let best = allowed[0] ?? [r, g, b];
    let closest = Infinity;
    for (const colour of allowed) {
      const [red = 0, green = 0, blue = 0] = colour;
      // Brightness carries the shape of pixel art, so it weighs the most.
      const light = 0.3 * (r - red) + 0.59 * (g - green) + 0.11 * (b - blue);
      const gap =
        light ** 2 * 3 +
        (r - red) ** 2 * 0.3 +
        (g - green) ** 2 * 0.3 +
        (b - blue) ** 2 * 0.3;
      if (gap < closest) {
        closest = gap;
        best = colour;
      }
    }
    return best;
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
