import { parse, split, toHsl } from "./colour";
import type { Recolour } from "./colour";

export type PaletteId =
  | "academy"
  | "farm"
  | "cherry"
  | "lagoon"
  | "lavender"
  | "autumn"
  | "rain"
  | "frost"
  | "dunes"
  | "moon";

/** What a colour paints. */
export type Material =
  | "grass"
  | "path"
  | "fir"
  | "tree"
  | "bush"
  | "flower"
  | "water"
  | "roof"
  | "shop"
  | "wall"
  | "wood"
  | "light";

/** Ramp a tree of the lane wears; neighbours take turns. */
export type Coat = "fir" | "tree" | "bush";

export interface Palette {
  name: string;
  /** Outline, then the deep and the soft half of every contact shadow. */
  ink: number[];
  /** Trees along the lane, from back to front, over and over. */
  mix: Coat[];
  /** Seven steps from shade to light for every material. */
  ramps: Record<Material, number[]>;
}

/**
 * Ten places, each with its own light. The ground is calm and holds the middle
 * values, the paving stands off it by hue and value, one roof is the contrast
 * and the other the accent, and windows are the brightest warm spot. Shadows
 * turn cool, lights turn warm.
 */
export const palettes: Record<PaletteId, Palette> = {
  // The lane as drawn: dusk-green lawn, violet and magenta roofs.
  academy: {
    name: "Academy",
    ink: parse("0c0c1b 0c142e 122046"),
    mix: ["fir"],
    ramps: {
      grass: parse("1f4a48 2b5c4f 397055 4d8459 669a5e 86b26a acca80"),
      path: parse("352d48 4a4060 63587a 7c7190 978ca6 b3a9bb d2c8d2"),
      fir: parse("06061b 0c2d3f 0f4545 1e4248 396648 54964e 6cb75a"),
      tree: parse("091839 093045 0c3f48 0f5a51 248d5d 72db75 b7cc66"),
      bush: parse("06061b 0c363f 1e4248 2d5145 487e4b 54964e 6cb75a"),
      flower: parse("2d093c 513372 8445b4 a865cc d878de cc93c6 ffd5f3"),
      water: parse("0f0921 0c2a5d 0c518d 1e8796 36a5b0 72d5bd c8f4e0"),
      roof: parse("180c33 301269 3c1872 5e2a80 843675 a85a80 ba7b75"),
      shop: parse("2d093c 4e0954 660c63 8a126f ba1e78 d82a7e f63c84"),
      wall: parse("391e33 60426c 81697b ba7b75 dbba90 ffcc84 ffedc4"),
      wood: parse("2d1227 512427 873c39 96452d ba4e24 e47545 f39963"),
      light: parse("a54e2a cf6f2a f3902a ffae39 ffcc3f ffed8a fff9c8"),
    },
  },
  // High summer at noon: juicy grass, straw paths, red barns, one blue roof.
  farm: {
    name: "Apple farm",
    ink: parse("17102a 163a48 1d5a50"),
    mix: ["fir", "tree", "fir"],
    ramps: {
      grass: parse("1f6a3c 2f8440 459c3e 62b43e 82c84a a8da5c d8ee86"),
      path: parse("80502e a66c36 c0883c d8a248 eabc60 f6d684 ffeeb8"),
      fir: parse("0e1c36 103650 125444 1c7a42 3f9a34 8ccc3c d6ec6c"),
      tree: parse("16283a 1a4a38 2c7034 529a30 86bc34 c4de4c f0f48c"),
      bush: parse("102c38 145040 237440 3f9a40 72bc42 b4dc50 e8f284"),
      flower: parse("5c1436 98203a cc2e3a ee5440 ff8a5e ffc4a0 fff2e4"),
      water: parse("143c68 1a6098 268cc0 42b4dc 7ad4ec b6eef6 f0fdff"),
      roof: parse("3e1030 6e1830 a0282e cc3e2e e85e38 f88e54 ffc48c"),
      shop: parse("16244a 1e4070 2c648e 4488ac 6eb0c6 a4d6da def4ec"),
      wall: parse("50303a 84544a b48060 dcb07c f4d6a0 fdecc4 fffbe8"),
      wood: parse("2c1626 50282a 78382c a25230 c6763e e49e5c f8ca8a"),
      light: parse("8c3822 c46220 f09624 ffc432 ffe25e fff49e fffde2"),
    },
  },
  // Blossom week: rose crowns over young grass, slate roofs, one red gate.
  cherry: {
    name: "Cherry hill",
    ink: parse("1c1230 3a3a66 4a5c78"),
    mix: ["tree", "tree", "fir", "tree"],
    ramps: {
      grass: parse("34745c 46885c 60a25c 82bc60 a2d070 bee088 dcf0ae"),
      path: parse("6a5472 887090 a68c9e c4aab0 dac4c0 ecdcd2 fbf4ea"),
      fir: parse("0e2038 143c4c 1c5854 2e7858 569e60 9ccc70 def0a2"),
      tree: parse("30123c 74225a b43a74 e0668e f590aa ffbeca ffecea"),
      bush: parse("48144c 842a74 bc4e98 e284b8 f6b2d0 ffd8e2 fff6f2"),
      flower: parse("9a4a1c cc8420 f0b830 ffdc54 fff090 fffbcc ffffff"),
      water: parse("1c4678 2870a4 3e9cc4 68c2da 9cdeea cef4f4 f8ffff"),
      roof: parse("121e48 1a3868 265a86 3c80a0 68a6b4 a2cccc dcf0e6"),
      shop: parse("40102a 74182e ac2c30 d84c34 f0784a fbae7a ffdeb6"),
      wall: parse("584060 84647c b29098 dabcb2 f2e0ce fcf4e6 ffffff"),
      wood: parse("2c1628 502638 763c42 9e5a4e c0805e dea87e f4d6ae"),
      light: parse("9a4426 d06e24 f69c2c ffc63c ffe268 fff4a8 fffee6"),
    },
  },
  // Trade wind and white shell sand: sea grass, coral and lagoon-blue roofs.
  lagoon: {
    name: "Coral bay",
    ink: parse("101634 14506a 1c7078"),
    mix: ["fir", "tree", "fir"],
    ramps: {
      grass: parse("14787a 1e8e84 32a48a 4cb894 6ccc9e 90dcaa bcecbe"),
      path: parse("b88468 d2a47c e6c498 f4dab2 fbeaca fff6e0 ffffff"),
      fir: parse("0a2240 0c4460 0c686c 14887a 40ac7c 94d87a e6f49a"),
      tree: parse("143252 1a5c54 2c844a 5ea842 98ca42 d0e45c f8f8a4"),
      bush: parse("4e1250 8a205e c43470 f05c88 ff90a4 ffc2bc ffecdc"),
      flower: parse("9e3c1e dc681e ff9e2c ffcc4c ffe984 fff8be ffffff"),
      water: parse("0c3e7c 1064aa 1c94ce 36bede 78dfe4 b8f4ec f0fff8"),
      roof: parse("50142e 8a223e c43c4a ec6256 ff8e6a ffba8e ffe2be"),
      shop: parse("0e305e 14528e 1e7cb8 38a8d6 70cce8 ace8f4 eafcff"),
      wall: parse("564c70 86809e b4aabe dcd4d6 f4eee6 fffcf4 ffffff"),
      wood: parse("362230 5e3e40 865e50 ac8064 cca480 e6c8a4 f8eacc"),
      light: parse("a2482a da7426 fca230 ffcc40 ffe66a fff6aa fffee8"),
    },
  },
  // Late sun over the fields: violet bloom, honey paths, terracotta tiles.
  lavender: {
    name: "Lavender",
    ink: parse("1c1032 34246a 4a3a84"),
    mix: ["fir", "fir", "tree"],
    ramps: {
      grass: parse("4e3c94 5e4aa2 735cb0 8a72c0 a088cc b8a2da d4c2ec"),
      path: parse("84502e aa7238 cc9a4c e4ba66 f4d48a fce9b6 fff8e0"),
      fir: parse("0e2036 143e42 1e6048 3a8450 6cac58 b0d06c ecee9c"),
      tree: parse("38262e 6c4a2c a0762e cca23a ecca54 fae686 fffbc8"),
      bush: parse("2e1662 502694 7642c0 a066de c696f2 e4c2fc faeeff"),
      flower: parse("5e1658 94287a c84498 ea74b2 fca6c8 ffd2de fff4f4"),
      water: parse("1c3a7e 2a60aa 4490cc 70badf a2dcea d2f2f2 f8ffff"),
      roof: parse("4c1a30 803032 b44e36 dc7440 f29e5a fcc888 ffeac2"),
      shop: parse("18284c 24446e 366892 5690b0 88b8ca c2dede eef8f2"),
      wall: parse("5e3e50 906864 bc907a e0c498 f6e4bc fef6da fffef4"),
      wood: parse("28162a 4c2a30 743e34 a05c3e c48452 e2ae76 f8daaa"),
      light: parse("984022 cc6a1e f49a28 ffc638 ffe262 fff4a2 fffde4"),
    },
  },
  // October: red and yellow maples among teal firs, on moss and slate.
  autumn: {
    name: "Red maples",
    ink: parse("16122a 24384a 34504a"),
    mix: ["tree", "fir", "tree", "bush", "tree", "fir"],
    ramps: {
      grass: parse("3e5a40 4e6e42 668444 869c4a a6b256 c8c46a e6dc92"),
      path: parse("322e4c 464468 605e84 7c7c9e 9a9cb8 bcbece e0e2e6"),
      fir: parse("0a1a30 0e3448 124e58 1e6a68 3a8a76 7eb68c cae0aa"),
      tree: parse("2e0e2a 6a1430 a4222e d83a28 f4662c ffa03e ffde78"),
      bush: parse("44202a 86421e c4761e eea42a ffcc42 ffe878 fffac4"),
      flower: parse("301652 562880 7e42ae a668d0 ca96e6 e6c4f4 fbf0fd"),
      water: parse("12305c 1c5480 2e7ea0 50a6b8 86cacc bce6de effaf2"),
      roof: parse("10183a 16305e 1e4a7c 2c6a9a 5494b4 94c0c8 d6e8dc"),
      shop: parse("2c1038 521850 80285e b03c66 d0606e ec9486 fccab0"),
      wall: parse("462a3c 78505a a87a5a d4a876 f0d09c fce9c2 fffbea"),
      wood: parse("261220 48222a 70362c 98522f bc7440 dc9c5c f4cc90"),
      light: parse("903a22 cc6420 f69626 ffc234 ffe05c fff29c fffde0"),
    },
  },
  // A warm shower: jade lawn, wet blue paving, tiles that glow in the grey.
  rain: {
    name: "Warm rain",
    ink: parse("0e1430 123648 1a4c54"),
    mix: ["fir", "tree", "fir", "fir"],
    ramps: {
      grass: parse("164a48 1c5e4c 2a7654 3e8c5a 569e60 74b46a 9cca7e"),
      path: parse("20345a 304e74 466c90 628cac 86acc4 b0cedc e2f2f2"),
      fir: parse("0a1a30 0e3044 144c50 1e6854 408658 84b462 d0e08c"),
      tree: parse("1a2c34 2e4a34 526c32 80903a b0b44a dad872 f6f2b0"),
      bush: parse("20226a 323e98 4c64c0 7290de a0bcf0 cce0fa f4faff"),
      flower: parse("5c1648 982c64 d04e82 f27ea0 ffb0c0 ffd8dc fff6f2"),
      water: parse("1a3c6c 24608e 3c8aae 64b2c8 98d4dc ccf0ec f6fffa"),
      roof: parse("3c142c 6e2432 a43e32 d2623a ee8c4a fbb670 ffe0aa"),
      shop: parse("422626 744624 a86e28 d69a36 f0c052 fcde84 fff6c6"),
      wall: parse("363e54 626c78 929a94 c0c0ac e0dcc4 f4f0de fffdf4"),
      wood: parse("1e1a2c 3e2c38 624240 865a48 aa7e5c ceac7e eed4ae"),
      light: parse("a04024 dc7020 ffa22c ffca3e ffe668 fff6a6 fffee6"),
    },
  },
  // The first snow on evergreens; brick, holly and warm glass stay bright.
  frost: {
    name: "First snow",
    ink: parse("0f1430 2c4678 5c7cb0"),
    mix: ["fir", "fir", "tree"],
    ramps: {
      grass: parse("96b0dc aac4e6 bcd2ec d4e4f6 e4effb f0f7ff ffffff"),
      path: parse("363a66 4c5282 6870a0 8a92bc acb6d2 ced6e6 eef2f8"),
      fir: parse("081a34 0e3448 145050 20705e d0e2f4 f4faff ffffff"),
      tree: parse("121e44 1a3866 285a88 427ea6 dae8f8 f8fcff ffffff"),
      bush: parse("0a1e36 10403c 1a5e44 2f7e4a dceaf8 f8fcff ffffff"),
      flower: parse("64123e a01c40 d83244 f45a50 ff9074 ffc8aa fff4ea"),
      water: parse("204e84 3078ae 50a2cc 82cae0 b6e6f0 e0f8fa ffffff"),
      roof: parse("30102e 641a36 9a2a38 c84440 cadcf0 eef6ff ffffff"),
      shop: parse("1e1644 3a2670 5c3e98 805cb8 d2e0f4 f2f8ff ffffff"),
      wall: parse("443050 74525e a67a70 d2a884 f2d0a4 feeccc fffcf0"),
      wood: parse("221430 42243a 663638 8e4e3c b46e48 daa06c f6d4a4"),
      light: parse("923228 ce5a26 fa9028 ffbe36 ffde60 fff4a0 fffee4"),
    },
  },
  // Noon in the sands: white adobe, turquoise domes, a dark clay road.
  dunes: {
    name: "Desert",
    ink: parse("1c1030 6a3c54 94583e"),
    mix: ["fir", "tree"],
    ramps: {
      grass: parse("b87842 cc9450 dcac60 ecc67c f5d898 fbe8ba fff8de"),
      path: parse("5e2838 803c3c a45642 c47450 dc9868 eebc8c fce2bc"),
      fir: parse("0c2638 104640 1c6a44 3a8c48 72ae4c b8d25e f0f094"),
      tree: parse("102c4a 185060 287a7a 4ea48e 88c8a4 c4e6b8 f0fada"),
      bush: parse("4a1048 82205e bc3472 e85a88 fc8ea2 ffc2be ffeee0"),
      flower: parse("701440 b0243e e24638 fa7440 ffa65c ffd694 fff6da"),
      water: parse("0e3c6e 14669a 2094bc 40bed0 80dedc bcf4e6 f2fff6"),
      roof: parse("0c2a4c 0e4e6a 127e84 22a89a 5ccaac a6eac6 e8fce2"),
      shop: parse("1a1a5e 282e90 3854be 527ede 82aef0 bad8fa eef8ff"),
      wall: parse("70404a a66c62 d49c80 f0c8a6 fce6ca fff8e8 ffffff"),
      wood: parse("301628 582e30 844232 ae603c d08a4c ecb270 fde0a8"),
      light: parse("a0401e d86e1c fca026 ffcc36 ffe864 fff8a6 ffffe8"),
    },
  },
  // Night market: moonlit teal lawn, lilac road, glass like embers.
  moon: {
    name: "Moonlight",
    ink: parse("0a0a24 0c1a44 142c5c"),
    mix: ["fir", "tree", "fir"],
    ramps: {
      grass: parse("1a3464 204472 285c84 366f92 46839c 5e9caa 84bcbc"),
      path: parse("30285e 443a7e 60549e 7e72ba 9e94d2 c2baea eae6fa"),
      fir: parse("0a1030 102050 163a62 1f5670 387e80 74b69a c8f0c6"),
      tree: parse("1c1040 361c60 582c84 8048a4 aa6cbe d49cd6 f8d6f0"),
      bush: parse("0c2448 10445c 166a66 269478 62c88a aeee9c ecffc6"),
      flower: parse("10427c 186cac 2a9cd4 56cce8 94ecf4 ccfcf8 ffffff"),
      water: parse("10205c 183c86 2464ac 3e90ca 70c0e0 b0e4ee eefdfc"),
      roof: parse("1e104c 361a72 562a98 7e42b8 a466d0 cc98e4 f0d0f4"),
      shop: parse("3e103e 6e1a52 a42c5e d44a64 f27a6a ffb082 ffe2b4"),
      wall: parse("342858 5c4674 8e6c8c c0949a e8c2a2 fae2b8 fff8dc"),
      wood: parse("1a1032 361c42 5c2e4a 824250 aa6454 d28e62 f2c28a"),
      light: parse("a83c22 e46e1c ffa02a ffcc42 ffea6c fff8a8 ffffe4"),
    },
  },
};

