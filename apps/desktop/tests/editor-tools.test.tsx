// @vitest-environment jsdom
/// <reference types="vite/client" />
import type {
  BackgroundInspection,
  Candidate,
  contract,
  LibraryRecord,
  PixelGridInspection,
} from "@gameartcraft/contracts";
import { createORPCClient, ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import grid from "../../../packages/contracts/tests/fixtures/pixel-grid.json";
import type { EditorTool } from "../src/renderer/features/editor/store/editor-store";
import type { EditorApprovalOptions } from "../src/renderer/features/editor/ui/workspace/editor-env";
import { EditorWorkspace } from "../src/renderer/features/editor/ui/workspace/editor-workspace";

async function editorToolButton(name: string) {
  const [toolbar] = await screen.findAllByRole("toolbar", {
    name: "Editor tools",
  });
  return within(toolbar ?? document.body).getByRole("button", { name });
}

/** jsdom has no canvas: a fake PNG names the alpha of its pixels. */
const png = (...alpha: number[]) => `alpha:${alpha.join(",")}`;

function decode(src: string): ImageData {
  const alpha = src.replace("alpha:", "").split(",").map(Number);
  const data = new Uint8ClampedArray(alpha.length * 4);
  for (const [index, value] of alpha.entries()) {
    data[index * 4 + 3] = value;
  }
  return { width: alpha.length, height: 1, data, colorSpace: "srgb" };
}

vi.mock(
  import("../src/renderer/features/editor/canvas/pick-color"),
  async (original) => ({
    ...(await original()),
    decodeCanvasPixels: async (src: string) =>
      await Promise.resolve(decode(src)),
    decodeStraightPixels: async (src: string) =>
      await Promise.resolve(decode(src)),
  })
);

const { projectId, resultId } = grid.input;
const input: Candidate = {
  ...grid.previewMetadata.inputCandidate,
  sha256: "a".repeat(64),
  width: 640,
  height: 640,
};
const source = { ...grid.inspection.source, width: 640, height: 640 };
const saved: Candidate = {
  ...grid.result.candidate,
  width: 64,
  height: 64,
};
const clean: BackgroundInspection = {
  hasTransparency: true,
  hasPartialAlpha: false,
  hasVisiblePixels: true,
};

type Answer = (request: unknown) => unknown;

/** The editor over a fake core: each test answers the calls it cares about. */
function ApprovalStub({
  result,
  request,
  onApprove,
}: {
  result: Candidate;
  request?: EditorApprovalOptions;
  onApprove: (id: string) => void;
}) {
  useEffect(() => {
    if (request?.openRequested === true) {
      onApprove(result.resultId);
      request.onOpened?.();
    }
  }, [onApprove, request, result.resultId]);
  return (
    <button
      type="button"
      onClick={() => {
        onApprove(result.resultId);
      }}
    >
      Approve {result.resultId}
    </button>
  );
}

function open(
  tool: EditorTool,
  answers: Partial<Record<string, Answer>>,
  image: Candidate = input,
  kind: "candidate" | "revision" = "candidate"
) {
  const calls: [string, unknown][] = [];
  const inspection: PixelGridInspection = {
    source,
    detectedGrid: null,
    inheritedPalette: null,
  };
  const defaults: Record<string, Answer> = {
    inspectPixelGrid: () => inspection,
    gridInputPreview: () => png(0, 255),
    previewCleanup: () => ({ png: png(0, 255) }),
    inspectBackground: () => clean,
    listPalettes: () => ({ palettes: [] }),
    previewPixelGrid: () => ({
      ...grid.previewMetadata,
      targetSha256: "f".repeat(64),
      targetPng: png(0, 255),
      settings: {
        ...grid.previewMetadata.settings,
        targetSize: { width: 64, height: 64 },
      },
    }),
    savePixelGrid: () => ({ ...grid.result, candidate: saved }),
    applyPixelGrid: () => ({ ...grid.result, candidate: saved }),
  };
  const core = createTanstackQueryUtils(
    createORPCClient<ContractRouterClient<typeof contract>>({
      call: async (path, request) => {
        const name = path.at(-1) ?? "";
        calls.push([name, request]);
        const answer = answers[name] ?? defaults[name];
        if (answer === undefined) {
          throw new Error(`Not answered in this test: ${path.join(".")}`);
        }
        return await Promise.resolve(answer(request));
      },
    })
  );
  const onApprove = vi.fn<(id: string) => void>();
  const onBack = vi.fn<() => void>();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <EditorWorkspace
        initialTool={tool}
        surface="library"
        input={image}
        projectId={projectId}
        catalog={core.library}
        editing={core.editing}
        styles={core.styles}
        assets={core.assets}
        identity={{
          kind,
          breadcrumb: "Library",
          title: "Sprite",
          subtitle: "",
          inputLabel: "Source",
        }}
        online
        approvedCandidateIds={new Set()}
        renderApproval={(result, _png, _origin, request) => (
          <ApprovalStub
            result={result}
            request={request}
            onApprove={onApprove}
          />
        )}
        onBack={onBack}
      />
    </QueryClientProvider>
  );
  return { calls, onApprove, onBack };
}

