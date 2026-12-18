// A realistic Library for the inspector variants: 46 approved Assets with long
// Turkish/English names, 32–128px pixel art plus HD art, and six tag shelves.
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
  [63, 63, 116],
  [48, 96, 130],
];

/** Symmetric pixel-art sprite scaled up to `width` × `height`. */
function sprite(width: number, height: number, seed: number) {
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
      const color = palette[grid[cy]?.[cx] ?? -1];
      const i = (y * width + x) * 4;
      if (color !== undefined) {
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

export const names = [
  "Orman Muhafızı — Kalkanlı Şövalye",
  "Ember Forge Blacksmith Idle Frame 03",
  "Kristal Mağara Giriş Kapısı (Gece)",
  "Goblin Archer Walk Cycle Left",
  "Büyülü Mantar Kümesi — Mor Varyant",
  "Sunken Temple Floor Tile 16×16",
  "Köy Ahırı Çatı Kiremitleri",
  "Frost Wraith Boss Phase Two Portrait",
  "Kırık Köprü Ahşap Platform Parçası",
  "Health Potion Large (Red, Glowing)",
  "Ejderha Yumurtası Envanter İkonu",
  "Pirate Captain Dialogue Portrait",
  "Çöl Kum Tepesi Arka Plan Katmanı",
  "Steam Golem Attack Wind-up",
  "Altın Sikke Yığını Animasyon Karesi",
  "Haunted Lantern Pickup",
  "Su Değirmeni Çarkı — Dönüş 2/8",
  "Iron Gauntlet Equipment Slot Icon",
  "Kar Tilkisi Uyuyan Poz",
  "Mossy Stone Wall Corner Piece",
  "Yıldız Haritası Kadim Parşömen",
  "Bandit Camp Tent With Campfire",
  "Ateş Böceği Parıltı Efekti",
  "Clockwork Owl Familiar Perched",
  "Ormancı Kulübesi Kapı Tabelası",
  "Swamp Lily Pad Cluster",
  "Kale Burcu Mancınık Mermisi",
  "Necromancer Staff Weapon Icon",
  "Bahar Festivali Fener Dizisi",
  "Lava Golem Death Animation End Frame",
  "Kayıp Denizci Hayalet NPC",
  "Wooden Treasure Chest Open State",
  "Gökkuşağı Balığı Koleksiyon İkonu",
  "Desert Nomad Merchant Cart",
  "Buzul Kristali Kaynak Düğümü",
  "Cracked Dungeon Floor Variant B",
  "Şifacı Rahibe Büyü Yapma Pozu",
  "Ancient Rune Door Sealed",
  "Harabe Sütun Yıkılmış Üst Kısım",
  "Thunder Hawk Mount Saddle",
  "Mağara Örümceği Ağ Tuzağı",
  "Village Well With Bucket",
  "Goblin Shaman Totem Idle",
  "Extraordinarily Long Forest Guardian With Enchanted Bark Armour v2",
];

const tagSets = [
  ["Karakterler", "Boss"],
  ["Tiles", "Zemin Kaplamaları"],
  ["Props", "Envanter İkonları"],
  ["Enemies", "Düşmanlar"],
  ["Environment"],
  ["UI", "Collectibles"],
];

function record(
  folder: string,
  dir: string,
  bytes: Buffer,
  size: { width: number; height: number },
  name: string,
  hd = false
) {
  const base = resolve(folder, "assets", dir);
  mkdirSync(base, { recursive: true });
  writeFileSync(resolve(base, "revision.png"), bytes);
  const assetId = randomUUID();
  writeFileSync(
    resolve(base, "revision.generation.json"),
    JSON.stringify(
      {
        schemaVersion: 1,
        resultId: randomUUID(),
        sourceId: randomUUID(),
        sourcePath: `assets/${dir}/revision.png`,
        sourceSha256: sha(bytes),
        assetId,
        revisionId: randomUUID(),
        assetName: name,
        linkedSources: [],
        lineage: [],
        imagePath: `assets/${dir}/revision.png`,
        width: size.width,
        height: size.height,
        hasAlpha: true,
        sha256: sha(bytes),
        targetSize: size,
        kind: "import",
        ...(hd ? { artType: "hd" } : {}),
      },
      null,
      2
    )
  );
  return assetId;
}

function tag(folder: string, assetId: string, tags: string[]) {
  mkdirSync(resolve(folder, "asset-tags"), { recursive: true });
  writeFileSync(
    resolve(folder, "asset-tags", `${assetId}.json`),
    JSON.stringify({ schemaVersion: 1, assetId, tags }, null, 2)
  );
}

/** Builds (once) `<root>/library` and returns its path. */
export function buildLibrary(root: string) {
  const folder = resolve(root, "library");
  if (existsSync(resolve(folder, "gameartcraft.json"))) {
    return folder;
  }
  mkdirSync(folder, { recursive: true });
  writeFileSync(
    resolve(folder, "gameartcraft.json"),
    JSON.stringify(
      {
        schemaVersion: 1,
        id: randomUUID(),
        name: "Ormancı Platformer — Sonbahar Güncellemesi Sanat Seti",
      },
      null,
      2
    )
  );
  const sizes = [32, 64, 48, 128, 32, 96, 64, 32];
  for (const [n, name] of names.entries()) {
    const size = sizes[n % sizes.length] ?? 32;
    const assetId = record(
      folder,
      `a${String(n).padStart(2, "0")}`,
      sprite(size, size, n + 5),
      { width: size, height: size },
      name
    );
    if (n % 5 !== 4) {
      tag(folder, assetId, tagSets[n % tagSets.length] ?? []);
    }
  }
  const key = record(
    folder,
    "hd1",
    sprite(2048, 2048, 77),
    { width: 2048, height: 2048 },
    "Forest Guardian HD Splash — Ağaç Ruhu",
    true
  );
  tag(folder, key, ["Key Art"]);
  record(
    folder,
    "hd2",
    sprite(3840, 2160, 91),
    { width: 3840, height: 2160 },
    "Title Screen Key Art 4K",
    true
  );
  return folder;
}
