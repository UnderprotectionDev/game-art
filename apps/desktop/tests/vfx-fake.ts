/// <reference types="vite/client" />
import { jobSchema, vfxErrors } from "@gameartcraft/contracts";
import type {
  GenerationJob,
  VfxCandidate,
  VfxEdit,
  VfxEffect,
  VfxIntent,
  VfxMeasure,
  VfxRecipe,
  VfxSendPreview,
} from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";

import examples from "../../../packages/contracts/tests/fixtures/jobs.json";

const kit = import.meta.glob<string>("./fixtures/vfx/*.png", {
  query: "?inline",
  import: "default",
  eager: true,
});

/** One picture of the Paper kit as a data URL. */
export function kitPicture(name: string) {
  const picture = kit[`./fixtures/vfx/${name}.png`];
  if (picture === undefined) {
    throw new Error(`The kit has no picture ${name}`);
  }
  return picture;
}

const id = (start: string) => `${start}0000-0000-4000-8000-000000000000`;

export const vfxIds = {
  projectId: "77777777-7777-4777-8777-777777777777",
  jobId: id("3010"),
  c1: id("4010"),
  c2: id("4020"),
  c3: id("4030"),
  cleaned: id("4050"),
  variant: id("4060"),
  source: id("5010"),
  parts: { glow: id("a100"), ring: id("a120"), sparks: id("a110") },
} as const;

const sourceOf = (resultId: string) => resultId.replace(/^4/u, "5");

export const vfxIntent: VfxIntent = {
  effect: "aura",
  plays: "loop",
  frames: 8,
  parts: [
    { resultId: vfxIds.parts.glow, role: "glow" },
    { resultId: vfxIds.parts.ring, role: "ring" },
    { resultId: vfxIds.parts.sparks, role: "sparks" },
  ],
};

type SlotState = "ready" | "running" | "queued" | "failed";
const slotStatus = {
  ready: "succeeded",
  running: "running",
  queued: "waiting",
  failed: "failed",
} as const satisfies Record<
  SlotState,
  GenerationJob["slots"][number]["status"]
>;

/** Forest Ward, sent for one Candidate in each slot. */
export function vfxJob(
  slots: readonly SlotState[] = ["ready", "ready", "ready"],
  change: { startedAt?: number; intent?: VfxIntent } = {}
): GenerationJob {
  const [slot] = examples.job.slots;
  const [attempt] = slot?.attempts ?? [];
  const live = slots.some((state) => state === "running" || state === "queued");
  const ready = slots.filter((state) => state === "ready").length;
  const results = [vfxIds.c1, vfxIds.c2, vfxIds.c3];
  return jobSchema.parse({
    ...examples.job,
    id: vfxIds.jobId,
    request: {
      ...examples.job.request,
      prompt: "Forest Ward. A green ring that breathes.",
      candidateCount: slots.length,
      settings: {
        ...examples.job.request.settings,
        targetSize: { width: 96, height: 96 },
        grid: "none",
      },
      vfx: change.intent ?? vfxIntent,
    },
    verifiedCount: ready,
    succeededCount: ready,
    canCancel: live,
    slots: slots.map((state, index) => ({
      ...slot,
      id: `33333333-3333-4333-8333-33333333333${index}`,
      ordinal: index + 1,
      status: slotStatus[state],
      retryEligible: state === "failed",
      attempts:
        state === "queued"
          ? []
          : [
              {
                ...attempt,
                id: `44444444-4444-4444-8444-44444444444${index}`,
                startedAt: change.startedAt,
                terminal: {
                  ready: "completed",
                  running: null,
                  failed: "failed",
                }[state],
                candidate:
                  state === "ready"
                    ? {
                        ...attempt?.candidate,
                        resultId: results[index],
                        sourceId: sourceOf(results[index] ?? ""),
                        width: 768,
                        height: 96,
                      }
                    : null,
              },
            ],
    })),
  });
}

const eight = [1, 2, 3, 4, 5, 6, 7, 8] as const;
const visible = [5560, 6180, 6812, 7020, 6684, 6004, 5428, 5253];
const soft = [5108, 5679, 6325, 6538, 6136, 5596, 5031, 4845];
const rim = [0, 0, 681, 915, 954, 996, 748, 0];
const cutoffErases = [3935, 4285, 4344, 4508, 4215, 3910, 3991, 3828];
const lostAt90 = [5509, 6132, 5721, 5901, 5594, 4707, 4405, 5202];
const rimAt35 = [0, 0, 647, 580, 495, 580, 578, 0];

type Look = "raw" | "l35" | "done" | "l90" | "fnt" | "sml";

function measures(look: Look): VfxMeasure[] {
  const rims: Partial<Record<Look, number[]>> = { raw: rim, l35: rimAt35 };
  return eight.map((_, index) => ({
    visible: visible[index] ?? 0,
    soft: soft[index] ?? 0,
    rim: rims[look]?.[index] ?? 0,
    ownColourLost: look === "l90" ? (lostAt90[index] ?? 0) : 0,
    transparencyChanged: 0,
    cutoffErases: cutoffErases[index] ?? 0,
    touchesEdge: false,
    brokenLines: look === "sml" ? 2 : 0,
  }));
}

