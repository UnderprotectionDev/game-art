// @vitest-environment jsdom
/// <reference types="vite/client" />
import type { contract, LibraryRecord } from "@gameartcraft/contracts";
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
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import scale from "../../../packages/contracts/tests/fixtures/integer-scale.json";
import { EditorWorkspace } from "../src/renderer/features/editor/ui/workspace/editor-workspace";

const { projectId, resultId, factor } = scale.input;
const candidate = {
  ...scale.result.candidate,
  ...scale.result.settings.inputSize,
  resultId,
};
const record: LibraryRecord = {
  source: {
    sourceId: candidate.sourceId,
    imagePath: "assets/source.png",
    sha256: candidate.sha256,
  },
  origin: "local",
  steps: [
    {
      schemaVersion: 1,
      kind: "local",
      result: candidate,
      revision: null,
      correctionParent: null,
      targetSize: scale.result.settings.inputSize,
      local: null,
    },
  ],
  generation: null,
  hasScaleInput: true,
  scaleInput: { base: candidate },
};

const scaled = scale.result.candidate;
const local = {
  selectionId: null,
  selectionSha256: null,
  operation: "integerScale",
  parameters: { factor },
  localSeed: null,
  algorithmVersion: "1",
};
const [unscaled] = record.steps;
const scaledRecord: LibraryRecord = {
  ...record,
  scaleInput: { base: candidate, savedFactor: factor },
  steps: [{ ...unscaled, result: scaled, local }, unscaled],
};

/** The scaled sprite after its approval, which copies the same pixels. */
const approvedRecord: LibraryRecord = {
  ...scaledRecord,
  steps: [
    {
      ...unscaled,
      result: { ...scaled, resultId: "7f0c3f3e-6f7f-4b5e-9a53-0d2f5f0f7c11" },
      local: { ...local, operation: "approveCandidate", parameters: {} },
    },
    ...scaledRecord.steps,
  ],
};

const isScaled = (input: unknown) =>
  JSON.stringify(input).includes(scaled.resultId);

function setup() {
  const queryClient = new QueryClient();
  const readRecord = vi
    .fn<() => Promise<LibraryRecord>>()
    .mockResolvedValue(record);
  const readImage = vi
    .fn<() => Promise<{ png: string }>>()
    .mockResolvedValue({ png: "data:image/png;base64," });
  const applyScale = vi
    .fn<(input: unknown) => Promise<typeof scale.result>>()
    .mockResolvedValue(scale.result);
  const restored = {
    ...candidate,
    resultId: "61b990ac-d360-4bb5-8725-90f978957a20",
  };
  const previewRemoval = vi.fn<
    (input: unknown) => Promise<{
      width: number;
      height: number;
      png: string;
      sha256: string;
      mixedPixels: number;
    }>
  >();
  const saveRemoval = vi
    .fn<(input: unknown) => Promise<typeof restored>>()
    .mockResolvedValue(restored);
  const core = createTanstackQueryUtils(
    createORPCClient<ContractRouterClient<typeof contract>>({
      call: async (path, input) => {
        switch (path.join(".")) {
          case "library.record": {
            return isScaled(input) ? scaledRecord : await readRecord();
          }
          case "editing.previewCleanup": {
            return await readImage();
          }
          case "editing.applyIntegerScale": {
            return await applyScale(input);
          }
          case "editing.previewScaleRemoval": {
            return await previewRemoval(input);
          }
          case "editing.removeIntegerScale": {
            return await saveRemoval(input);
          }
          default: {
            throw new Error(`Unexpected IPC request: ${path.join(".")}`);
          }
        }
      },
    })
  );
  const openEditor = (kind: "candidate" | "revision" = "candidate") =>
    render(
      <QueryClientProvider client={queryClient}>
        <EditorWorkspace
          initialTool="scale"
          surface="library"
          input={candidate}
          projectId={projectId}
          catalog={core.library}
          editing={core.editing}
          styles={core.styles}
          assets={core.assets}
          identity={{
            kind,
            breadcrumb: "Library",
            title: "Grid",
            subtitle: "",
            inputLabel: "Source",
          }}
          online
          approvedCandidateIds={new Set()}
          renderApproval={() => null}
          onBack={vi.fn<() => void>()}
        />
      </QueryClientProvider>
    );
  return {
    openEditor,
    readRecord,
    readImage,
    applyScale,
    previewRemoval,
    saveRemoval,
    restored,
  };
}

function scaleInspector() {
  return within(screen.getByRole("region", { name: "Integer scale" }));
}

function applyButton() {
  return screen.getByRole("button", { name: "Apply 2×" });
}

