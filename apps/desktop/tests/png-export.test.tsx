// @vitest-environment jsdom
import type {
  contract,
  ExportDestination,
  ExportDestinationInput,
  ExportHistoryEntry,
} from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import {
  QueryClient,
  QueryClientProvider,
  onlineManager,
} from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import fixture from "../../../packages/contracts/tests/fixtures/png-export.json";
import type { RevisionEntry } from "../src/renderer/features/candidates/ui/import-session";
import { ExportWorkspace } from "../src/renderer/features/exports/ui/export-workspace";

type Commands = ContractRouterClient<typeof contract>;
const png = "data:image/png;base64,ZmFrZQ==";

function revision(id: string, active: boolean): RevisionEntry {
  return {
    resultId: id,
    sourceId: fixture.result.revision.sourceId,
    approvedRevision: { ...fixture.result.revision, revisionId: id },
    imagePath: "revision.png",
    recordPath: "record.json",
    revisionResult: {
      resultId: id,
      sourceId: fixture.result.revision.sourceId,
      sha256: fixture.result.revision.sha256,
      ...fixture.result.actualSize,
      imagePath: "revision.png",
      recordPath: "record.json",
      hasAlpha: true,
    },
    activeRevision: active,
    assetName: "Knight",
  };
}

function setup(
  history: ExportHistoryEntry[] = [],
  revisionId = fixture.input.revisionId
) {
  onlineManager.setOnline(false);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- jsdom does not provide Canvas 2D.
    {
      clearRect: vi.fn<() => void>(),
      drawImage: vi.fn<() => void>(),
    } as unknown as CanvasRenderingContext2D
  );
  const chooseDestination = vi
    .fn<(input: ExportDestinationInput) => Promise<ExportDestination | null>>()
    .mockResolvedValue({
      selectionId: fixture.selectionId,
      path: fixture.result.path,
      replacesExisting: history.length > 0,
    });
  let receipts = history;
  const list = vi
    .fn<Commands["exports"]["list"]>()
    .mockImplementation(async () => await Promise.resolve(receipts));
  const writePng = vi
    .fn<Commands["exports"]["writePng"]>()
    .mockImplementation(async () => {
      receipts = [{ receipt: fixture.result, replacedByExportId: null }];
      return await Promise.resolve(fixture.result);
    });
  const openWrittenPng = vi
    .fn<Commands["exports"]["openWrittenPng"]>()
    .mockResolvedValue({
      width: 32,
      height: 32,
      preview: png,
      matchesWrittenPng: false,
    });
  const preparePng = vi
    .fn<Commands["exports"]["preparePng"]>()
    .mockResolvedValue({
      sourceSize: fixture.result.sourceSize,
      targetSize: fixture.result.targetSize,
      actualSize: fixture.result.actualSize,
      hd: false,
      palette: {
        id: fixture.result.validation.paletteId,
        name: "Knight palette",
        colors: ["#132b5b"],
      },
      blockFactor: fixture.result.validation.blockFactor,
    });
  const approvedRevisionPreview = vi
    .fn<Commands["assets"]["approvedRevisionPreview"]>()
    .mockResolvedValue(png);
  const entry = revision(revisionId, true);
  const generationRecords =
    revisionId === fixture.input.revisionId
      ? [entry]
      : [
          revision(fixture.input.revisionId, false),
          { ...entry, correctionParent: fixture.result.revision },
        ];
  const orpc = createTanstackQueryUtils({
    exports: { list, writePng, openWrittenPng, preparePng },
    assets: { approvedRevisionPreview },
  });
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ExportWorkspace
        orpc={orpc}
        entry={entry}
        intent={history.length > 0 ? "history" : "prepare"}
        project={{
          id: fixture.input.projectId,
          name: "Test",
          folder: "/project",
          generationRecords,
        }}
        showInFolder={async () => await Promise.resolve(true)}
        chooseDestination={chooseDestination}
        onBack={() => {}}
        onViewRevision={() => {}}
      />
    </QueryClientProvider>
  );
  return { user, chooseDestination, writePng, openWrittenPng };
}

