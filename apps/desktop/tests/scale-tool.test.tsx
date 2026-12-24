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
};

function setup() {
  const queryClient = new QueryClient();
  const readRecord = vi
    .fn<() => Promise<LibraryRecord>>()
    .mockResolvedValue(record);
  const applyScale = vi
    .fn<(input: unknown) => Promise<typeof scale.result>>()
    .mockResolvedValue(scale.result);
  const core = createTanstackQueryUtils(
    createORPCClient<ContractRouterClient<typeof contract>>({
      call: async (path, input) => {
        switch (path.join(".")) {
          case "library.record": {
            return await readRecord();
          }
          case "editing.applyIntegerScale": {
            return await applyScale(input);
          }
          default: {
            throw new Error(`Unexpected IPC request: ${path.join(".")}`);
          }
        }
      },
    })
  );
  const openEditor = () =>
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
            kind: "candidate",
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
  return { openEditor, readRecord, applyScale };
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

  it("blocks Apply on a record error and checks eligibility again when the editor reopens", async () => {
    const { openEditor, readRecord } = setup();
    readRecord.mockRejectedValueOnce(new ORPCError("RECORD_INVALID"));
    const editor = openEditor();

    const error = "Could not check scale input";
    await scaleInspector().findByText(error);
    expect(applyButton()).toHaveProperty("disabled", true);

    editor.unmount();
    openEditor();
    await waitFor(() => {
      expect(applyButton()).toHaveProperty("disabled", false);
    });
    expect(screen.queryAllByText(error)).toHaveLength(0);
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
      await screen.findByText(
        "Return to the unscaled Candidate to choose a different factor."
      );
      expect(scaleInspector().queryByRole("alert")).toBeNull();
      expect(applyScale.mock.calls).toStrictEqual([
        [{ projectId, resultId, factor }],
        [{ projectId, resultId, factor }],
      ]);
    }
  );
});
