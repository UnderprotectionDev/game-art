import type {
  contract,
  DrawNineSliceInput,
  NineSliceMargins,
  NineSliceSettings,
  Project,
  SaveNineSliceInput,
} from "@gameartcraft/contracts";
import { createORPCClient } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient } from "@tanstack/react-query";
import { fireEvent } from "@testing-library/react";
import { vi } from "vitest";

import { savedUiKits } from "../src/renderer/features/ui-kits/ui/kit-library";

export const projectId = "019b0000-0000-7000-8000-000000000001";
/** Short labels: R-AAAA, R-BBBB, … */
export const revisions = {
  panel: "aaaa0000-0000-4000-8000-000000000001",
  ready: "bbbb0000-0000-4000-8000-000000000002",
  waiting: "cccc0000-0000-4000-8000-000000000003",
  unavailable: "dddd0000-0000-4000-8000-000000000004",
};
export const olderRevision = "eeee0000-0000-4000-8000-000000000005";
type Piece = keyof typeof revisions;
const isPiece = (value: string): value is Piece => value in revisions;

export const even = (
  value: number,
  change: Partial<NineSliceSettings> = {}
): NineSliceSettings => ({
  left: value,
  top: value,
  right: value,
  bottom: value,
  across: "stretch",
  down: "stretch",
  centre: "draw",
  ...change,
});

const sizeOf = (piece: Piece) =>
  piece === "panel" ? { width: 48, height: 48 } : { width: 72, height: 24 };

export function sliceKit(
  approved: readonly Piece[] = ["panel", "ready", "waiting", "unavailable"]
) {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only the fields a kit reads are there.
  const records = approved.map((piece) => ({
    resultId: `result-${piece}`,
    activeRevision: true,
    revisionResult: { resultId: `result-${piece}`, ...sizeOf(piece) },
    approvedRevision: {
      assetId: `ffff0000-0000-4000-8000-${piece}`,
      revisionId: revisions[piece],
    },
    uiKit: {
      kitId: "a-kit",
      name: "Brass UI",
      piece,
      plannedPieces: ["panel", "ready", "waiting", "unavailable"],
    },
  })) as unknown as Project["generationRecords"];
  const kit = savedUiKits(records).get("a-kit");
  if (!kit) {
    throw new Error("The records hold one kit");
  }
  return kit;
}

/** A core that remembers what it saved for each Revision. */
export function sliceCore({
  saved = {},
  from,
  sizes = {},
}: {
  saved?: Partial<Record<Piece, NineSliceSettings>>;
  from?: string;
  /** Set for a picture that does not have the usual size. */
  sizes?: Partial<Record<Piece, { width: number; height: number }>>;
} = {}) {
  const store = new Map<string, NineSliceSettings>(
    Object.entries(saved).flatMap(([piece, settings]) =>
      isPiece(piece) ? [[revisions[piece], settings] as const] : []
    )
  );
  const answer = (revisionIds: readonly string[]): NineSliceMargins => {
    const all = revisionIds.map((id) => store.get(id));
    const [first] = all;
    const panel = revisionIds[0] === revisions.panel;
    return {
      pictures: revisionIds.map((revisionId) => {
        const piece = Object.keys(revisions)
          .filter(isPiece)
          .find((name) => revisions[name] === revisionId);
        return {
          revisionId,
          ...((piece && sizes[piece]) ?? sizeOf(panel ? "panel" : "ready")),
        };
      }),
      saved:
        first !== undefined &&
        all.every((item) => JSON.stringify(item) === JSON.stringify(first))
          ? first
          : null,
      proposal: {
        settings: even(8, panel ? undefined : { left: 10, right: 10 }),
        fromRevisionId: from ?? null,
      },
    };
  };
  /** Set to make a call fail. */
  const failures: Partial<Record<string, string>> = {};
  /** Set to keep a call running until the promise resolves. */
  const holds: Partial<Record<string, Promise<unknown>>> = {};
  const saves: SaveNineSliceInput[] = [];
  const draws: DrawNineSliceInput[] = [];
  const call = async (path: readonly string[], request: unknown) => {
    const name = path.at(-1) ?? "";
    const failure = failures[name];
    await holds[name];
    if (failure !== undefined) {
      throw new Error(failure);
    }
    switch (name) {
      case "margins": {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The contract types the caller.
        return answer((request as { revisionIds: string[] }).revisionIds);
      }
      case "saveMargins": {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The contract types the caller.
        const input = request as SaveNineSliceInput;
        saves.push(input);
        for (const id of input.revisionIds) {
          store.set(id, input.settings);
        }
        return answer(input.revisionIds);
      }
      case "drawNineSlice": {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The contract types the caller.
        const input = request as DrawNineSliceInput;
        draws.push(input);
        const { width, height } = input;
        return { width, height, image: `data:image/png;base64,${width}` };
      }
      case "approvedRevisionPreview": {
        return "data:image/png;base64,source";
      }
      default: {
        throw new Error(`Not answered in this test: ${path.join(".")}`);
      }
    }
  };
  return {
    orpc: createTanstackQueryUtils(
      createORPCClient<ContractRouterClient<typeof contract>>({ call })
    ),
    failures,
    holds,
    saves,
    draws,
  };
}

export const newQueries = () =>
  new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } });

/** jsdom neither measures text nor loads fonts. Each letter takes a third of
 * the font size, so "Eşyalar" is 38 px and "Görev eşyaları" 75 px at 16 px. */
export function stubTitles() {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => {
    const context = {
      font: "",
      measureText: (text: string) => ({
        width:
          (text.length *
            Number(/ (?<size>\d+)px/u.exec(context.font)?.groups?.size)) /
          3,
      }),
    };
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Titles use only these two.
    return context as unknown as null;
  });
  const fonts = {
    load: vi.fn<(font: string) => Promise<unknown[]>>().mockResolvedValue([{}]),
    add: vi.fn<(face: unknown) => void>(),
    delete: vi.fn<(face: unknown) => void>(),
  };
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: fonts,
  });
  return fonts;
}

/** Presses on `element`, moves by `dx`, `dy` and lets go. */
export function dragBy(element: Element, dx: number, dy = 0) {
  const pointer = { pointerId: 1, isPrimary: true, button: 0 };
  fireEvent.pointerDown(element, {
    ...pointer,
    buttons: 1,
    clientX: 100,
    clientY: 100,
  });
  const end = { clientX: 100 + dx, clientY: 100 + dy };
  fireEvent.pointerMove(element, { ...pointer, buttons: 1, ...end });
  return () => {
    fireEvent.pointerUp(element, { ...pointer, buttons: 0, ...end });
  };
}