const luma = (r: number, g: number, b: number) =>
  (r * 0.3 + g * 0.59 + b * 0.11) / 255;

/** Part of a shop: only the top is a roof, and the foot is bare stone. */
export type Storey = "roof" | "front" | "foot";

interface Paint {
  material: Material | "ink";
  step: number;
}

/** Every colour the drawn trees and bushes hold, with its step. */
const GREENS = new Map<number, Paint>(
  (
    [
      ["06061b 09091b", "ink", 0],
      ["0c2d3f 0c363f", "fir", 1],
      ["0f4545", "fir", 2],
      ["1e4248 2d5145", "fir", 3],
      ["396648 487e4b", "fir", 4],
      ["54964e", "fir", 5],
      ["6cb75a", "fir", 6],
      ["33152a", "wood", 0],
      ["273057", "wood", 1],
      ["4e5d7b", "wood", 3],
      // What lies on the grass around the foot.
      ["394e4b 393651", "grass", 0],
    ] as const
  ).flatMap(([colours, material, step]) =>
    parse(colours).map((colour) => [colour, { material, step }] as const)
  )
);

/** Hues of the roof of each shop, and the ramp it takes. */
const ROOFS: Partial<
  Record<
    string,
    {
      material: Material;
      from: number;
      to: number;
      chroma: number;
      light: [number, number];
      /** Share of the height above the eaves; below stand jars and stones. */
      eaves: number;
    }
  >
