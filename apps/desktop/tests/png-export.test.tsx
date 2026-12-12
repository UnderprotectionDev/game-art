// @vitest-environment jsdom
import type { contract, ExportHistoryEntry } from "@gameartcraft/contracts";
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
import { RevisionExport } from "../src/renderer/features/exports/ui/revision-export";

type Commands = ContractRouterClient<typeof contract>["exports"];

function setup(
  history: ExportHistoryEntry[] = [],
  revisionId = fixture.input.revisionId
) {
  onlineManager.setOnline(false);
  const chooseDestination = vi
    .fn<() => Promise<string | null>>()
    .mockResolvedValue(fixture.selectionId);
  let receipts = history;
  const list = vi
    .fn<Commands["list"]>()
    .mockImplementation(async () => await Promise.resolve(receipts));
  const writePng = vi
    .fn<Commands["writePng"]>()
    .mockImplementation(async () => {
      receipts = [{ receipt: fixture.result, replacedByExportId: null }];
      return await Promise.resolve(fixture.result);
    });
  const openWrittenPng = vi.fn<Commands["openWrittenPng"]>().mockResolvedValue({
    width: 32,
    height: 32,
    preview: "data:image/png;base64,ZmFrZQ==",
    matchesWrittenPng: false,
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- jsdom does not provide Canvas 2D.
    {
      clearRect: vi.fn<() => void>(),
      drawImage: vi.fn<() => void>(),
    } as unknown as CanvasRenderingContext2D
  );
  vi.stubGlobal(
    "Image",
    class extends EventTarget {
      readonly naturalWidth = 32;
      readonly naturalHeight = 32;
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
  const exports = createTanstackQueryUtils({ list, writePng, openWrittenPng });
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RevisionExport
        exports={exports}
        revision={{ ...fixture.input, revisionId }}
        assetId={fixture.historyInput.assetId}
        size={fixture.result.actualSize}
        showInFolder={async () => await Promise.resolve(true)}
        chooseDestination={chooseDestination}
      />
    </QueryClientProvider>
  );
  const button = screen.getByRole("button", { name: "Export PNG" });
  return { user, button, chooseDestination, writePng, openWrittenPng };
}

describe("Approved Revision export", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    onlineManager.setOnline(true);
  });

  it("writes on explicit keyboard action offline and distinguishes current bytes from the verified write", async () => {
    const { user, button, writePng, openWrittenPng } = setup();
    expect(writePng).not.toHaveBeenCalled();
    button.focus();
    await user.keyboard("{Enter}");
    await screen.findByText("PNG validated at export");
    screen.getByText("64 × 64 px decoded");
    screen.getByText("2 × 2 RGBA blocks verified");
    expect(screen.getByText("Saved Palette Lock verified")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Open written PNG" }));
    await screen.findByText("The file has changed since export.");
    expect(screen.getByText("Actual Size 32 × 32 px")).toBeTruthy();
    expect(screen.getByText("Revision Target Size: Unknown")).toBeTruthy();
    openWrittenPng.mockResolvedValueOnce({
      width: 64,
      height: 64,
      preview: "data:image/png;base64,ZmFrZQ==",
      matchesWrittenPng: true,
    });
    await user.click(screen.getByRole("button", { name: "Open written PNG" }));
    await screen.findByText("Source Size: 128 × 128 px");
    expect(screen.getByText("Revision Target Size: 64 × 64 px")).toBeTruthy();
  });

  it("shows no success for a cancelled save or a failed validation", async () => {
    const { user, button, chooseDestination, writePng } = setup();
    chooseDestination.mockResolvedValueOnce(null);
    await user.click(button);
    await waitFor(() => {
      expect(button.hasAttribute("disabled")).toBeFalsy();
    });
    expect(writePng).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
    writePng.mockRejectedValueOnce(new ORPCError("VALIDATION_FAILED"));
    await user.click(button);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(
      "The PNG did not match the approved Revision."
    );
    expect(screen.queryByText("PNG validated at export")).toBeNull();
  });

  it("loads a previous Revision receipt and preserves it when replacement is cancelled", async () => {
    const selectedRevisionId = "4430e1c9-6d75-4e3c-92a9-6a7bbc85abfc";
    const { user, chooseDestination, writePng, openWrittenPng } = setup(
      [{ receipt: fixture.result, replacedByExportId: null }],
      selectedRevisionId
    );
    await screen.findByText(
      `Source Revision ${fixture.input.revisionId.slice(0, 8)}`
    );
    expect(
      screen.getByText(
        `Selected Revision ${selectedRevisionId.slice(0, 8)} · 64 × 64 px`
      )
    ).toBeTruthy();
    chooseDestination.mockResolvedValueOnce(null);
    const replace = screen.getByRole("button", {
      name: "Re-export to this path",
    });
    replace.focus();
    await user.keyboard("{Enter}");
    expect(chooseDestination).toHaveBeenCalledWith({
      ...fixture.input,
      revisionId: selectedRevisionId,
      previousExportId: fixture.result.exportId,
    });
    expect(writePng).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Open written PNG" }));
    await screen.findByText("The file has changed since export.");
    expect(openWrittenPng).toHaveBeenCalledWith(
      fixture.receiptInput,
      expect.anything()
    );
    screen.getByText("Actual Size 32 × 32 px");
  });

  it("offers no re-export to a path another export has taken", async () => {
    setup([
      {
        receipt: fixture.result,
        replacedByExportId: fixture.replacedByExportId,
      },
    ]);
    await screen.findByText(
      `Replaced by Export ${fixture.replacedByExportId.slice(0, 8)} at this path.`
    );
    expect(
      screen.queryByRole("button", { name: "Re-export to this path" })
    ).toBeNull();
  });
});
