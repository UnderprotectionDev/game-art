import { createHash, randomUUID } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

// A project with approved Revisions: one 128 px pixel-art sprite, one
// 1024 px HD image and enough neighbours for a realistic Library.

export const spriteName = "Orman Muhafızı — Kalkanlı Şövalye";
export const hdName = "Büyülü Mantar Kümesi — Mor Varyant";
const others = [
  "Ember Forge Blacksmith Idle Frame 03",
  "Kristal Mağara Giriş Kapısı (Gece)",
  "Goblin Archer Walk Cycle Left",
  "Sunken Temple Floor Tile 16×16",
  "Health Potion Large (Red, Glowing)",
  "Ejderha Yumurtası Envanter İkonu",
  "Steam Golem Attack Wind-up",
  "Haunted Lantern Pickup",
  "Su Değirmeni Çarkı — Dönüş 2/8",
  "Iron Gauntlet Equipment Slot Icon",
];

const sha = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

function addRevision(
  folder: string,
  index: number,
  name: string,
  image: string,
  hd: boolean
) {
  const bytes = readFileSync(image);
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  const dir = `assets/asset-${String(index).padStart(3, "0")}`;
  mkdirSync(resolve(folder, dir));
  copyFileSync(image, resolve(folder, dir, "revision.png"));
  const record = {
    schemaVersion: 1,
    resultId: randomUUID(),
    sourceId: randomUUID(),
    sourcePath: `${dir}/revision.png`,
    sourceSha256: sha(bytes),
    assetId: randomUUID(),
    revisionId: randomUUID(),
    assetName: name,
    linkedSources: [],
    lineage: [],
    imagePath: `${dir}/revision.png`,
    width,
    height,
    hasAlpha: true,
    sha256: sha(bytes),
    targetSize: hd ? null : { width, height },
    kind: "import",
    createdAt: new Date(
      Date.parse("2026-11-02T09:00:00Z") + index * 3_600_000
    ).toISOString(),
    ...(hd ? { artType: "hd" } : {}),
  };
  writeFileSync(
    resolve(folder, dir, "revision.generation.json"),
    JSON.stringify(record, null, 2)
  );
}

export function seedProject(folder: string, sprite: string, hd: string) {
  mkdirSync(resolve(folder, "assets"), { recursive: true });
  writeFileSync(
    resolve(folder, "gameartcraft.json"),
    JSON.stringify({
      schemaVersion: 1,
      id: randomUUID(),
      name: "Ormancı Platformer — Sonbahar Güncellemesi Sanat Seti",
    })
  );
  addRevision(folder, 0, spriteName, sprite, false);
  addRevision(folder, 1, hdName, hd, true);
  for (const [index, name] of others.entries()) {
    addRevision(folder, index + 2, name, sprite, false);
  }
}