describe("integer scale errors", () => {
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

  it("offers another try when the record could not be read", async () => {
    const { openEditor, readRecord } = setup();
    readRecord.mockRejectedValueOnce(new ORPCError("RECORD_INVALID"));
    openEditor();

    const error = "Could not check this image";
    await scaleInspector().findByText(error);
    expect(screen.queryByRole("button", { name: /^Apply/u })).toBeNull();

    await userEvent.click(
      scaleInspector().getByRole("button", { name: "Try again" })
    );
    await waitFor(() => {
      expect(applyButton()).toHaveProperty("disabled", false);
    });
    expect(screen.queryAllByText(error)).toHaveLength(0);
  });

  it("offers no scale for an image whose PNG cannot be read", async () => {
    const { openEditor, readImage } = setup();
    readImage.mockRejectedValue(new ORPCError("ARTIFACT_UNAVAILABLE"));
    openEditor();

    const error = "Can’t show this image";
    await screen.findAllByText(error);
    expect(screen.queryByRole("button", { name: /^Apply/u })).toBeNull();

    readImage.mockResolvedValue({ png: "data:image/png;base64," });
    await userEvent.click(
      scaleInspector().getByRole("button", { name: "Try again" })
    );
    await waitFor(() => {
      expect(applyButton()).toHaveProperty("disabled", false);
    });
    expect(screen.queryAllByText(error)).toHaveLength(0);
  });

  it("replaces an applied factor from the unscaled image and removes it", async () => {
    const { openEditor, applyScale } = setup();
    const user = userEvent.setup();
    openEditor();
    await waitFor(() => {
      expect(applyButton()).toHaveProperty("disabled", false);
    });
    await user.click(applyButton());
    await scaleInspector().findByText(/^2× is applied/u);
    expect(applyButton()).toHaveProperty("disabled", true);
    const sizes = scaleInspector().getByLabelText("Size");

    // 3× of the 32×32 sprite, not of its 64×64 copy.
    await user.click(
      scaleInspector().getByRole("button", { name: "Increase factor" })
    );
    expect(sizes.textContent).toContain("96×96");
    await user.click(
      scaleInspector().getByRole("button", { name: "Apply 3×" })
    );
    await waitFor(() => {
      expect(applyScale).toHaveBeenLastCalledWith({
        projectId,
        resultId: scaled.resultId,
        factor: 3,
      });
    });

    const editor = screen.getByRole("region", { name: "Image editor" });
    await user.click(
      await scaleInspector().findByRole("button", { name: "Remove scale" })
    );
    expect(editor.dataset.resultId).toBe(resultId);
    // The unscaled image itself, not the next factor's preview.
    await scaleInspector().findByText(/^No scale\./u);
    expect(scaleInspector().getByLabelText("Size").textContent).toMatch(
      /32×32.*32×32/u
    );

    // Undo is always the way back to the scale that was removed.
    await user.click(screen.getByRole("button", { name: /^Undo/u }));
    expect(editor.dataset.resultId).toBe(scaled.resultId);
  });

  it("leads an image edited after its scale back to the sprite size", async () => {
    const { openEditor, readRecord } = setup();
    const { scaleInput: _scaleInput, ...edited } = scaledRecord;
    const [scaledStep, ...rest] = edited.steps;
    readRecord.mockResolvedValue({
      ...edited,
      hasScaleInput: false,
      steps: [
        {
          ...scaledStep,
          local: { ...local, operation: "manualCleanup", parameters: {} },
        },
        scaledStep,
        ...rest,
      ],
    });
    openEditor();
    await scaleInspector().findByText(`Edited after ${factor}× scale`);
    expect(
      scaleInspector().getByText(/back to 32×32 with your edits/iu)
    ).toBeDefined();
    expect(
      scaleInspector().getByRole("button", { name: "Bring back to 32×32" })
    ).toBeDefined();
  });

  it.each([0, 1])(
    "saves Bring back only after review for %s mixed pixels",
    async (mixedPixels) => {
      const { openEditor, readRecord, previewRemoval, saveRemoval, restored } =
        setup();
      const { scaleInput: _scaleInput, ...edited } = scaledRecord;
      const [scaledStep, ...rest] = edited.steps;
      readRecord.mockResolvedValue({
        ...edited,
        hasScaleInput: false,
        steps: [
          { ...scaledStep, local: { ...local, operation: "manualCleanup" } },
          scaledStep,
          ...rest,
        ],
      });
      const sha256 = "a".repeat(64);
      previewRemoval.mockResolvedValue({
        width: 32,
        height: 32,
        png: "data:image/png;base64,",
        sha256,
        mixedPixels,
      });
      openEditor();
      const user = userEvent.setup();
      await user.click(
        await scaleInspector().findByRole("button", {
          name: "Bring back to 32×32",
        })
      );
      let callsBeforeApply = 0;
      if (mixedPixels > 0) {
        await scaleInspector().findByText(/^1 sprite pixel contains mixed/u);
        callsBeforeApply = saveRemoval.mock.calls.length;
        await user.click(
          scaleInspector().getByRole("button", { name: "Apply 32×32" })
        );
      }
      expect(callsBeforeApply).toBe(0);
      await waitFor(() => {
        expect(saveRemoval).toHaveBeenCalledExactlyOnceWith({
          projectId,
          resultId,
          expectedSha256: sha256,
        });
        expect(
          screen.getByRole("region", { name: "Image editor" }).dataset.resultId
        ).toBe(restored.resultId);
      });
      await user.click(screen.getByRole("button", { name: /^Undo/u }));
      expect(
        screen.getByRole("region", { name: "Image editor" }).dataset.resultId
      ).toBe(resultId);
    }
  );

  it("blocks other saves while Bring back checks the pixels", async () => {
    const { openEditor, readRecord, previewRemoval, saveRemoval } = setup();
    const { scaleInput: _scaleInput, ...edited } = scaledRecord;
    const [scaledStep, ...rest] = edited.steps;
    readRecord.mockResolvedValue({
      ...edited,
      hasScaleInput: false,
      steps: [
        { ...scaledStep, local: { ...local, operation: "manualCleanup" } },
        scaledStep,
        ...rest,
      ],
    });
    const { promise, resolve } =
      Promise.withResolvers<Awaited<ReturnType<typeof previewRemoval>>>();
    previewRemoval.mockReturnValue(promise);
    openEditor();
    const user = userEvent.setup();
    await user.click(
      await scaleInspector().findByRole("button", {
        name: "Bring back to 32×32",
      })
    );
    // The editor counts the check as a save, so no tool drafts meanwhile.
    await screen.findByText("Wait for the current save to finish.");
    expect(saveRemoval).not.toHaveBeenCalled();
    resolve({
      width: 32,
      height: 32,
      png: "data:image/png;base64,",
      sha256: "a".repeat(64),
      mixedPixels: 0,
    });
    await waitFor(() => {
      expect(saveRemoval).toHaveBeenCalledOnce();
    });
  });

  it("finds the sprite size behind a rescaled Revision", async () => {
    const { openEditor, readRecord } = setup();
    const { scaleInput: _scaleInput, ...edited } = approvedRecord;
    const [approval, scaledStep, ...rest] = edited.steps;
    readRecord.mockResolvedValue({
      ...edited,
      hasScaleInput: false,
      // The opened Revision, already 64×64, precedes the new scale.
      steps: [
        {
          ...scaledStep,
          local: { ...local, operation: "manualCleanup", parameters: {} },
        },
        scaledStep,
        approval,
        scaledStep,
        ...rest,
      ],
    });
    openEditor();
    await expect(
      scaleInspector().findByRole("button", { name: "Bring back to 32×32" })
    ).resolves.toBeDefined();
  });

  it("leads a scaled Revision back to its sprite size in Grid", async () => {
    const { openEditor, readRecord } = setup();
    readRecord.mockResolvedValue(approvedRecord);
    const user = userEvent.setup();
    openEditor("revision");
    await scaleInspector().findByText(/^2× is applied/u);
    await user.click(
      scaleInspector().getByRole("button", { name: "Back to 32×32" })
    );
    const dock = screen.getByRole("toolbar", { name: "Editor tools" });
    expect(
      within(dock)
        .getByRole("button", { name: "Grid" })
        .getAttribute("aria-pressed")
    ).toBe("true");
  });

  it("reads the applied factor through an approval copy", async () => {
    const { openEditor, readRecord } = setup();
    readRecord.mockResolvedValue(approvedRecord);
    openEditor();
    await scaleInspector().findByText(/^2× is applied/u);
    expect(scaleInspector().getByLabelText("Size").textContent).toMatch(
      /32×32.*64×64/u
    );
    expect(applyButton()).toHaveProperty("disabled", true);
  });

  it.each([
    ["WRITE_FAILED", "Could not save and verify the scaled Candidate."],
    ["INTERNAL_SERVER_ERROR", "Could not scale the Candidate. Try again."],
  ])(
    "reports %s and clears the alert after a successful Apply",
    async (code, message) => {
      const { openEditor, applyScale } = setup();
      applyScale.mockRejectedValueOnce(new ORPCError(code));
      const user = userEvent.setup();
      openEditor();

      await waitFor(() => {
        expect(applyButton()).toHaveProperty("disabled", false);
      });
      await user.click(applyButton());

      const alert = await scaleInspector().findByRole("alert");
      const notice = within(alert);
      expect(notice.getByText("Scale failed")).toBeTruthy();
      expect(notice.getByText(message)).toBeTruthy();
      expect(applyScale).toHaveBeenCalledExactlyOnceWith({
        projectId,
        resultId,
        factor,
      });

      await waitFor(() => {
        expect(applyButton()).toHaveProperty("disabled", false);
      });
      await user.click(applyButton());
      await scaleInspector().findByText(/^2× is applied/u);
      expect(scaleInspector().queryByRole("alert")).toBeNull();
      expect(applyScale.mock.calls).toStrictEqual([
        [{ projectId, resultId, factor }],
        [{ projectId, resultId, factor }],
      ]);
    }
  );
});