const key = (name: string) => name.replace("_", "").padEnd(64, "0");
const pictures = (names: readonly string[]) =>
  Object.fromEntries(names.map((name) => [key(name), kitPicture(name)]));

const noRecipe: VfxRecipe = { edgeColour: null, opacity: 100, scale: 100 };

/** The kit frames nearest to what the core would draw. */
function lookOf(recipe: VfxRecipe, base: Look): Look {
  if (recipe.scale < 100) {
    return "sml";
  }
  if (recipe.opacity < 100) {
    return "fnt";
  }
  if (recipe.edgeColour === null || recipe.edgeColour === 0) {
    return base;
  }
  if (recipe.edgeColour > 60) {
    return "l90";
  }
  return recipe.edgeColour === 60 ? "done" : "l35";
}

export interface FakeVfxOptions {
  /** Errors by procedure, until `heal`. */
  fails?: Partial<Record<keyof FakeVfx["handlers"], string>>;
  plays?: VfxEffect["plays"];
  /** The effect came with real transparency. */
  transparent?: boolean;
  /** Its background came off without a rim. */
  rimless?: boolean;
  /** No part was sent, so its own colors were read from the effect. */
  wordsOnly?: boolean;
  saved?: readonly { resultId: string; parent: string; recipe: VfxRecipe }[];
}

interface CallInput {
  projectId?: string;
  resultId?: string;
  recipe?: VfxRecipe;
  operationId?: string;
}

export type FakeVfx = ReturnType<typeof fakeVfx>;

