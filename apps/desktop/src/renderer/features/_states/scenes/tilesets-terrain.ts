// Throwaway state workbench: saved textures and terrains for the new terrain
// form. The core's answers are Paper's own sample art.
import type {
  Candidate,
  GenerationJob,
  TerrainOrigin,
  Tileset,
  TilesetInspection,
} from "@gameartcraft/contracts";

import { candidate, done, id, job, remember } from "../fixtures";
import shortGrass from "../images/tilesets/grass-prepared.png?inline";
import stoneSnow from "../images/tilesets/stone-snow-map.png?inline";
import dirt from "../images/tilesets/terrain-dirt.png?inline";
import grass from "../images/tilesets/terrain-grass.png?inline";
import stone from "../images/tilesets/terrain-stone.png?inline";
import tiles from "../images/tilesets/terrain-tiles.png?inline";
import { fail, pending } from "../mock-core";
import type { Handlers } from "../mock-core";
import type { LiveSets } from "./tilesets-live";

interface Art {
  src: string;
  size: number;
}

/** Draws parts of a picture side by side on a new one. */
async function redraw(
  src: string,
  width: number,
  height: number,
  draw: (context: CanvasRenderingContext2D, image: HTMLImageElement) => void
) {
  const image = new Image();
  image.src = src;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context) {
    context.imageSmoothingEnabled = false;
    draw(context, image);
  }
  return canvas.toDataURL("image/png");
}

/** Paper keeps 16 tiles in a row with gaps; the core packs 8. */
const packedTiles = async () =>
  await redraw(tiles, 512, 256, (context, image) => {
    for (let cell = 0; cell < 32; cell += 1) {
      context.drawImage(
        image,
        (cell % 16) * 68,
        Math.floor(cell / 16) * 68,
        64,
        64,
        (cell % 8) * 64,
        Math.floor(cell / 8) * 64,
        64,
        64
      );
    }
  });
const snowCover = async () =>
  await redraw(stoneSnow, 48, 48, (context, image) => {
    context.drawImage(image, 660, 120, 96, 96, 0, 0, 48, 48);
  });

const revisionOf = (name: string, result: Candidate) => ({
  number: 1,
  name,
  candidateResultId: result.resultId,
  result,
  revision: {
    assetId: id("a"),
    revisionId: id("v"),
    sourceId: result.sourceId,
    sha256: result.sha256,
  },
});

function approvedTexture(name: string, size: number): Tileset {
  const result = {
    ...candidate(),
    width: size,
    height: size,
    imagePath: `assets/${name.toLowerCase()}/${name.toLowerCase()}-r1.png`,
  };
  const saved = revisionOf(name, result);
  return {
    id: id("j"),
    name,
    content: { kind: "texture", description: name, repeats: "everySide" },
    tileSize: size,
    artType: "pixelArt",
    candidates: [],
    revisions: [saved],
    activeRevisionId: saved.revision.revisionId,
  };
}

function approvedTerrain(name: string, from: Tileset): Tileset {
  const result = { ...candidate(), width: 512, height: 256 };
  const [source] = from.revisions;
  if (source === undefined) {
    throw new Error("A terrain needs an approved texture.");
  }
  const origin: TerrainOrigin["upper"] = {
    revision: source.revision,
    sha256: source.result.sha256,
    name: source.name,
    path: source.result.imagePath,
    now: { state: "same" },
  };
  const saved = {
    ...revisionOf(name, result),
    terrain: { upper: origin, lower: origin },
  };
  return {
    ...from,
    id: result.resultId,
    name,
    content: { kind: "terrain" },
    revisions: [saved],
    activeRevisionId: saved.revision.revisionId,
  };
}

function shortGrassSet(): { job: GenerationJob; saved: Tileset } {
  const content = {
    kind: "texture",
    description: "Short forest grass",
    repeats: "everySide",
  } as const;
  const made = job(
    content.description,
    [1, 2, 3, 4].map((n) => done(n)),
    {
      size: 64,
    }
  );
  const asked = {
    ...made,
    request: {
      ...made.request,
      tileset: { name: content.description, content },
    },
  };
  return {
    job: asked,
    saved: {
      id: asked.id,
      name: content.description,
      content,
      tileSize: 64,
      artType: "pixelArt",
      candidates: asked.slots.flatMap(({ id: slotId, ordinal, attempts }) => {
        const answer = attempts[0]?.candidate;
        return answer
          ? [
              {
                resultId: answer.resultId,
                slotId,
                ordinal,
                madeBy: "ai" as const,
                createdAt: "2026-12-28T10:00:00Z",
              },
            ]
          : [];
      }),
      revisions: [],
    },
  };
}

/** The project of the two Paper screens. `cobblestone` puts a 128 × 128
 * texture in it as well. */
export function terrainSets(
  draw: "ready" | "waiting" | "changed" = "ready",
  textures: "all" | "none" | "failed" = "all"
): LiveSets & { cobblestone: Tileset } {
  const waiting = shortGrassSet();
  const [grassSet, dirtSet, stoneSet] = [
    approvedTexture("Grass", 64),
    approvedTexture("Dirt", 64),
    approvedTexture("Cobblestone", 128),
  ];
  const snow = approvedTerrain("Stone Snow", grassSet);
  const art = new Map<string, Art>([
    [grassSet.revisions[0]?.result.resultId ?? "", { src: grass, size: 64 }],
    [dirtSet.revisions[0]?.result.resultId ?? "", { src: dirt, size: 64 }],
    [stoneSet.revisions[0]?.result.resultId ?? "", { src: stone, size: 128 }],
    ...waiting.saved.candidates.map(
      ({ resultId }) => [resultId, { src: shortGrass, size: 64 }] as const
    ),
  ]);
  const handlers: Handlers = {
    ...(textures === "failed" && {
      "tilesets.list": fail("PROJECT_REQUIRED"),
    }),
    "tilesets.cover": async ({ resultId }: { resultId: string }) => ({
      tiles: null,
      faultTiles: 0,
      image: art.get(resultId)?.src ?? (await snowCover()),
    }),
    "tilesets.inspect": ({ resultId }: { resultId: string }) => {
      const { src, size } = art.get(resultId) ?? { src: grass, size: 64 };
      const match = { source: size, prepared: 0 };
      const inspection: TilesetInspection = {
        resultId,
        sha256: "b".repeat(64),
        width: size,
        height: size,
        tileSize: size,
        image: src,
        source: null,
        detail: {
          kind: "texture",
          repeats: "everySide",
          terrainEligible: true,
          seams: { leftToRight: match, topToBottom: match },
        },
      };
      return inspection;
    },
    "tilesets.drawTerrain": async () => {
      if (draw === "changed") {
        return fail("SOURCE_CHANGED")();
      }
      return draw === "waiting"
        ? await pending()
        : {
            sha256: "c".repeat(64),
            width: 512,
            height: 256,
            tileSize: 64,
            image: await packedTiles(),
          };
    },
  };
  return {
    jobs: textures === "none" ? [] : remember([waiting.job]),
    tilesets:
      textures === "none" ? [] : [waiting.saved, grassSet, dirtSet, snow],
    looks: {},
    handlers,
    cobblestone: stoneSet,
  };
}

/** The same project once Cobblestone is approved and picked for Below. */
export function misfitSets(): LiveSets {
  const { cobblestone, ...sets } = terrainSets();
  return { ...sets, tilesets: [...sets.tilesets, cobblestone] };
}