describe("Approved Revision export", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    onlineManager.setOnline(true);
  });

  it("writes on explicit keyboard action offline and distinguishes current bytes from the verified write", async () => {
    const { user, writePng, openWrittenPng } = setup();
    const button = screen.getByRole("button", { name: "Export PNG" });
    await waitFor(() => {
      expect(button.hasAttribute("disabled")).toBeFalsy();
    });
    expect(writePng).not.toHaveBeenCalled();
    button.focus();
    await user.keyboard("{Enter}");
    await screen.findByRole("heading", { name: "Decoded from disk" });
    screen.getByText("64 × 64 px · decoded");
    screen.getByText("1,024 of 1,024 uniform");
    screen.getByText("Saved Palette Lock verified");
    await user.click(screen.getByRole("button", { name: "Open PNG at 1:1" }));
    await screen.findByText(
      "The file has changed since export. The receipt describes the earlier write."
    );
    await screen.findByText(/decoded now · actual 32 × 32 px/u);
    expect(
      screen.getByRole("button", { name: "1:1" }).getAttribute("aria-pressed")
    ).toBe("true");
    await user.click(screen.getByRole("button", { name: "Back to receipt" }));
    openWrittenPng.mockResolvedValueOnce({
      width: 64,
      height: 64,
      preview: png,
      matchesWrittenPng: true,
    });
    await user.click(screen.getByRole("button", { name: "Open PNG at 1:1" }));
    await screen.findByText(
      /Current bytes match E-[0-9A-F]{4}’s recorded hash/u
    );
    await screen.findByText(/decoded now · actual 64 × 64 px/u);
  });

  it("shows no receipt when the user cancels Save or verification fails", async () => {
    const { user, chooseDestination, writePng } = setup();
    const button = screen.getByRole("button", { name: "Export PNG" });
    await waitFor(() => {
      expect(button.hasAttribute("disabled")).toBeFalsy();
    });
    chooseDestination.mockResolvedValueOnce(null);
    await user.click(button);
    await waitFor(() => {
      expect(button.hasAttribute("disabled")).toBeFalsy();
    });
    expect(writePng).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
    writePng.mockRejectedValueOnce(new ORPCError("VALIDATION_FAILED"));
    await user.click(button);
    await screen.findByRole("heading", { name: "Validation failed" });
    expect(screen.getByRole("alert").textContent).toContain(
      "The PNG did not match the approved Revision."
    );
    expect(screen.queryByText("Verified written PNG")).toBeNull();
  });

  it("retries the same path after failed validation without reopening Save", async () => {
    const { user, chooseDestination, writePng } = setup();
    const button = screen.getByRole("button", { name: "Export PNG" });
    await waitFor(() => {
      expect(button.hasAttribute("disabled")).toBeFalsy();
    });
    writePng.mockRejectedValueOnce(new ORPCError("VALIDATION_FAILED"));
    await user.click(button);
    await screen.findByRole("heading", { name: "Validation failed" });
    const name = fixture.result.path.split("/").at(-1) ?? "";
    screen.getByText(
      `Retry writes ${name} again and verifies the newly written bytes.`
    );
    expect(chooseDestination).toHaveBeenLastCalledWith(
      expect.objectContaining({ revisionLabel: "R1" })
    );
    await user.click(screen.getByRole("button", { name: "Retry export" }));
    await screen.findByRole("heading", { name: "Decoded from disk" });
    expect(chooseDestination).toHaveBeenCalledTimes(2);
    expect(chooseDestination).toHaveBeenLastCalledWith(
      expect.objectContaining({
        retrySelectionId: fixture.selectionId,
        revisionLabel: "R1",
      })
    );
    expect(chooseDestination.mock.lastCall?.[0]).not.toHaveProperty(
      "suggestedName"
    );
    expect(writePng).toHaveBeenCalledTimes(2);
  });

  it.each([
    [
      "WRITE_FAILED",
      "Retry opens the Save dialog so you can choose another location.",
    ],
    [
      "DESTINATION_INSIDE_PROJECT",
      "Choose a location outside the project folder when the Save dialog reopens.",
    ],
    [
      "DESTINATION_PERMISSION_DENIED",
      "Choose a writable folder when the Save dialog reopens.",
    ],
  ])("reopens Save on retry after %s", async (code, note) => {
    const { user, chooseDestination, writePng } = setup();
    const button = screen.getByRole("button", { name: "Export PNG" });
    await waitFor(() => {
      expect(button.hasAttribute("disabled")).toBeFalsy();
    });
    writePng.mockRejectedValueOnce(new ORPCError(code));
    await user.click(button);
    await screen.findByRole("heading", { name: "Export failed" });
    expect(screen.getByText("Write").dataset.state).toBe("failed");
    screen.getByText(note);
    await user.click(screen.getByRole("button", { name: "Retry export" }));
    await screen.findByRole("heading", { name: "Decoded from disk" });
    expect(chooseDestination).toHaveBeenCalledTimes(2);
    expect(chooseDestination).toHaveBeenLastCalledWith(
      expect.objectContaining({ suggestedName: "knight.png" })
    );
    expect(chooseDestination.mock.lastCall?.[0]).not.toHaveProperty(
      "retrySelectionId"
    );
  });

  it("stages a known path and preserves its receipt when replacement is cancelled", async () => {
    const { user, chooseDestination, writePng } = setup(
      [{ receipt: fixture.result, replacedByExportId: null }],
      "4430e1c9-6d75-4e3c-92a9-6a7bbc85abfc"
    );
    const button = await screen.findByRole("button", { name: "Re-export R2…" });
    await waitFor(() => {
      expect(button.hasAttribute("disabled")).toBeFalsy();
    });
    await user.click(button);
    await screen.findByRole("heading", { name: "Replace PNG" });
    expect(chooseDestination).toHaveBeenCalledWith(
      expect.objectContaining({ previousExportId: fixture.result.exportId })
    );
    expect(writePng).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await screen.findByRole("heading", { name: "Previous export" });
    expect(writePng).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: /^View receipt/u }));
    await screen.findByRole("heading", { name: "Decoded from disk" });
  });
});