> = {
  "ink-shop": {
    material: "roof",
    from: 236,
    to: 330,
    chroma: 0.12,
    light: [0.04, 0.47],
    eaves: 0.48,
  },
  "ink-shop-2": {
    material: "shop",
    from: 190,
    to: 255,
    chroma: 0.1,
    light: [0.04, 0.45],
    eaves: 0.48,
  },
  "potion-shop": {
    material: "shop",
    from: 285,
    to: 352,
    chroma: 0.24,
    light: [0.07, 0.62],
    eaves: 0.7,
  },
  "wand-shop": {
    material: "roof",
    from: 110,
    to: 215,
    chroma: 0.1,
    light: [0.06, 0.68],
    eaves: 0.57,
  },
};

/** Darkest and lightest shade each material is drawn in, 0–1. */
const SHADES: Record<Material, [number, number]> = {
  grass: [0.2, 0.7],
  path: [0.17, 0.72],
  fir: [0.08, 0.6],
  tree: [0.08, 0.6],
  bush: [0.12, 0.62],
  flower: [0.1, 0.72],
  water: [0.1, 0.78],
  roof: [0.08, 0.6],
  shop: [0.08, 0.6],
  wall: [0.13, 0.92],
  wood: [0.1, 0.68],
  light: [0.4, 0.94],
};

