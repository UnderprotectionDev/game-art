import { createHash, randomUUID } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

// Realistic project for viewport checks: many approved Assets with long,
// plausible Turkish/English names, several tags, HD art, pending AI
// candidates and a couple of damaged records.

const names = [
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
];

const tagSets = [
  ["Karakterler", "Characters", "Boss"],
  ["Tiles", "Zemin Kaplamaları"],
  ["Props", "Envanter İkonları"],
  ["Enemies", "Düşmanlar"],
  ["Environment", "Arka Planlar"],
  ["UI", "Arayüz Simgeleri", "Collectibles"],
];

function sha(bytes: Buffer) {
  return createHash("sha256").update(bytes).digest("hex");
}

function pngSize(bytes: Buffer) {
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

export interface SeedOptions {
  pixelImages: string[];
  hdImages: string[];
  projectName?: string;
  assets?: number;
  candidates?: number;
  damaged?: number;
}

export function seedProject(folder: string, options: SeedOptions) {
  const count = options.assets ?? names.length;
  mkdirSync(resolve(folder, "assets"), { recursive: true });
  writeFileSync(
    resolve(folder, "gameartcraft.json"),
    JSON.stringify(
      {
        schemaVersion: 1,
        id: randomUUID(),
        name:
          options.projectName ??
          "Ormancı Platformer — Sonbahar Güncellemesi Sanat Seti",
      },
      null,
      2
    )
  );
  mkdirSync(resolve(folder, "asset-tags"));
  const start = Date.parse("2026-11-02T09:00:00Z");
  for (let index = 0; index < count; index += 1) {
    const hd = index % 9 === 4;
    const list = hd ? options.hdImages : options.pixelImages;
    const image = list[index % list.length] ?? "";
    const bytes = readFileSync(image);
    const size = pngSize(bytes);
    const dir = `assets/asset-${String(index).padStart(3, "0")}`;
    mkdirSync(resolve(folder, dir));
    copyFileSync(image, resolve(folder, dir, "revision.png"));
    const assetId = randomUUID();
    const record = {
      schemaVersion: 1,
      resultId: randomUUID(),
      sourceId: randomUUID(),
      sourcePath: `${dir}/revision.png`,
      sourceSha256: sha(bytes),
      assetId,
      revisionId: randomUUID(),
      assetName: names[index % names.length],
      linkedSources: [],
      lineage: [],
      imagePath: `${dir}/revision.png`,
      width: size.width,
      height: size.height,
      hasAlpha: true,
      sha256: sha(bytes),
      targetSize: hd ? null : { width: size.width, height: size.height },
      kind: "import",
      createdAt: new Date(start + index * 3_600_000).toISOString(),
      ...(hd ? { artType: "hd" } : {}),
    };
    writeFileSync(
      resolve(folder, dir, "revision.generation.json"),
      JSON.stringify(record, null, 2)
    );
    const tags = tagSets[index % tagSets.length] ?? [];
    writeFileSync(
      resolve(folder, "asset-tags", `${assetId}.json`),
      JSON.stringify({ schemaVersion: 1, assetId, tags })
    );
  }

  for (let index = 0; index < (options.candidates ?? 6); index += 1) {
    const image = options.pixelImages[index % options.pixelImages.length] ?? "";
    const bytes = readFileSync(image);
    const size = pngSize(bytes);
    const dir = `assets/candidate-${index}`;
    mkdirSync(resolve(folder, dir));
    copyFileSync(image, resolve(folder, dir, "source.png"));
    const id = randomUUID();
    writeFileSync(
      resolve(folder, dir, "source.generation.json"),
      JSON.stringify(
        {
          schemaVersion: 1,
          sourceId: id,
          sourcePath: `${dir}/source.png`,
          sourceSha256: sha(bytes),
          assetId: null,
          revisionId: null,
          linkedSources: [],
          lineage: [],
          width: size.width,
          height: size.height,
          hasAlpha: true,
          targetSize: { width: 64, height: 64 },
          resultId: id,
          imagePath: `${dir}/source.png`,
          sha256: sha(bytes),
          kind: "ai",
          generation: {
            jobId: randomUUID(),
            slotId: randomUUID(),
            attemptId: randomUUID(),
            threadId: `seed-thread-${index}`,
            turnId: `seed-turn-${index}`,
            toolId: `seed-tool-${index}`,
            provider: "codex-app-server",
            binaryVersion: "0.173.0",
            protocolVersion: "v2",
            prompt:
              "Yan profilden yürüyen, sırtında yosun tutmuş taş kalkan taşıyan yaşlı bir orman muhafızı; sıcak sonbahar ışığı, okunaklı siluet, 64×64 piksel sanat",
            requestedSettings: { targetSize: { width: 64, height: 64 } },
            sentSettings: {},
            actualSettings: { quality: null, seed: null },
            references: [],
            usedReferences: null,
            pngStatus: "verified",
            turnStatus: "completed",
            errorReason: null,
            approval: "pending",
          },
        },
        null,
        2
      )
    );
  }

  for (let index = 0; index < (options.damaged ?? 2); index += 1) {
    const dir = `assets/damaged-${index}`;
    mkdirSync(resolve(folder, dir));
    writeFileSync(resolve(folder, dir, "revision.png"), "not a PNG");
    writeFileSync(
      resolve(folder, dir, "revision.generation.json"),
      index === 0
        ? '{ "schemaVersion": 1, "resultId": '
        : JSON.stringify({ schemaVersion: 1, imagePath: `${dir}/revision.png` })
    );
  }

  mkdirSync(resolve(folder, "palettes"));
  const palettes = [
    ["Sonbahar Ormanı 16 renk", 16],
    ["Dungeon Stone & Torchlight", 8],
    ["Kış Gecesi — Soğuk Tonlar", 24],
  ] as const;
  for (const [name, colors] of palettes) {
    const id = randomUUID();
    writeFileSync(
      resolve(folder, "palettes", `${id}.json`),
      JSON.stringify(
        {
          schemaVersion: 1,
          palette: {
            id,
            name,
            colors: Array.from({ length: colors }, (_, i) => {
              // Same as ((i * K) >>> 8) & 0xffffff, without bitwise operators.
              const v = Math.floor(((i * 2_654_435_761) % 4_294_967_296) / 256);
              return `#${v.toString(16).padStart(6, "0").toUpperCase()}`;
            }),
          },
        },
        null,
        2
      )
    );
  }
}