const count = (calls: readonly [string, unknown][], name: RegExp) =>
  calls.filter(([call]) => name.test(call)).length;
const shownResult = () =>
  screen.getByRole("region", { name: "Image editor" }).dataset.resultId;
const disabled = (element: HTMLElement) =>
  element.hasAttribute("disabled") ||
  element.getAttribute("aria-disabled") === "true";

/** Each image is its own import here. */
const importedRecord = (): LibraryRecord => ({
  source: {
    sourceId: input.sourceId,
    imagePath: input.imagePath,
    sha256: input.sha256,
  },
  origin: "import",
  steps: [
    {
      schemaVersion: 1,
      kind: "import",
      result: input,
      revision: null,
      correctionParent: null,
      targetSize: null,
      local: null,
    },
  ],
  generation: null,
  hasScaleInput: false,
});

/** A preview with exactly the pixels Apply saves. */
const savedPreview = () => ({
  ...grid.previewMetadata,
  targetSha256: saved.sha256,
  targetPng: png(0, 255),
  settings: {
    ...grid.previewMetadata.settings,
    targetSize: { width: 64, height: 64 },
  },
});

/** Keep waits until the canvas shows an image. */
async function pressKeep(user: ReturnType<typeof userEvent.setup>) {
  const name = /^Keep C-[^ ]+$/u;
  await waitFor(() => {
    expect(disabled(screen.getByRole("button", { name }))).toBeFalsy();
  });
  await user.click(screen.getByRole("button", { name }));
}

async function appliedGrid(answers: Partial<Record<string, Answer>> = {}) {
  const user = userEvent.setup();
  const editor = open("grid", answers);
  const apply = await screen.findByRole("button", { name: "Apply grid" });
  await waitFor(() => {
    expect(disabled(apply)).toBeFalsy();
  });
  await user.dblClick(apply);
  await waitFor(() => {
    expect(shownResult()).toBe(saved.resultId);
  });
  return { ...editor, user };
}