function stepOf(light: number, [low, high]: [number, number]) {
  const step = Math.round(((light - low) / (high - low)) * 6);
  return Math.min(6, Math.max(0, step));
}

/** Warm colours: glass and brass glow, timber is strong, plaster is pale. */
function warmOf(hue: number, chroma: number, light: number): Material {
  const isYellow = hue >= 40 && hue < 64 && chroma > 0.34;
  const isAmber = hue >= 27 && hue < 40 && chroma > 0.62;
  if ((isYellow || isAmber) && light > 0.42) {
    return "light";
  }
  return chroma > (hue < 27 ? 0.31 : 0.42) && light < 0.7 ? "wood" : "wall";
}

/** What a drawn colour stands for on anything that is not a roof or tree. */
function materialOf(hue: number, chroma: number, light: number): Material {
  if (hue >= 64 && hue < 170 && chroma > 0.07) {
    return "bush";
  }
  if (hue >= 170 && hue < 250 && chroma > 0.14) {
    return "water";
  }
  if (hue >= 250 && hue < 345 && chroma > 0.22) {
    return "flower";
  }
  if (hue < 64 || hue >= 330) {
    // Red-brown shadows belong to the timber.
    return light < 0.27 && chroma > 0.12 ? "wood" : warmOf(hue, chroma, light);
  }
  return "wall";
}

