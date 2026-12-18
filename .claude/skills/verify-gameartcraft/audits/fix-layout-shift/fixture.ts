// Realistic project folders and PNGs for the layout-shift audit.
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { PNG } from "pngjs";

const palette = [
  [34, 32, 52],
  [69, 40, 60],
  [102, 57, 49],
  [143, 86, 59],
  [223, 113, 38],
  [217, 160, 102],
  [238, 195, 154],
  [251, 242, 54],
  [153, 229, 80],
  [106, 190, 48],
  [55, 148, 110],
  [75, 105, 47],
  [63, 63, 116],
  [48, 96, 130],
];

/** Symmetric pixel-art sprite scaled up to `width` × `height`. */
export function sprite(width: number, height: number, seed: number) {
  const png = new PNG({ width, height });
  const cells = 32;
  let s = seed;
  const rnd = () =>
    (s = (s * 1_103_515_245 + 12_345) % 2_147_483_648) / 2_147_483_647;
  const grid: number[][] = [];
  for (let y = 0; y < cells; y += 1) {
    const row: number[] = [];
    for (let x = 0; x < cells / 2; x += 1) {
      const dx = (x - cells / 2) / (cells / 2);
      const dy = (y - cells / 2) / (cells / 2);
      row.push(
        dx * dx + dy * dy < 0.75 + rnd() * 0.15
          ? Math.floor(rnd() * palette.length)
          : -1
      );
    }
    grid.push(row);
  }
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const cy = Math.floor((y / height) * cells);
      const cx0 = Math.floor((x / width) * cells);
      const cx = cx0 < cells / 2 ? cx0 : cells - 1 - cx0;
      const c = grid[cy]?.[cx] ?? -1;
      const i = (y * width + x) * 4;
      const color = palette[c];
      if (color === undefined) {
        png.data[i + 3] = 0;
      } else {
        png.data[i] = color[0] ?? 0;
        png.data[i + 1] = color[1] ?? 0;
        png.data[i + 2] = color[2] ?? 0;
        png.data[i + 3] = 255;
      }
    }
  }
  return PNG.sync.write(png, { colorType: 6 });
}

const sha = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

const names = [
  "Ormancı Şövalye — Ağaç Ruhu",
  "Blue Shield Knight",
  "Extraordinarily Long Forest Guardian With Enchanted Bark Armour v2",
  "Kehribar Kılıçlı Muhafız",
  "Mossy treasure chest, lid half open",
  "Glowshroom cluster",
  "Ember salamander",
  "Red potion",
  "Lantern moth keeper",
  "Fern",
];
const tagPool = [
  "characters",
  "creatures",
  "props",
  "items",
  "forest-level",
  "boss",
  "ui",
  "Ağaç",
];

function record(
  folder: string,
  dir: string,
  bytes: Buffer,
  w: number,
  h: number,
  name: string | null,
  hd = false
) {
  const base = resolve(folder, "assets", dir);
  mkdirSync(base, { recursive: true });
  const file = name === null ? "candidate" : "revision";
  writeFileSync(resolve(base, `${file}.png`), bytes);
  const assetId = name === null ? null : randomUUID();
  writeFileSync(
    resolve(base, `${file}.generation.json`),
    JSON.stringify(
      {
        schemaVersion: 1,
        resultId: randomUUID(),
        sourceId: randomUUID(),
        sourcePath: `assets/${dir}/${file}.png`,
        sourceSha256: sha(bytes),
        assetId,
        revisionId: name === null ? null : randomUUID(),
        ...(name === null ? {} : { assetName: name }),
        linkedSources: [],
        lineage: [],
        imagePath: `assets/${dir}/${file}.png`,
        width: w,
        height: h,
        hasAlpha: true,
        sha256: sha(bytes),
        targetSize: { width: w, height: h },
        kind: "import",
        ...(hd ? { artType: "hd" } : {}),
      },
      null,
      2
    )
  );
  return assetId;
}

/** Builds (once) `<root>/big` with 46 Assets and `<root>/*.png` import files. */
export function buildFixtures(root: string) {
  const big = resolve(root, "big");
  if (existsSync(resolve(big, "gameartcraft.json"))) {
    return root;
  }
  mkdirSync(big, { recursive: true });
  writeFileSync(
    resolve(big, "gameartcraft.json"),
    JSON.stringify(
      {
        schemaVersion: 1,
        id: randomUUID(),
        name: "Ormancı Platformer — Kuzey Ormanı",
      },
      null,
      2
    )
  );
  const sizes = [32, 64, 32, 128, 48, 32, 64, 1024, 32, 96];
  for (let n = 0; n < 44; n += 1) {
    const size = sizes[n % sizes.length] ?? 32;
    const name = `${names[n % names.length] ?? "Asset"}${n < names.length ? "" : ` ${n}`}`;
    const assetId = record(
      big,
      `a${n}`,
      sprite(size, size, n + 3),
      size,
      size,
      name
    );
    if (assetId !== null && n % 3 !== 2) {
      mkdirSync(resolve(big, "asset-tags"), { recursive: true });
      writeFileSync(
        resolve(big, "asset-tags", `${assetId}.json`),
        JSON.stringify(
          {
            schemaVersion: 1,
            assetId,
            tags: [
              tagPool[n % tagPool.length],
              tagPool[(n + 3) % tagPool.length],
            ],
          },
          null,
          2
        )
      );
    }
  }
  record(
    big,
    "hd1",
    sprite(2048, 2048, 77),
    2048,
    2048,
    "Forest Guardian HD Splash — Ağaç Ruhu",
    true
  );
  record(
    big,
    "hd2",
    sprite(3840, 2160, 91),
    3840,
    2160,
    "Title Screen Key Art 4K",
    true
  );
  for (let n = 0; n < 6; n += 1) {
    const size = [32, 64, 1024, 48, 32, 128][n] ?? 32;
    record(big, `c${n}`, sprite(size, size, n + 40), size, size, null);
  }
  writeFileSync(resolve(root, "sprite-1024.png"), sprite(1024, 1024, 7));
  writeFileSync(resolve(root, "sprite-1024-b.png"), sprite(1024, 1024, 99));
  writeFileSync(resolve(root, "hd-4096.png"), sprite(4096, 4096, 3));
  return root;
}
