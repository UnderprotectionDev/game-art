// @vitest-environment jsdom
import type { contract, Project } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import {
  QueryClient,
  QueryClientProvider,
  onlineManager,
} from "@tanstack/react-query";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import imported from "../../../packages/contracts/tests/fixtures/png-import.json";
import { RevisionCorrection } from "../src/renderer/features/candidates/ui/revision-corrections";
import { ColorVariant } from "../src/renderer/features/editor/ui/color-variant";
import type { CoreQueryUtils } from "../src/renderer/ipc/client";

type Client = ContractRouterClient<typeof contract>["editing"];
function renderEditor() {
  onlineManager.setOnline(false);
  const user = userEvent.setup();
  const context = {
    drawImage: vi.fn<() => void>(),
    clearRect: vi.fn<() => void>(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only the drawing-surface methods used by the viewer are needed in jsdom.
    context as unknown as CanvasRenderingContext2D
  );
  vi.stubGlobal(
    "Image",
    class LoadedImage extends EventTarget {
      readonly naturalWidth = 2;
      readonly naturalHeight = 2;
      private value = "";
      get src() {
        return this.value;
      }
      set src(value: string) {
        this.value = value;
        this.dispatchEvent(new Event("load"));
      }
    }
  );
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", () => {
    /* no frame delivered */
  });
  const previewColorVariant = vi
    .fn<Client["previewColorVariant"]>()
    .mockImplementation(
      async (input) =>
        await Promise.resolve({
          width: 2,
          height: 2,
          sha256:
            input.mappings[0]?.target[2] === 128
              ? "a".repeat(64)
              : "b".repeat(64),
          matchedPixels: input.mask ? 1 : 2,
          png: imported.preview.dataUrl,
          matchesPng: imported.preview.dataUrl,
        })
    );
  const candidate = {
    ...imported.candidate,
    resultId: "44444444-4444-4444-8444-444444444444",
  };
  const listColorVariants = vi
    .fn<Client["listColorVariants"]>()
    .mockResolvedValue([]);
  const applyColorVariant = vi
    .fn<Client["applyColorVariant"]>()
    .mockImplementation(async () => {
      listColorVariants.mockResolvedValue([candidate]);
      return await Promise.resolve(candidate);
    });
  const editing = createTanstackQueryUtils({
    previewColorVariant,
    applyColorVariant,
    listColorVariants,
    colorVariantPreview: vi
      .fn<Client["colorVariantPreview"]>()
      .mockResolvedValue(imported.preview.dataUrl),
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ColorVariant
        editing={editing}
        projectId={imported.input.projectId}
        candidate={imported.candidate}
        renderApproval={() => (
          <button type="button">Approve separate Asset</button>
        )}
      />
    </QueryClientProvider>
  );
  return { user, previewColorVariant, applyColorVariant };
}