/** A core that answers from the kit and keeps what was saved. */
export function fakeVfx({
  fails: initialFails = {},
  plays = "loop",
  transparent = false,
  rimless = false,
  wordsOnly = false,
  saved = [],
}: FakeVfxOptions = {}) {
  let fails: Record<string, string | undefined> = { ...initialFails };
  let holding: Promise<void> | undefined;
  const calls: { name: string; input: CallInput }[] = [];
  const operations = new Map<string, VfxCandidate>();
  const candidates = new Map<string, VfxCandidate>(
    [vfxIds.c1, vfxIds.c2, vfxIds.c3].map((resultId) => [
      resultId,
      { resultId, parentResultId: null, recipe: null },
    ])
  );
  const add = (resultId: string, parent: string, recipe: VfxRecipe) => {
    const candidate = { resultId, parentResultId: parent, recipe };
    candidates.set(resultId, candidate);
    return candidate;
  };
  for (const { resultId, parent, recipe } of saved) {
    add(resultId, parent, recipe);
  }
  const clean: Look = transparent || rimless ? "done" : "raw";
  const lookFor = (resultId: string): Look => {
    const { parentResultId, recipe } = candidates.get(resultId) ?? {};
    return typeof parentResultId === "string" && recipe
      ? lookOf(recipe, lookFor(parentResultId))
      : clean;
  };
  const lineage = (resultId: string): VfxCandidate[] => {
    const candidate = candidates.get(resultId);
    if (candidate === undefined) {
      throw new ORPCError("EFFECT_UNAVAILABLE", {
        message: "This effect can't be read. Check the project files.",
      });
    }
    return candidate.parentResultId === null
      ? [candidate]
      : [...lineage(candidate.parentResultId), candidate];
  };
  const drawn = (resultId: string, look: Look, frame: number) => {
    const other = { [vfxIds.c2]: "c2", [vfxIds.c3]: "c3" }[resultId];
    return other !== undefined && frame === 4
      ? `${other}_4`
      : `${look}_${frame}`;
  };
  const messages: Record<string, string> = {
    EFFECT_UNAVAILABLE: "This effect can't be read. Check the project files.",
    SHEET_INVALID: vfxErrors.SHEET_INVALID.message,
    EDIT_INVALID: "This edit would leave nothing to see.",
    WRITE_FAILED:
      "Could not save the Candidate. Check storage and permissions.",
    PART_UNAVAILABLE: "A saved part can't be read. Check the project files.",
  };
  const answer = async <T>(name: string, input: CallInput, make: () => T) => {
    calls.push({ name, input });
    await holding;
    const code = fails[name];
    if (code !== undefined) {
      throw new ORPCError(code, { message: messages[code] });
    }
    return make();
  };
  const handlers = {
    candidates: async (input: { projectId: string; jobId: string }) =>
      await answer("candidates", input, () => [...candidates.values()]),
    open: async (input: {
      projectId: string;
      jobId: string;
      resultId: string;
    }) =>
      await answer("open", input, (): VfxEffect => {
        const { resultId, jobId } = input;
        const line = lineage(resultId);
        const look = lookFor(resultId);
        const names = eight.map((frame) => ({
          picture: drawn(resultId, look, frame),
          source: `src_${frame}`,
          rim: `rim_${frame}`,
          alpha: `alpha_${frame}`,
          cutoff: `cut_${frame}`,
        }));
        return {
          jobId,
          resultId,
          lineage: line,
          pictureSize: 96,
          plays,
          frames: measures(look).map((measure, index) => {
            const frame = names[index];
            if (frame === undefined) {
              throw new Error("Eight frames");
            }
            return {
              durationMs: 80,
              picture: key(frame.picture),
              source: key(frame.source),
              rim: measure.rim > 0 ? key(frame.rim) : null,
              rimBox:
                measure.rim > 0 ? { x: 30, y: 12, width: 36, height: 6 } : null,
              alpha: key(frame.alpha),
              cutoff: key(frame.cutoff),
              measure,
            };
          }),
          loopJump: false,
          source: {
            resultId: sourceOf(line[0]?.resultId ?? resultId),
            width: 768,
            height: 96,
            background: transparent ? null : "#00B140",
          },
          edge: transparent
            ? null
            : {
                suggested: 60,
                ownColours: [
                  {
                    colour: "#70ECB0",
                    part: wordsOnly
                      ? null
                      : { resultId: vfxIds.parts.ring, role: "ring" },
                  },
                  {
                    colour: "#FFD66E",
                    part: wordsOnly
                      ? null
                      : { resultId: vfxIds.parts.sparks, role: "sparks" },
                  },
                ],
                nearestOwnColour: 0,
              },
          pictures: pictures(names.flatMap((frame) => Object.values(frame))),
        };
      }),
    previewEdit: async (input: {
      projectId: string;
      jobId: string;
      resultId: string;
      recipe: VfxRecipe;
    }) =>
      await answer("previewEdit", input, (): VfxEdit => {
        const { recipe, resultId } = input;
        const base = lookFor(resultId);
        // A limit past guessed colors recolors them instead of graying them.
        const reached =
          wordsOnly && recipe.edgeColour !== null
            ? { ...recipe, edgeColour: 60 }
            : recipe;
        const look = lookOf(reached, base);
        const taken = look === "l90" ? "taken90" : "taken60";
        const edges =
          recipe.edgeColour !== null && (wordsOnly || look !== base);
        const frames = measures(look).map((measure, index) => ({
          picture: `${look}_${index + 1}`,
          taken:
            edges && (look === "l90" || (rim[index] ?? 0) > 0)
              ? `${taken}_${index + 1}`
              : null,
          measure,
        }));
        return {
          frames: frames.map((frame) => ({
            ...frame,
            picture: key(frame.picture),
            taken: frame.taken === null ? null : key(frame.taken),
            brokenLine:
              frame.measure.brokenLines > 0
                ? { x: 58, y: 49, width: 1, height: 7 }
                : null,
          })),
          recoloured: edges
            ? [
                { ownColour: 0, frames: [3, 4, 5, 6, 7], pixels: 4164 },
                { ownColour: 1, frames: [6], pixels: 130 },
              ]
            : [],
          pictures: pictures(
            frames.flatMap(({ picture, taken: out }) =>
              out === null ? [picture] : [picture, out]
            )
          ),
        };
      }),
    saveEdit: async (input: {
      projectId: string;
      jobId: string;
      resultId: string;
      recipe: VfxRecipe;
      operationId: string;
    }) =>
      await answer("saveEdit", input, () => {
        const first = operations.get(input.operationId);
        if (first !== undefined) {
          return first;
        }
        const next = [vfxIds.cleaned, vfxIds.variant, id("4070")].find(
          (resultId) => !candidates.has(resultId)
        );
        const candidate = add(next ?? id("4080"), input.resultId, input.recipe);
        operations.set(input.operationId, candidate);
        return candidate;
      }),
    sendPreview: async (input: { projectId: string; vfx: VfxIntent }) =>
      await answer("sendPreview", input, (): VfxSendPreview => ({
        image:
          input.vfx.parts.length === 0
            ? null
            : {
                name: "spell-parts.png",
                width: 420,
                height: 96,
                picture: key("partsboard"),
              },
        text: ["8 frames in one row, looping."],
        fallbackBackground: "#FF00FF",
        pictures: pictures(["partsboard"]),
      })),
  };
  return {
    handlers,
    calls: (name: string) =>
      calls.filter((call) => call.name === name).map(({ input }) => input),
    fail: (name: string, code: string) => {
      fails = { ...fails, [name]: code };
    },
    heal: () => {
      fails = {};
    },
    /** Holds every answer until the returned function runs. */
    hold: () => {
      const gate = Promise.withResolvers<undefined>();
      holding = gate.promise;
      return () => {
        holding = undefined;
        gate.resolve(undefined);
      };
    },
  };
}

export const cleanedRecipe: VfxRecipe = { ...noRecipe, edgeColour: 60 };
export const fainterRecipe: VfxRecipe = { ...noRecipe, opacity: 70 };