describe("editor tools", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe = vi.fn<() => void>();
        disconnect = vi.fn<() => void>();
      }
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("shows no invented grid and explains why its offsets are off", async () => {
    open("grid", {});
    const pitch =
      await screen.findByLabelText<HTMLInputElement>(/Grid pitch X$/u);
    expect(pitch.value).toBe("");
    expect(pitch.placeholder).toBe("Auto");
    expect(
      screen.getByLabelText<HTMLInputElement>(/Grid phase X$/u).disabled
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "64" }).getAttribute("aria-pressed")
    ).toBe("true");
    expect(
      disabled(screen.getByRole("button", { name: "Reset" }))
    ).toBeTruthy();
  });

  it("sends the chosen colors and Fill the frame without a pixel grid", async () => {
    const user = userEvent.setup();
    const { calls } = open("grid", {});
    const colors =
      await screen.findByLabelText<HTMLSelectElement>(/Sprite colors/u);
    expect(colors.value).toBe("auto");
    await user.selectOptions(colors, "16");
    await user.click(screen.getByRole("switch", { name: /Fill the frame/u }));
    await waitFor(() => {
      expect(
        calls.findLast(([name]) => name === "previewPixelGrid")?.[1]
      ).toMatchObject({
        colors: 16,
        trim: true,
      });
    });
    await user.click(screen.getByRole("button", { name: "Reset" }));
    expect(colors.value).toBe("auto");
  });

  it("hides them when the image has its own pixel grid", async () => {
    open("grid", {
      inspectPixelGrid: () => ({
        source,
        detectedGrid: { pitchX: 10, pitchY: 10, phaseX: 0, phaseY: 0 },
        inheritedPalette: null,
      }),
    });
    await screen.findByText("This grid was found in the image itself.");
    expect(screen.queryByLabelText(/Sprite colors/u)).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
    await userEvent.click(
      screen.getByRole("button", { name: "Area sampling" })
    );
    expect(screen.getByLabelText(/Sprite colors/u)).toBeTruthy();
  });

  it("saves a double-clicked Apply once and walks back with ⌘Z", async () => {
    const { calls, user } = await appliedGrid();
    expect(count(calls, /^(?:save|apply)PixelGrid$/u)).toBe(1);

    await user.keyboard("{Control>}z{/Control}");
    expect(shownResult()).toBe(resultId);
    expect(disabled(screen.getByRole("button", { name: "Undo" }))).toBeTruthy();
    await user.keyboard("{Control>}{Shift>}z{/Shift}{/Control}");
    expect(shownResult()).toBe(saved.resultId);
  });

  it("leaves ⌘Z to the text field that has focus", async () => {
    const { user } = await appliedGrid();
    await user.click(await screen.findByLabelText(/Grid pitch X$/u));
    await user.keyboard("{Control>}z{/Control}");
    expect(shownResult()).toBe(saved.resultId);
  });

  it("asks before it approves an image other than the one on screen", async () => {
    const user = userEvent.setup();
    const { onApprove } = open("grid", {});
    const keep = `Keep C-${resultId.slice(0, 4).toUpperCase()}`;
    // The untouched 64×64 preview is on screen; the image is still 640×640.
    await pressKeep(user);
    await screen.findByText("This preview isn’t applied yet");
    await user.click(
      screen.getByRole("button", { name: `${keep} without it` })
    );
    // Inspect shows exactly the image that is approved.
    await waitFor(() => {
      expect(onApprove).toHaveBeenCalledExactlyOnceWith(resultId);
    });
    await screen.findByRole("region", { name: "Inspect" });

    // The answer counts once: the preview asks again.
    const dock = screen.getByRole("toolbar", { name: "Editor tools" });
    await user.click(within(dock).getByRole("button", { name: "Grid" }));
    await pressKeep(user);
    await screen.findByText("This preview isn’t applied yet");
    expect(onApprove).toHaveBeenCalledOnce();
  });

  it("applies the preview and keeps the saved result", async () => {
    const user = userEvent.setup();
    const { onApprove } = open("grid", {
      previewPixelGrid: savedPreview,
    });
    await pressKeep(user);
    await user.click(
      await screen.findByRole("button", { name: "Apply and keep" })
    );
    await waitFor(() => {
      expect(onApprove).toHaveBeenCalledExactlyOnceWith(saved.resultId);
    });
  });

  it("applies and keeps the first preview on an approved Revision", async () => {
    const user = userEvent.setup();
    const { onApprove } = open(
      "grid",
      { previewPixelGrid: savedPreview },
      input,
      "revision"
    );
    await screen.findByRole("group", { name: "Target size" });
    await user.click(await screen.findByRole("button", { name: "Keep" }));
    await screen.findByText("This preview isn’t applied yet");
    // The approved image itself has nothing left to keep.
    expect(screen.queryByRole("button", { name: /without it$/u })).toBeNull();
    const keep = screen.getByRole("button", { name: "Apply and keep" });
    await waitFor(() => {
      expect(disabled(keep)).toBeFalsy();
    });
    await user.click(keep);
    await waitFor(() => {
      expect(onApprove).toHaveBeenCalledExactlyOnceWith(saved.resultId);
    });
  });

  it("offers the saved result whose pixels are on screen", async () => {
    const { onApprove, user } = await appliedGrid({
      previewPixelGrid: savedPreview,
    });
    await user.keyboard("{Control>}z{/Control}");
    expect(shownResult()).toBe(resultId);
    const short = `C-${saved.resultId.slice(0, 4).toUpperCase()}`;
    await screen.findByRole("button", { name: `Go back to ${short}` });
    await pressKeep(user);
    await user.click(
      await screen.findByRole("button", { name: `Keep ${short} · 64×64` })
    );
    await waitFor(() => {
      expect(onApprove).toHaveBeenCalledExactlyOnceWith(saved.resultId);
    });
    expect(shownResult()).toBe(saved.resultId);
  });

  it("offers a sprite made earlier from the same Source instead of a copy", async () => {
    const user = userEvent.setup();
    const other: Candidate = { ...saved, resultId: input.sourceId };
    const { calls } = open("grid", {
      previewPixelGrid: savedPreview,
      list: () => ({
        candidates: [
          {
            result: other,
            origin: "local",
            operation: "pixelGrid",
            targetSize: null,
            artType: null,
          },
        ],
        approved: [],
        previous: [],
        imports: [],
        tags: [],
      }),
    });
    const short = `C-${other.resultId.slice(0, 4).toUpperCase()}`;
    await user.click(
      await screen.findByRole("button", { name: `Go back to ${short}` })
    );
    expect(shownResult()).toBe(other.resultId);
    expect(count(calls, /^(?:save|apply)PixelGrid$/u)).toBe(0);
  });

  it("leaves without a question when the shown size is saved already", async () => {
    const { onBack, user } = await appliedGrid({
      previewPixelGrid: savedPreview,
    });
    await user.keyboard("{Control>}z{/Control}");
    await user.click(await screen.findByRole("button", { name: "32" }));
    await screen.findByRole("button", {
      name: `Go back to C-${saved.resultId.slice(0, 4).toUpperCase()}`,
    });
    await user.click(screen.getByRole("button", { name: "Library" }));
    await waitFor(() => {
      expect(onBack).toHaveBeenCalledOnce();
    });
    expect(screen.queryByText("Leave without applying?")).toBeNull();
  });

  it("offers the original image again when a scaled copy is opened later", async () => {
    const original: Candidate = {
      ...input,
      resultId: "00000000-0000-4000-8000-00000000abcd",
      width: 64,
      height: 64,
    };
    open("grid", {
      // The file differs from the original only in how it is encoded.
      previewPixelGrid: () => ({
        ...savedPreview(),
        targetSha256: "e".repeat(64),
        inputCandidate: original,
        settings: {
          ...savedPreview().settings,
          inputResultId: original.resultId,
        },
      }),
    });
    await screen.findByText("C-0000 already has exactly these pixels.");
    await screen.findByRole("button", { name: "Go back to C-0000" });
    expect(screen.queryByRole("button", { name: "Apply grid" })).toBeNull();
  });

  it("names the approved Revision whose pixels a correction would repeat", async () => {
    const user = userEvent.setup();
    const revision = { ...input, width: 64, height: 64 };
    let pixels = saved.sha256;
    open(
      "grid",
      {
        previewPixelGrid: () => ({ ...savedPreview(), targetSha256: pixels }),
      },
      revision,
      "revision"
    );
    const apply = await screen.findByRole("button", { name: "Apply grid" });
    await waitFor(() => {
      expect(disabled(apply)).toBeFalsy();
    });
    pixels = revision.sha256;
    await user.click(apply);
    await user.click(await screen.findByRole("button", { name: "32" }));
    await user.click(
      await screen.findByRole("button", { name: "Go back to Source" })
    );
    expect(shownResult()).toBe(resultId);
  });

  it("offers no size for a grid with more cells than a sprite can have", async () => {
    open("grid", {
      inspectPixelGrid: () => ({
        source,
        detectedGrid: { pitchX: 4, pitchY: 4, phaseX: 0, phaseY: 0 },
        inheritedPalette: null,
      }),
      previewPixelGrid: () => ({
        ...savedPreview(),
        sampling: { method: "grid", trim: "gridUnsupported" },
      }),
    });
    await screen.findByText(
      "The image’s grid has another size, so its cells are resized."
    );
    expect(screen.queryByRole("button", { name: /^Use /u })).toBeNull();
  });

  it("measures checks against the size chosen in Grid", async () => {
    const { user } = await appliedGrid({
      applyPixelGrid: () => ({
        ...grid.result,
        candidate: { ...saved, width: 32, height: 32 },
      }),
    });
    const dock = screen.getByRole("toolbar", { name: "Editor tools" });
    await user.click(within(dock).getByRole("button", { name: "Inspect" }));
    const checks = within(await screen.findByRole("list", { name: "Checks" }));
    await expect(
      checks.findByText("32×32 · matches target")
    ).resolves.toBeDefined();
  });

  it("offers the size of the image’s own grid cells", async () => {
    const user = userEvent.setup();
    open("grid", {
      inspectPixelGrid: () => ({
        source,
        detectedGrid: { pitchX: 20, pitchY: 20, phaseX: 0, phaseY: 0 },
        inheritedPalette: null,
      }),
    });
    await user.click(await screen.findByRole("button", { name: "Use 32×32" }));
    expect(
      screen.getByRole("button", { name: "32" }).getAttribute("aria-pressed")
    ).toBe("true");
    expect(screen.queryByRole("button", { name: "Use 32×32" })).toBeNull();
  });

  it("says a clean image needs no cutoff", async () => {
    open("alpha", {});
    await screen.findByText(/^Edges are already clean\.$/u);
    expect(screen.queryByRole("slider")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Apply/u })).toBeNull();
  });

  it("disables a cutoff that changes no pixel and names the reason", async () => {
    open("alpha", {
      inspectBackground: () => ({ ...clean, hasPartialAlpha: true }),
      previewCleanup: () => ({ png: png(0, 2, 255) }),
      previewAlphaThreshold: (request) => ({
        png: JSON.stringify(request).includes('"threshold":1')
          ? png(0, 2, 255)
          : png(0, 0, 255),
        changedPixels: 0,
        width: 640,
        height: 640,
      }),
    });
    const apply = await screen.findByRole("button", { name: "Apply 128" });
    await waitFor(() => {
      expect(disabled(apply)).toBeTruthy();
    });
    await screen.findByText("No pixels change at 128.");
  });

  it("enables a cutoff changed only at native depth", async () => {
    open("alpha", {
      inspectBackground: () => ({ ...clean, hasPartialAlpha: true }),
      previewCleanup: () => ({ png: png(0, 255, 255) }),
      previewAlphaThreshold: () => ({
        png: png(0, 255, 255),
        changedPixels: 1,
        width: 640,
        height: 640,
      }),
    });
    const apply = await screen.findByRole("button", { name: "Apply 128" });
    await waitFor(() => {
      expect(disabled(apply)).toBeFalsy();
    });
    expect(screen.queryByText("No pixels change at 128.")).toBeNull();
  });

  it("keeps the cutoff adjustable after it hid every pixel", async () => {
    open("alpha", {
      inspectBackground: () => ({
        ...clean,
        hasVisiblePixels: false,
        threshold: 128,
        hasPreservedPartialAlpha: true,
      }),
      previewCleanup: () => ({ png: png(0, 0, 0) }),
      previewAlphaThreshold: () => ({
        png: png(0, 255, 255),
        changedPixels: 2,
        width: 640,
        height: 640,
      }),
    });
    const slider = await screen.findByRole("slider");
    expect(slider).toHaveProperty("value", "128");
  });

  it("hands the result on screen to the Library, also after Undo", async () => {
    const { onBack, user } = await appliedGrid();
    const library = screen.getByRole("button", { name: "Library" });
    await user.click(library);
    expect(onBack).toHaveBeenLastCalledWith(
      expect.objectContaining({ resultId: saved.resultId })
    );
    await user.keyboard("{Control>}z{/Control}");
    expect(shownResult()).toBe(resultId);
    await user.click(screen.getByRole("button", { name: "Library" }));
    // Nothing newer than the opened image is on screen.
    expect(onBack).toHaveBeenLastCalledWith(undefined);
  });

  it("says a damaged image cannot be shown and reads it again", async () => {
    let broken = true;
    const { calls } = open("inspect", {
      previewCleanup: () => {
        if (broken) {
          throw new ORPCError("ARTIFACT_UNAVAILABLE");
        }
        return { png: png(0, 255) };
      },
      gridInputPreview: () => {
        throw new ORPCError("ARTIFACT_UNAVAILABLE");
      },
      preview: () => {
        throw new ORPCError("ARTIFACT_UNAVAILABLE");
      },
      list: () => {
        throw new ORPCError("ARTIFACT_UNAVAILABLE");
      },
    });
    const alerts = await screen.findAllByRole("alert");
    const alert = alerts.at(-1);
    expect(alert?.textContent).toContain("missing or damaged");
    expect(screen.queryByText(/Pick a tool below/u)).toBeNull();
    expect(count(calls, /^previewCleanup$/u)).toBeLessThan(4);
    broken = false;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText(/Pick a tool below/u);
  });

  it("goes back to the import when the edit on screen is damaged", async () => {
    const { user } = await appliedGrid({
      previewCleanup: (request) => {
        if (JSON.stringify(request).includes(saved.resultId)) {
          throw new ORPCError("ARTIFACT_UNAVAILABLE");
        }
        return { png: png(0, 255) };
      },
      preview: () => {
        throw new ORPCError("ARTIFACT_UNAVAILABLE");
      },
      list: () => {
        throw new ORPCError("ARTIFACT_UNAVAILABLE");
      },
      record: importedRecord,
    });
    const dock = screen.getByRole("toolbar", { name: "Editor tools" });
    await user.click(within(dock).getByRole("button", { name: "Inspect" }));
    await user.click(
      await screen.findByRole("button", { name: "Edit original" })
    );
    expect(shownResult()).toBe(resultId);
  });

  it("keeps the editor open when one tool fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {
      /* React logs the failure the test causes. */
    });
    const user = userEvent.setup();
    const { onBack } = open("inspect", {
      // A broken answer that no tool expects.
      listPalettes: () => ({ palettes: 1 }),
    });
    const dock = await screen.findByRole("toolbar", { name: "Editor tools" });
    await user.click(within(dock).getByRole("button", { name: "Palette" }));
    await screen.findByText("Your saved results are safe");
    await user.click(screen.getByRole("button", { name: "Open Inspect" }));
    await screen.findByRole("list", { name: "Checks" });
    expect(screen.queryByText("Your saved results are safe")).toBeNull();
    expect(onBack).not.toHaveBeenCalled();
  });

  // Leave time for six tool transitions and the repair with coverage instrumentation.
  it("shows a repaired image in every tool once Eraser could read it", async () => {
    let broken = true;
    const read = () => {
      if (broken) {
        throw new ORPCError("ARTIFACT_UNAVAILABLE");
      }
      return { png: png(0, 255) };
    };
    open("inspect", {
      previewCleanup: read,
      preview: read,
      list: read,
    });
    const user = userEvent.setup();
    const tools = async (name: string) => {
      await user.click(await editorToolButton(name));
      await waitFor(async () => {
        const button = await editorToolButton(name);
        expect(button.getAttribute("aria-pressed")).toBe("true");
      });
    };
    await screen.findAllByText("Can’t show this image");
    // No tool offers settings for an image it cannot read.
    for (const name of [
      "Grid",
      "Scale",
      "Cutout",
      "Alpha",
      "Palette",
      "Eraser",
    ]) {
      // eslint-disable-next-line no-await-in-loop -- One tool at a time.
      await tools(name);
      // eslint-disable-next-line no-await-in-loop -- One tool at a time.
      await waitFor(() => {
        const alerts = screen.getAllByRole("alert");
        expect(
          alerts.filter((alert) =>
            alert.textContent.includes("missing or damaged")
          )
        ).toHaveLength(1);
      });
    }
    broken = false;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => {
      expect(screen.queryAllByText("Can’t show this image")).toStrictEqual([]);
    });
    await tools("Inspect");
    await screen.findByText(/Pick a tool below/u);
  }, 60_000);

  it("sends an image without its target size from Eraser to Grid", async () => {
    open("eraser", {
      previewCleanup: () => {
        throw new ORPCError("PREPARATION_REQUIRED");
      },
      preview: () => png(0, 255),
    });
    await expect(
      screen.findAllByText("Set the size first")
    ).resolves.toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Open Grid" }));
    await screen.findByText("Pixel grid");
  });

  it("sends an image without its target size from Palette to Grid", async () => {
    const user = userEvent.setup();
    open("palette", {
      listPalettes: () => ({
        palettes: [
          {
            id: "00000000-0000-4000-8000-00000000abcd",
            name: "Dusk",
            colors: ["#112233"],
          },
        ],
      }),
      listImports: () => [],
      listPaletteLockResults: () => [],
      listPaletteRemapResults: () => [],
      previewPaletteRemap: () => {
        throw new ORPCError("PREPARATION_REQUIRED");
      },
    });
    const remap = await screen.findByRole("button", { name: "Preview remap" });
    await waitFor(() => {
      expect(disabled(remap)).toBeFalsy();
    });
    await user.click(remap);
    await screen.findAllByText("Set the size first");
    expect(screen.queryByText("Calculating color changes…")).toBeNull();
    expect(screen.queryByRole("button", { name: "Preview again" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Open Grid" }));
    await screen.findByText("Pixel grid");
  });

  it("names a check that failed and runs it again", async () => {
    let failures = 0;
    open("inspect", {
      inspectPixelGrid: () => {
        failures += 1;
        if (failures === 1) {
          throw new ORPCError("ARTIFACT_UNAVAILABLE");
        }
        return { source, detectedGrid: null, inheritedPalette: null };
      },
    });
    const checks = within(await screen.findByRole("list", { name: "Checks" }));
    await checks.findByText("Could not check");
    await userEvent.click(
      checks.getByRole("button", { name: "Check Grid again" })
    );
    await checks.findByText("none found · Auto works");
    expect(checks.queryByText("Could not check")).toBeNull();
  });

  it("never says all clear when leftover background could not be checked", async () => {
    let broken = true;
    open("inspect", {
      inspectBackground: () => {
        if (broken) {
          throw new ORPCError("ARTIFACT_UNAVAILABLE");
        }
        return clean;
      },
    });
    const checks = within(await screen.findByRole("list", { name: "Checks" }));
    const retry = await checks.findByRole("button", {
      name: "Check Background again",
    });
    expect(screen.queryByText("all clear")).toBeNull();
    broken = false;
    await userEvent.click(retry);
    await waitFor(() => {
      expect(checks.queryByText("Could not check")).toBeNull();
    });
  });

  it("expects Grid to clean the soft edges of a raw image", async () => {
    open("inspect", { previewCleanup: () => ({ png: png(0, 128, 255) }) });
    const checks = within(await screen.findByRole("list", { name: "Checks" }));
    await checks.findByText("Soft edges · 1 px");
    expect(checks.getByRole("button", { name: "Review Alpha" })).toBeTruthy();
  });

  it("asks before it keeps a result other than the preview", async () => {
    const user = userEvent.setup();
    const { calls } = open("grid", {});
    await user.click(await screen.findByRole("button", { name: "32" }));
    await pressKeep(user);
    await screen.findByText("This preview isn’t applied yet");
    expect(count(calls, /^(?:save|apply)PixelGrid$/u)).toBe(0);
    const keep = screen.getByRole("button", { name: "Apply and keep" });
    await waitFor(() => {
      expect(disabled(keep)).toBeFalsy();
    });
    await user.click(keep);
    await waitFor(() => {
      expect(shownResult()).toBe(saved.resultId);
    });
    expect(count(calls, /^(?:save|apply)PixelGrid$/u)).toBe(1);
  });

  it("applies the shown settings before leaving", async () => {
    const user = userEvent.setup();
    const { onBack, calls } = open("grid", {});
    await user.click(await screen.findByRole("button", { name: "32" }));
    await user.click(screen.getByRole("button", { name: "Library" }));
    await user.click(
      await screen.findByRole("button", { name: "Apply and leave" })
    );
    await waitFor(() => {
      expect(onBack).toHaveBeenCalledOnce();
    });
    expect(count(calls, /^(?:save|apply)PixelGrid$/u)).toBe(1);
    expect(screen.queryByText("Leave without applying?")).toBeNull();
  });

  it("asks before leaving changed settings unapplied", async () => {
    const user = userEvent.setup();
    const { onBack } = open("grid", {});
    await user.click(await screen.findByRole("button", { name: "32" }));
    await user.click(screen.getByRole("button", { name: "Library" }));
    await screen.findByText("Leave without applying?");
    expect(onBack).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Discard settings" }));
    expect(onBack).toHaveBeenCalledOnce();
  });
});
