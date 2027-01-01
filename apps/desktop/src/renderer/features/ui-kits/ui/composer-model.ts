import {
  assetNameSchema,
  PROMPT_MAX_UTF16_UNITS,
  trimUnicodeWhitespace,
} from "@gameartcraft/contracts";
import { z } from "zod";

const initialPieces = [
  { piece: "panel", label: "Panel" },
  { piece: "frame", label: "Frame" },
  { piece: "ready", label: "Button" },
  { piece: "other", label: "Other" },
] as const;

const resolutions = {
  compact: {
    square: { width: 48, height: 48 },
    button: { width: 72, height: 24 },
  },
  detailed: {
    square: { width: 96, height: 96 },
    button: { width: 120, height: 40 },
  },
};

export type KitResolution = keyof typeof resolutions;
export const laterPieces = ["waiting", "unavailable"] as const;
type InitialPiece = (typeof initialPieces)[number]["piece"];
type LaterPiece = (typeof laterPieces)[number];
type Piece = InitialPiece | LaterPiece;

export const pieceLabel = {
  panel: "Panel",
  frame: "Frame",
  ready: "Ready",
  waiting: "Waiting",
  unavailable: "Unavailable",
  other: "Other",
} satisfies Record<Piece, string>;

export interface UiKitComposerTarget {
  kitId: string;
  name: string;
  piece: LaterPiece;
  reference: {
    revisionId: string;
    name: string;
    width: number;
    height: number;
    src?: string;
  };
  approved?: Partial<Record<Piece, { src: string }>>;
}

interface SubmissionFields {
  name: string;
  prompt: string;
  candidateCount: number;
}

export type UiKitComposerSubmission = SubmissionFields &
  (
    | {
        kind: "initial";
        pieces: readonly {
          piece: InitialPiece;
          width: number;
          height: number;
        }[];
        later: readonly LaterPiece[];
      }
    | {
        kind: "targeted";
        kitId: string;
        piece: LaterPiece;
        width: number;
        height: number;
        referenceRevisionId: string;
      }
  );

export const defaultDraft = {
  name: "",
  prompt: "",
  candidateCount: 4,
  resolution: "detailed" as KitResolution,
  initial: initialPieces
    .filter(({ piece }) => piece !== "other")
    .map<InitialPiece>(({ piece }) => piece),
  later: [...laterPieces],
};

/** What sets a later state apart from Ready, as words to start from. */
const stateWords: Record<LaterPiece, string> = {
  waiting: "Cooling down: darker face, no glow. Same outline and frame.",
  unavailable:
    "Can’t be used: faded, flat face without highlights. Same outline and frame.",
};

export const startingDraft = (
  target?: UiKitComposerTarget,
  candidateCount = defaultDraft.candidateCount
) => ({
  ...defaultDraft,
  candidateCount,
  prompt: target ? stateWords[target.piece] : "",
});

const submissionFields = z.object({
  name: assetNameSchema,
  prompt: z
    .string()
    .overwrite(trimUnicodeWhitespace)
    .min(1)
    .max(PROMPT_MAX_UTF16_UNITS),
  candidateCount: z.number().int().min(1).max(4),
});

export function composerPlan(draft: typeof defaultDraft) {
  const size = resolutions[draft.resolution];
  const available = initialPieces.map(({ piece, label }) => ({
    piece,
    label,
    ...(piece === "ready" ? size.button : size.square),
  }));
  return {
    available,
    pieces: available.filter(({ piece }) => draft.initial.includes(piece)),
    later: draft.initial.includes("ready")
      ? laterPieces.filter((piece) => draft.later.includes(piece))
      : [],
  };
}

export function composerSubmission(
  draft: typeof defaultDraft,
  target?: UiKitComposerTarget
): UiKitComposerSubmission | undefined {
  const fields = submissionFields.safeParse({
    name: target?.name ?? draft.name,
    prompt: draft.prompt,
    candidateCount: draft.candidateCount,
  });
  if (!fields.success) {
    return undefined;
  }
  if (target) {
    const { revisionId, width, height } = target.reference;
    return {
      ...fields.data,
      kind: "targeted",
      kitId: target.kitId,
      piece: target.piece,
      width,
      height,
      referenceRevisionId: revisionId,
    };
  }
  const { pieces, later } = composerPlan(draft);
  if (pieces.length === 0) {
    return undefined;
  }
  return {
    ...fields.data,
    kind: "initial",
    pieces: pieces.map(({ piece, width, height }) => ({
      piece,
      width,
      height,
    })),
    later,
  };
}
