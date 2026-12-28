export type Recolour = (r: number, g: number, b: number) => number[];
type Hsl = [hue: number, saturation: number, lightness: number];

export function toHsl(r: number, g: number, b: number): Hsl {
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
/** Red, green and blue of a colour. */
export const split = (value: number) => [
  Math.floor(value / 65_536),
  Math.floor(value / 256) % 256,
  value % 256,
];
export const parse = (colours: string) =>
  colours.split(" ").map((colour) => Number.parseInt(colour, 16));

// The feather ramps as drawn, one per candidate, dark to light.
const FEATHERS = [
  parse("362237 61403c 90543c bf784a df9e62"),
  parse("5f57aa 7d76bb 8c85c2 b6add3 d4c7da"),
  parse("292630 3e3948 57515f 76707e 9b95a3"),
  parse("302a55 4e4978 6f6991 9086a2 b4a8b8"),
];
/** The same feathers as drawn in flight, five exact steps each. */
const FLIGHT_FEATHERS = [
  parse("452339 783c34 aa5b3c e39755 ffce83"),
  parse("40366c 7267ac aca5da dad6f4 fff9ec"),
  parse("302b42 514961 766b81 a69b9c e4d8ca"),
  parse("37315b 575180 837bb2 b9b3dd f1e7dc"),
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
export function owlColours(owl: number, feather: number | null): Recolour {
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
  paint(FLIGHT_FEATHERS[owl], feather);
  if (owl === 3 && ramp) {
    for (const [i, colour] of parse(
      "393363 443c6d 565186 635d83 656099 7d7799 9d93ad aca1b8"
    ).entries()) {
      replacements.set(colour, split(ramp[Math.floor(i / 2) + 1] ?? colour));
    }
  }
  return (r, g, b) => replacements.get(code(r, g, b)) ?? [r, g, b];
}

export const hex = (colour: number) =>
  `#${colour.toString(16).padStart(6, "0")}`;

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

/** Moves the vivid colours of one part of the hue circle to another hue. */
export function swapColours({
  from,
  to,
  hue,
  above,
}: {
  from: number;
  to: number;
  hue: number;
  above: number;
}): Recolour {
  return (r, g, b) => {
    const [drawn, saturation, lightness] = toHsl(r, g, b);
    const isPart = drawn >= from && drawn <= to && saturation > above;
    return isPart ? toRgb(hue, saturation, lightness) : [r, g, b];
  };
}