describe("Color variant", () => {
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("edits and removes mapping rows without changing the remaining reviewed mappings", async () => {
    const { user, previewColorVariant, applyColorVariant } = renderEditor();
    await user.type(screen.getByLabelText("Source color 1"), "#800000");
    await user.type(screen.getByLabelText("Target color 1"), "#000080");
    await screen.findByText("2 matching pixels");
    await user.click(screen.getByRole("button", { name: "Add color mapping" }));
    await user.type(screen.getByLabelText("Source color 2"), "#008000");
    await user.type(screen.getByLabelText("Target color 2"), "#ff0000");
    await screen.findByText("2 matching pixels");
    await user.click(screen.getByRole("button", { name: "Add color mapping" }));
    await user.type(screen.getByLabelText("Source color 3"), "#000000");
    await user.type(screen.getByLabelText("Target color 3"), "#ffffff");
    await screen.findByText("2 matching pixels");
    await user.click(
      screen.getByRole("button", { name: "Remove color mapping 2" })
    );
    const target = screen.getByLabelText("Target color 2");
    await user.clear(target);
    await user.type(target, "#00ffff");
    await screen.findByText("2 matching pixels");
    expect(screen.queryByLabelText("Source color 3")).toBeNull();
    const reviewed = {
      projectId: imported.input.projectId,
      resultId: imported.candidate.resultId,
      mappings: [
        { source: [128, 0, 0], target: [0, 0, 128] },
        { source: [0, 0, 0], target: [0, 255, 255] },
      ],
      mask: null,
      material: null,
    };
    expect(previewColorVariant.mock.lastCall?.[0]).toStrictEqual(reviewed);
    const apply = screen.getByRole<HTMLButtonElement>("button", {
      name: "Apply color variant",
    });
    await user.click(apply);
    await screen.findByRole("button", { name: "Approve separate Asset" });
    expect(applyColorVariant.mock.lastCall?.[0]).toStrictEqual({
      input: reviewed,
      expectedSha256: "a".repeat(64),
    });
  });

  it("previews revised matches locally, hides seed until selected, and applies only the reviewed hash", async () => {
    const { user, applyColorVariant } = renderEditor();
    expect(screen.queryByLabelText("Local Seed")).toBeNull();
    await user.type(screen.getByLabelText("Source color 1"), "#800000");
    await user.type(screen.getByLabelText("Target color 1"), "#000080");
    await screen.findByText("2 matching pixels");
    expect(applyColorVariant).not.toHaveBeenCalled();
    const target = screen.getByLabelText("Target color 1");
    await user.clear(target);
    await user.type(target, "#0000ff");
    await user.click(
      screen.getByRole("checkbox", { name: "Limit to rectangular selection" })
    );
    await user.clear(screen.getByLabelText("Mask height"));
    await user.type(screen.getByLabelText("Mask height"), "1");
    await screen.findByText("1 matching pixels");
    await user.click(
      screen.getByRole("checkbox", { name: "Material variation" })
    );
    const seed = screen.getByLabelText("Local Seed");
    await user.clear(seed);
    await user.type(seed, "18446744073709551616");
    expect(
      screen.getByRole<HTMLButtonElement>("button", {
        name: "Apply color variant",
      }).disabled
    ).toBeTruthy();
    await user.clear(seed);
    await user.type(seed, "18446744073709551615");
    const apply = screen.getByRole<HTMLButtonElement>("button", {
      name: "Apply color variant",
    });
    await waitFor(() => {
      expect(apply.disabled).toBeFalsy();
    });
    applyColorVariant.mockRejectedValueOnce(new ORPCError("WRITE_FAILED"));
    apply.focus();
    await user.keyboard("{Enter}");
    await screen.findByText("Could not save the color variant.");
    apply.focus();
    await user.keyboard("{Enter}");
    await screen.findByRole("button", { name: "Approve separate Asset" });
    expect(applyColorVariant.mock.lastCall?.[0]).toStrictEqual({
      expectedSha256: "b".repeat(64),
      input: {
        projectId: imported.input.projectId,
        resultId: imported.candidate.resultId,
        mappings: [{ source: [128, 0, 0], target: [0, 0, 255] }],
        mask: { x: 0, y: 0, width: 2, height: 1 },
        material: { materialId: "material", seed: "18446744073709551615" },
      },
    });
  });

  it("uses the zoomable viewers and refuses a stale preview until reviewed again", async () => {
    const { user, previewColorVariant, applyColorVariant } = renderEditor();
    await user.type(screen.getByLabelText("Source color 1"), "#800000");
    await user.type(screen.getByLabelText("Target color 1"), "#000080");
    await screen.findByText("2 matching pixels");
    const selectionViewer = await screen.findByRole("group", {
      name: "Matching pixels · magenta on grayscale",
    });
    await user.click(
      within(selectionViewer).getByRole("button", { name: "1:1" })
    );
    expect(
      within(selectionViewer)
        .getByRole("button", { name: "1:1" })
        .getAttribute("aria-pressed")
    ).toBe("true");
    const resultViewer = await screen.findByRole("group", {
      name: "Variant preview",
    });
    expect(
      within(resultViewer).getByRole("button", { name: "8×" })
    ).toBeDefined();

    const apply = screen.getByRole<HTMLButtonElement>("button", {
      name: "Apply color variant",
    });
    applyColorVariant.mockRejectedValueOnce(new ORPCError("STALE_PREVIEW"));
    apply.focus();
    await user.keyboard("{Enter}");
    const retryPreview = await screen.findByRole("button", {
      name: "Preview again",
    });
    expect(apply.disabled).toBeTruthy();
    expect(screen.queryByText("2 matching pixels")).toBeNull();
    previewColorVariant.mockResolvedValueOnce({
      width: 2,
      height: 2,
      sha256: "c".repeat(64),
      matchedPixels: 2,
      png: imported.preview.dataUrl,
      matchesPng: imported.preview.dataUrl,
    });
    retryPreview.focus();
    await user.keyboard("{Enter}");
    await screen.findByText("2 matching pixels");
    await waitFor(() => {
      expect(apply.disabled).toBeFalsy();
    });

    apply.focus();
    await user.keyboard("{Enter}");
    await screen.findByRole("button", { name: "Approve separate Asset" });
    expect(applyColorVariant.mock.lastCall?.[0].expectedSha256).toBe(
      "c".repeat(64)
    );
  });

  it("keeps a saved variant approvable after its input Revision is superseded", async () => {
    const user = userEvent.setup();
    const saved = {
      ...imported.candidate,
      resultId: "44444444-4444-4444-8444-444444444444",
    };
    type Router = ContractRouterClient<typeof contract>;
    const orpc = createTanstackQueryUtils({
      library: {
        record: vi.fn<Router["library"]["record"]>(),
        saveAssetTags: vi.fn<Router["library"]["saveAssetTags"]>(),
        preview: vi
          .fn<Router["library"]["preview"]>()
          .mockResolvedValue(imported.preview.dataUrl),
        list: vi.fn<Router["library"]["list"]>().mockResolvedValue({
          approved: [],
          candidates: [],
          previous: [],
          imports: [],
        }),
      },
      editing: {
        listColorVariants: vi
          .fn<Client["listColorVariants"]>()
          .mockResolvedValue([saved]),
        colorVariantPreview: vi
          .fn<Client["colorVariantPreview"]>()
          .mockResolvedValue(imported.preview.dataUrl),
      },
      assets: { approve: vi.fn<Router["assets"]["approve"]>() },
      projects: { current: vi.fn<Router["projects"]["current"]>() },
    });
    const entry = {
      resultId: imported.candidate.resultId,
      sourceId: imported.candidate.sourceId,
      imagePath: imported.candidate.imagePath,
      recordPath: imported.candidate.recordPath,
      approvedRevision: {
        assetId: "55555555-5555-4555-8555-555555555555",
        revisionId: "66666666-6666-4666-8666-666666666666",
        sourceId: imported.candidate.sourceId,
        sha256: imported.candidate.sha256,
      },
      revisionResult: imported.candidate,
      activeRevision: false,
    };
    const project: Project = {
      id: imported.input.projectId,
      name: "Potion",
      folder: "/project",
      generationRecords: [entry],
    };
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RevisionCorrection
          // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only the procedures this surface reads are needed.
          orpc={orpc as unknown as CoreQueryUtils}
          entry={entry}
          project={project}
          editing={false}
          approvedCandidateIds={new Set()}
        />
      </QueryClientProvider>
    );
    await user.click(
      await screen.findByRole("button", { name: "Review approval" })
    );
    await screen.findByRole("button", { name: "Approve separate Asset" });
    expect(
      screen.queryByRole("button", { name: "Apply color variant" })
    ).toBeNull();
  });
});