/** Things that are rock or iron where they are grey. */
const ROCKY = new Set(["wildflowers", "barrel", "street-lamp"]);

/** Flower heads, among the leaves and stones they are drawn with. */
const HEADS = new Map(
  (
    [
      ["cc93c6", 4],
      ["deccb1", 5],
      ["ffffc3", 6],
      ["fff3d5", 6],
    ] as const
  ).flatMap(([colour, step]) => parse(colour).map((key) => [key, step]))
);

/** Wild flowers: leaves join the lawn and stones the paving. */
function meadowOf(key: number, hue: number, light: number): Paint | null {
  const head = HEADS.get(key);
  if (head !== undefined) {
    return { material: "flower", step: head };
  }
  if (light < 0.15) {
    return { material: "ink", step: 2 };
  }
  return hue >= 64 && hue < 252
    ? { material: "grass", step: light < 0.3 ? 0 : 2 }
    : null;
}

/** What one colour of a prop paints, and how light. */
function paintOf(
  kind: string,
  storey: Storey,
  [r, g, b]: [number, number, number]
): Paint {
  if (kind === "fir" || kind === "bush") {
    const known = GREENS.get(r * 65_536 + g * 256 + b);
    if (known) {
      return known;
    }
  }
  const light = luma(r, g, b);
  if (kind === "wildflowers") {
    const [tint] = toHsl(r, g, b);
    const meadow = meadowOf(r * 65_536 + g * 256 + b, tint, light);
    if (meadow) {
      return meadow;
    }
  }
  if (light < 0.085) {
    return { material: "ink", step: 0 };
  }
  const [hue] = toHsl(r, g, b);
  const chroma = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
  const roof = ROOFS[kind];
  if (
    roof &&
    storey === "roof" &&
    hue >= roof.from &&
    hue < roof.to &&
    chroma >= roof.chroma
  ) {
    return { material: roof.material, step: stepOf(light, roof.light) };
  }
  if (ROCKY.has(kind) && chroma < 0.2) {
    return { material: "path", step: stepOf(light, SHADES.path) };
  }
  const found = materialOf(hue, chroma, light);
  const isTinted = found === "flower" || found === "water";
  const material = storey === "foot" && isTinted ? "wall" : found;
  return { material, step: stepOf(light, SHADES[material]) };
}

