// Throwaway state workbench fixtures: product-shaped jobs, candidates and
// connection diagnoses. Images are generated pixel art (see images/).
import type {
  ApplyPixelGridInput,
  Candidate,
  CodexDiagnosis,
  GenerationJob,
  GridPreview,
  Project,
} from "@gameartcraft/contracts";

import hdCliff from "./images/hd-cliff-1024.png?inline";
import knightSmall from "./images/knight-24.png?inline";
import knight from "./images/knight-32.png?inline";
import knightSource from "./images/knight-source.png?inline";
import potion from "./images/potion-32.png?inline";
import potionSource from "./images/potion-source.png?inline";
import tree from "./images/tree-32.png?inline";
import tree64 from "./images/tree-64.png?inline";
import treeSource from "./images/tree-source.png?inline";
import type { Handlers } from "./mock-core";

export const images = {
  knight,
  knightSmall,
  knightSource,
  potion,
  potionSource,
  tree,
  tree64,
  treeSource,
  hdCliff,
};

let counter = 0;
/** A stable, readable UUID per call order. */
export function id(prefix = "a") {
  counter += 1;
  const tail = counter.toString(16).padStart(12, "0");
  // Short IDs read the first four hex digits, so spread them per call.
  const head = ((counter * 2_654_435_761) % 4_294_967_296)
    .toString(16)
    .padStart(8, "0");
  const kind = (prefix.codePointAt(0) ?? 97).toString(16).padStart(4, "0");
  return `${head}-${kind}-4000-8000-${tail}`;
}

export const PROJECT_ID = "7f3c2a10-5b1e-4c2d-9a8e-1d2c3b4a5f60";
export const project: Project = {
  id: PROJECT_ID,
  name: "Ormancı Platformer",
  folder: "/Users/deniz/Games/Ormanci/art",
  generationRecords: [],
};

type Art = "knight" | "potion" | "tree" | "hd";
const sources: Record<Art, { src: string; small: string; size: number }> = {
  knight: { src: knightSource, small: knight, size: 32 },
  potion: { src: potionSource, small: potion, size: 48 },
  tree: { src: treeSource, small: tree, size: 64 },
  hd: { src: hdCliff, small: hdCliff, size: 1024 },
};

const candidateArt = new Map<string, Art>();

export function candidate(art: Art = "knight"): Candidate {
  const resultId = id("c");
  candidateArt.set(resultId, art);
  return {
    resultId,
    sourceId: id("s"),
    imagePath: `assets/${art}/${resultId.slice(-6)}.png`,
    recordPath: `assets/${art}/${resultId.slice(-6)}.generation.json`,
    sha256: resultId.replaceAll("-", "").padEnd(64, "a").slice(0, 64),
    width: 1024,
    height: 1024,
    hasAlpha: art !== "hd",
  };
}

function artOf(resultId: string): Art {
  return candidateArt.get(resultId) ?? "knight";
}

type Attempt = GenerationJob["slots"][number]["attempts"][number];
type Slot = GenerationJob["slots"][number];

export function attempt(
  fields: Partial<Attempt> & { art?: Art } = {}
): Attempt {
  const { art, ...rest } = fields;
  return {
    id: id("t"),
    threadId: "thr_01JH8Q4",
    turnId: "turn_01JH8Q9",
    toolId: "image_gen",
    candidate: art === undefined ? null : candidate(art),
    terminal: null,
    artifactInvalid: false,
    cleanupReason: null,
    ...rest,
  };
}

export function slot(
  ordinal: number,
  status: Slot["status"],
  attempts: Attempt[] = [],
  retryEligible = false
): Slot {
  return { id: id("l"), ordinal, status, retryEligible, attempts };
}

/** A slot whose latest attempt saved and checked a PNG. */
export const done = (ordinal: number, art: Art = "knight") =>
  slot(ordinal, "succeeded", [attempt({ art, terminal: "completed" })]);
export const running = (ordinal: number) =>
  slot(ordinal, "running", [attempt()]);
export const waiting = (ordinal: number) => slot(ordinal, "waiting");
export const failed = (
  ordinal: number,
  terminal: Attempt["terminal"] = "failed"
) => slot(ordinal, "failed", [attempt({ terminal })], true);