export interface Brush {
  recolour: Recolour;
  /** What a drawn colour of the piece paints. */
  materialAt: (r: number, g: number, b: number) => Paint["material"];
}

/** Rows of a prop where its roof ends and where its foot begins. */
export function storeysOf(kind: string, height: number) {
  const eaves = ROOFS[kind]?.eaves;
  return eaves === undefined
    ? { eaves: height, foot: height }
    : { eaves: Math.round(height * eaves), foot: Math.round(height * 0.84) };
}

/** Repaints one kind of prop; a tree wears the coat it is given. */
export function propColours(
  id: PaletteId,
  kind: string,
  coat: Coat = "bush",
  storey: Storey = "roof"
): Brush {
  const { ramps, ink } = palettes[id];
  const known = new Map<number, Paint>();
  const find = (r: number, g: number, b: number) => {
    const key = r * 65_536 + g * 256 + b;
    let paint = known.get(key);
    if (!paint) {
      paint = paintOf(kind, storey, [r, g, b]);
      if (paint.material === "fir") {
        paint = { ...paint, material: coat };
      }
      known.set(key, paint);
    }
    return paint;
  };
  return {
    materialAt: (r, g, b) => find(r, g, b).material,
    recolour: (r, g, b) => {
      const { material, step } = find(r, g, b);
      const colour = (material === "ink" ? ink : ramps[material])[step];
      return colour === undefined ? [r, g, b] : split(colour);
    },
  };
}

/** The drawn lawn; a colour takes the step of the closest shade. */
const LAWN = palettes.academy.ramps.grass.map((colour) => {
  const [r = 0, g = 0, b = 0] = split(colour);
  return luma(r, g, b);
});
const lawnStep = (light: number) => {
  let best = 0;
  for (const [step, shade] of LAWN.entries()) {
    if (Math.abs(shade - light) < Math.abs((LAWN[best] ?? 0) - light)) {
      best = step;
    }
  }
  return best;
};

function pick(ramp: number[], step: number, fallback: number[]) {
  const colour = ramp[step];
  return colour === undefined ? fallback : split(colour);
}

/** Repaints the ground: lawn, paving, water and contact shadows. */
export function landColours(id: PaletteId): Recolour {
  const { ramps, ink } = palettes[id];
  return (r, g, b) => {
    const drawn = [r, g, b];
    const light = luma(r, g, b);
    const [hue] = toHsl(r, g, b);
    const chroma = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
    if (light < 0.105) {
      return pick(ink, 1, drawn);
    }
    if (hue >= 60 && hue < 192 && chroma > 0.06) {
      return light < 0.2
        ? pick(ink, 2, drawn)
        : pick(ramps.grass, lawnStep(light), drawn);
    }
    if (hue >= 185 && hue < 232 && chroma > 0.24) {
      return pick(ramps.water, stepOf(light, SHADES.water), drawn);
    }
    if (hue >= 232 && hue < 330) {
      return light < 0.165
        ? pick(ink, 2, drawn)
        : pick(ramps.path, stepOf(light, SHADES.path), drawn);
    }
    if (hue >= 192 && hue < 232) {
      return light < 0.32 ? pick(ink, 2, drawn) : pick(ramps.grass, 1, drawn);
    }
    const material = materialOf(hue, chroma, light);
    return pick(ramps[material], stepOf(light, SHADES[material]), drawn);
  };
}