export function job(
  prompt: string,
  slots: Slot[],
  fields: Partial<GenerationJob> & {
    art?: "pixel" | "hd";
    size?: number;
    style?: string;
    palette?: string;
  } = {}
): GenerationJob {
  const { art = "pixel", size = 32, style, palette, ...rest } = fields;
  const active = slots.some(
    (entry) => entry.status === "running" || entry.status === "waiting"
  );
  const paletteId = palette === undefined ? null : id("p");
  return {
    id: id("j"),
    request: {
      projectId: PROJECT_ID,
      requestId: id("r"),
      prompt,
      candidateCount: slots.length,
      settings:
        art === "hd"
          ? {
              artType: "hd",
              targetSize: null,
              grid: "none",
              transparentBackground: false,
            }
          : {
              artType: "pixelArt",
              targetSize: { width: size, height: size },
              grid: "auto",
              transparentBackground: true,
            },
    },
    ...(style === undefined && palette === undefined
      ? {}
      : {
          artDirection: {
            profile:
              style === undefined
                ? null
                : {
                    id: id("s"),
                    name: style,
                    rules: "",
                    artType: art === "hd" ? "hd" : "pixelArt",
                    paletteId,
                    paletteLock: paletteId !== null,
                    reference: null,
                  },
            palette:
              palette === undefined || paletteId === null
                ? null
                : {
                    id: paletteId,
                    name: palette,
                    colors: ["#132B5B", "#FFD447"],
                  },
            paletteLock: palette !== undefined,
          },
        }),
    slots,
    verifiedCount: slots.filter((entry) =>
      entry.attempts.some((item) => item.candidate)
    ).length,
    succeededCount: slots.filter((entry) => entry.status === "succeeded")
      .length,
    canCancel: active,
    cancelRequested: false,
    paused: false,
    persistenceFailure: null,
    ...rest,
  };
}

const registry = new Map<string, Candidate>();
export function remember(jobs: GenerationJob[]) {
  for (const entry of jobs) {
    for (const item of entry.slots) {
      for (const tried of item.attempts) {
        if (tried.candidate) {
          registry.set(tried.candidate.resultId, tried.candidate);
        }
      }
    }
  }
  return jobs;
}
function candidateFields(resultId: string) {
  const known = registry.get(resultId);
  if (known === undefined) {
    throw new Error(`Unknown candidate ${resultId}`);
  }
  const { resultId: _id, ...rest } = known;
  return rest;
}

export function gridPreview(request: ApplyPixelGridInput): GridPreview {
  const art = artOf(request.resultId);
  const input = {
    resultId: request.resultId,
    ...candidateFields(request.resultId),
  };
  const { resultId: _r, recordPath: _p, ...source } = input;
  const pitch = 1024 / sources[art].size;
  return {
    inputCandidate: input,
    source,
    settings: {
      inputResultId: request.resultId,
      targetSize: request.targetSize,
      manualGrid: request.manualGrid,
      detectedGrid: { pitchX: pitch, pitchY: pitch, phaseX: 0, phaseY: 0 },
      fit: request.fit,
      silhouetteCropped: false,
      palette: null,
      alphaThreshold: request.alphaThreshold,
    },
    targetSha256: "b".repeat(64),
    hasTransparency: true,
    gridDetectionSkipped: false,
    inputPng: sources[art].src,
    // The prepared PNG is always the requested Target Size.
    targetPng:
      request.targetSize.width === 64 && art === "tree"
        ? tree64
        : sources[art].small,
  };
}

/** Preview and preparation answers for every candidate the fixtures made. */
export function imageHandlers(): Handlers {
  return {
    "jobs.preview": ({ resultId }: { resultId: string }) =>
      sources[artOf(resultId)].src,
    "jobs.referencePreview": () => knight,
    "editing.previewPixelGrid": gridPreview,
    "editing.previewGridTarget": gridPreview,
  };
}

export const diagnosisBase: CodexDiagnosis = {
  diagnosticId: "9b1d6c2e-3f4a-4b5c-8d6e-7f8091a2b3c4",
  canSignIn: false,
  capabilityCheckFailed: false,
  status: "chatgptSession",
  executable: "/opt/homebrew/bin/codex",
  version: "0.71.0",
  imageGenerationCapability: true,
  imageToolStatus: "verified",
  runtime: {
    selectedExecutable: false,
    codexHome: "/Users/deniz/.codex",
    accountEmail: "deniz.kaya@ormanci.games",
    accountPlan: "plus",
  },
  usage: {
    primary: {
      usedPercent: 38,
      windowDurationMins: 300,
      resetsAt: Math.floor(Date.now() / 1000) + 2 * 3600 + 14 * 60,
    },
    secondary: {
      usedPercent: 61,
      windowDurationMins: 10_080,
      resetsAt: Math.floor(Date.now() / 1000) + 3 * 86_400,
    },
  },
  imageToolObservedAt: Math.floor(Date.now() / 1000) - 3600,
};
