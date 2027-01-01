// @vitest-environment jsdom
import type {
  contract,
  ExportDestination,
  ExportDestinationInput,
  ExportHistoryEntry,
  ExportHistoryIssue,
  PreparedPng,
} from "@gameartcraft/contracts";
import { Toaster } from "@gameartcraft/ui/components/sonner";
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
import { useState } from "react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import fixture from "../../../packages/contracts/tests/fixtures/png-export.json";
import type { RevisionEntry } from "../src/renderer/features/candidates/ui/import-session";
import type { ExportIntent } from "../src/renderer/features/exports/ui/export-data";
import { ExportWorkspace } from "../src/renderer/features/exports/ui/export-workspace";
import {
  ExportAgainButton,
  QuickExportButton,
  useQuickExport,
} from "../src/renderer/features/exports/ui/quick-export";

type Commands = ContractRouterClient<typeof contract>;
const png = "data:image/png;base64,ZmFrZQ==";

function godotCommands() {
  return {
    godotTarget: vi
      .fn<Commands["exports"]["godotTarget"]>()
      .mockResolvedValue({ status: "unset" }),
    saveGodotTarget: vi.fn<Commands["exports"]["saveGodotTarget"]>(),
    planGodotDelivery: vi.fn<Commands["exports"]["planGodotDelivery"]>(),
    deliverToGodot: vi.fn<Commands["exports"]["deliverToGodot"]>(),
  };
}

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

type PageProps = Omit<ComponentProps<typeof ExportWorkspace>, "intent">;

function QuickExport(props: PageProps) {
  const [view, setView] = useState("library");
  const [page, setPage] = useState<{ id: number; intent: ExportIntent }>();
  const quick = useQuickExport({
    ...props,
    exports: props.orpc.exports,
    view,
    onOpenPage: (_, intent) => {
      setPage((previous) => ({ id: (previous?.id ?? 0) + 1, intent }));
    },
  });
  return (
    <>
      <Toaster />
      {page && <ExportWorkspace {...props} {...page} key={page.id} />}
      <QuickExportButton quick={quick} entry={props.entry}>
        Export PNG…
      </QuickExportButton>
      <ExportAgainButton
        quick={quick}
        entry={props.entry}
        previous={fixture.result}
      />
      <button
        type="button"
        onClick={() => {
          setView("jobs");
        }}
      >
        Go to Jobs
      </button>
    </>
  );
}

function setup(
  history: ExportHistoryEntry[] = [],
  revisionId = fixture.input.revisionId,
  start: "page" | "library" = "page",
  preparation: Partial<PreparedPng> = {},
  issues: ExportHistoryIssue[] = [],
  godot: Partial<ReturnType<typeof godotCommands>> = {}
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
    .mockImplementation(
      async () => await Promise.resolve({ entries: receipts, issues })
    );
  const writePng = vi
    .fn<Commands["exports"]["writePng"]>()
    .mockImplementation(async () => {
      receipts = [
        {
          receipt: fixture.result,
          replacedByExportId: null,
          orderUnknown: false,
        },
      ];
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
      ...preparation,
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
    exports: {
      list,
      writePng,
      openWrittenPng,
      preparePng,
      ...godotCommands(),
      ...godot,
    },
    assets: { approvedRevisionPreview },
  });
  const user = userEvent.setup();
  const showInFolder = vi
    .fn<PageProps["showInFolder"]>()
    .mockResolvedValue(true);
  const props: PageProps = {
    orpc,
    entry,
    project: {
      id: fixture.input.projectId,
      name: "Test",
      folder: "/project",
      generationRecords,
    },
    showInFolder,
    chooseGodotRoot: async () => await Promise.resolve(null),
    chooseDestination,
    onBack: () => {},
    onViewRevision: () => {},
  };
  const { unmount } = render(
    <QueryClientProvider client={new QueryClient()}>
      {start === "library" ? (
        <QuickExport {...props} />
      ) : (
        <ExportWorkspace
          {...props}
          intent={{ kind: history.length > 0 ? "history" : "prepare" }}
        />
      )}
    </QueryClientProvider>
  );
  return {
    user,
    chooseDestination,
    writePng,
    openWrittenPng,
    showInFolder,
    unmount,
  };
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

  it("keeps the PNG export disabled while a Godot delivery runs", async () => {
    const { promise, reject } = Promise.withResolvers<never>();
    const { user } = setup(undefined, undefined, undefined, undefined, [], {
      godotTarget: vi
        .fn<Commands["exports"]["godotTarget"]>()
        .mockResolvedValue({
          status: "ready",
          root: "/games/knight",
          deliveryFolder: "/games/knight/gameartcraft",
          resFolder: "res://gameartcraft",
          godotVersion: "4.8",
          tested: true,
        }),
      planGodotDelivery: vi
        .fn<Commands["exports"]["planGodotDelivery"]>()
        .mockResolvedValue({
          path: "/games/knight/gameartcraft/knight.png",
          resPath: "res://gameartcraft/knight.png",
          state: { kind: "new" },
        }),
      deliverToGodot: vi
        .fn<Commands["exports"]["deliverToGodot"]>()
        .mockReturnValue(promise),
    });
    const button = screen.getByRole("button", { name: "Export PNG" });
    const deliver = await screen.findByRole("button", {
      name: /^Deliver R\d+ to Godot$/u,
    });
    await waitFor(() => {
      expect(button.hasAttribute("disabled")).toBeFalsy();
      expect(deliver.hasAttribute("disabled")).toBeFalsy();
    });
    await user.click(deliver);
    await waitFor(() => {
      expect(button.hasAttribute("disabled")).toBeTruthy();
    });
    reject(new Error("failed"));
    await waitFor(() => {
      expect(button.hasAttribute("disabled")).toBeFalsy();
    });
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

  it("directs a damaged Revision back to editing instead of retrying the destination", async () => {
    const { user, writePng } = setup();
    const button = screen.getByRole("button", { name: "Export PNG" });
    await waitFor(() => {
      expect(button.hasAttribute("disabled")).toBeFalsy();
    });
    writePng.mockRejectedValueOnce(new ORPCError("INVALID_REVISION_PNG"));
    await user.click(button);
    await screen.findByText(/Select another Revision or edit the asset/u);
    expect(button.hasAttribute("disabled")).toBeTruthy();
    const choose = screen.getByRole("button", { name: "Choose…" });
    expect(choose.hasAttribute("disabled")).toBeTruthy();
    await user.click(choose);
    await user.keyboard("{Control>}{Enter}{/Control}");
    expect(writePng).toHaveBeenCalledOnce();
    expect(screen.getByRole("alert").textContent).toContain("invalid PNG");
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
    [
      "RECEIPT_UNAVAILABLE",
      "Check the project's png-exports folder before retrying.",
    ],
    [
      "RECEIPT_PERMISSION_DENIED",
      "Check the project's write access before retrying.",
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

  it.each(["prepare", "comparison", "receipt"] as const)(
    "names unreadable records and waiting destinations in %s",
    async (surface) => {
      const entries =
        surface === "prepare"
          ? []
          : [
              {
                receipt: fixture.result,
                replacedByExportId: null,
                orderUnknown: false,
              },
            ];
      setup(
        entries,
        surface === "comparison"
          ? "4430e1c9-6d75-4e3c-92a9-6a7bbc85abfc"
          : undefined,
        "page",
        {},
        [
          { reason: "RECEIPT_UNREADABLE", file: "png-exports/empty.json" },
          { reason: "PENDING_UNREADABLE", file: "png-exports/pending.json" },
          { reason: "DESTINATION_UNCONFIRMED", file: "/delivery/waiting.png" },
        ]
      );
      await screen.findByRole("heading", {
        name: {
          prepare: "Export PNG",
          comparison: "Previous export",
          receipt: "Decoded from disk",
        }[surface],
      });
      const notice = await screen.findByRole("status", {
        name: "Export receipt issues",
      });
      expect(notice.textContent).toContain(
        "Unreadable export records were left unchanged."
      );
      expect(notice.textContent).toContain("png-exports/empty.json");
      expect(notice.textContent).toContain("png-exports/pending.json");
      expect(notice.textContent).toContain("/delivery/waiting.png");
      expect(notice.textContent).toContain(
        "when its destination folder is accessible again"
      );
    }
  );

  it("shows both tied receipts as order unknown without the current-write tone", async () => {
    setup([
      { receipt: fixture.result, replacedByExportId: null, orderUnknown: true },
      {
        receipt: { ...fixture.result, exportId: fixture.replacedByExportId },
        replacedByExportId: null,
        orderUnknown: true,
      },
    ]);
    const rows = await screen.findAllByRole("button", {
      name: /^View receipt/u,
    });
    expect(
      rows.map((row) => row.querySelector("small")?.textContent)
    ).toStrictEqual(["Order unknown", "Order unknown"]);
    for (const row of rows) {
      expect(row.querySelector("[data-tone]")).toBeNull();
    }
    expect(
      screen.queryByRole("status", { name: "Export receipt issues" })
    ).toBeNull();
  });

  it("keeps the Godot path of a receipt without asking for the current target", async () => {
    const { user } = setup([
      {
        receipt: {
          ...fixture.result,
          resPath: "res://gameartcraft/knight.png",
        },
        replacedByExportId: null,
        orderUnknown: false,
      },
    ]);
    await user.click(
      await screen.findByRole("button", { name: /^View receipt/u })
    );
    await expect(
      screen.findByText("res://gameartcraft/knight.png")
    ).resolves.toBeTruthy();
  });

  it("stages a known path and preserves its receipt when replacement is cancelled", async () => {
    const { user, chooseDestination, writePng } = setup(
      [
        {
          receipt: fixture.result,
          replacedByExportId: null,
          orderUnknown: false,
        },
      ],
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

  it.each([
    [
      "Grid 64×64 from 1234×1275 source",
      { sourceSize: { width: 1234, height: 1275 }, blockFactor: null },
    ],
    ["Grid 32×32 from 128×128 source · 2×2 blocks", {}],
    [
      "Source size kept · 64×64",
      {
        sourceSize: fixture.result.actualSize,
        blockFactor: null,
        palette: null,
      },
    ],
  ])("says what preparation did: %s", async (text, preparation) => {
    setup([], undefined, "page", preparation);
    await screen.findByText(text);
    expect(screen.queryByText(/No integer scale/u)).toBeNull();
  });

  it("shows the verification checks only once a file has been read back", async () => {
    const { user } = setup();
    const button = screen.getByRole("button", { name: "Export PNG" });
    await waitFor(() => {
      expect(button.hasAttribute("disabled")).toBeFalsy();
    });
    screen.getByRole("heading", { name: "Will verify written PNG" });
    expect(screen.queryByRole("table")).toBeNull();
    await user.click(button);
    await screen.findByRole("heading", { name: "Verified written PNG" });
    expect(screen.getAllByText("Pass")).toHaveLength(5);
  });
});

const exportButton = () => screen.getByRole("button", { name: "Export PNG…" });

describe("Quick export", () => {
  // jsdom has no pointer capture, which Sonner takes on each toast press.
  if (!("setPointerCapture" in Element.prototype)) {
    Object.assign(Element.prototype, { setPointerCapture: () => {} });
  }

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    onlineManager.setOnline(true);
  });

  it("writes a verified PNG from Save and links the file and its receipt", async () => {
    const { user, chooseDestination, writePng, showInFolder } = setup(
      [],
      undefined,
      "library"
    );
    const pending = Promise.withResolvers<typeof fixture.result>();
    writePng.mockImplementationOnce(async () => await pending.promise);
    await user.click(exportButton());
    const writing = await screen.findByRole("button", { name: "Writing PNG…" });
    expect(document.activeElement).toBe(writing);
    await user.click(writing);
    await user.click(screen.getByRole("button", { name: /^Export again/u }));
    expect(chooseDestination).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        suggestedName: "knight.png",
        revisionLabel: "R1",
      })
    );
    pending.resolve(fixture.result);
    await screen.findByText("Exported E-E14E");
    screen.getByText("knight.png · 64 × 64 px · verified");
    expect(screen.queryByRole("region", { name: "PNG export" })).toBeNull();
    expect(document.activeElement).toBe(exportButton());

    await user.click(screen.getByRole("button", { name: "Show in Finder" }));
    expect(showInFolder).toHaveBeenCalledWith(fixture.receiptInput);
    showInFolder.mockResolvedValueOnce(false);
    await user.click(screen.getByRole("button", { name: "Show in Finder" }));
    await screen.findByText("Could not show the PNG at this path.");
  });

  it("opens the receipt of the PNG it wrote", async () => {
    const { user } = setup([], undefined, "library");
    await user.click(exportButton());
    await user.click(
      await screen.findByRole("button", { name: "View receipt" })
    );
    await screen.findByRole("heading", { name: "Decoded from disk" });
    expect(screen.queryByText("64 × 64 px · decoded")).not.toBeNull();
  });

  it("does nothing when Save is cancelled", async () => {
    const { user, chooseDestination, writePng } = setup(
      [],
      undefined,
      "library"
    );
    chooseDestination.mockResolvedValueOnce(null);
    await user.click(exportButton());
    await waitFor(() => {
      expect(exportButton().getAttribute("aria-disabled")).not.toBe("true");
    });
    expect(writePng).not.toHaveBeenCalled();
    expect(screen.queryByText(/^Exported/u)).toBeNull();
    expect(screen.queryByRole("region", { name: "PNG export" })).toBeNull();
  });

  it("rewrites the previous file without a new Save dialog name", async () => {
    const { user, chooseDestination, writePng } = setup(
      [
        {
          receipt: fixture.result,
          replacedByExportId: null,
          orderUnknown: false,
        },
      ],
      undefined,
      "library"
    );
    await user.click(
      screen.getByRole("button", { name: "Export again to knight.png" })
    );
    await screen.findByText("Exported E-E14E");
    expect(chooseDestination).toHaveBeenCalledExactlyOnceWith({
      ...fixture.input,
      revisionLabel: "R1",
      previousExportId: fixture.result.exportId,
    });
    expect(writePng).toHaveBeenCalledOnce();
  });

  it("opens the Export page on a failed write and retries from a new Save dialog", async () => {
    const { user, chooseDestination, writePng } = setup(
      [],
      undefined,
      "library"
    );
    writePng.mockRejectedValueOnce(
      new ORPCError("DESTINATION_PERMISSION_DENIED")
    );
    await user.click(exportButton());
    await screen.findByRole("heading", { name: "Export failed" });
    expect(screen.getByText("Write").dataset.state).toBe("failed");
    screen.getByText("Choose a writable folder when the Save dialog reopens.");
    screen.getByRole("heading", { name: "PNG was not written" });
    expect(screen.queryByRole("table")).toBeNull();
    chooseDestination.mockResolvedValueOnce(null);
    const retry = screen.getByRole("button", { name: "Retry export" });
    await waitFor(() => {
      expect(retry.hasAttribute("disabled")).toBeFalsy();
    });
    await user.click(retry);
    await waitFor(() => {
      expect(retry.hasAttribute("disabled")).toBeFalsy();
    });
    screen.getByRole("heading", { name: "Export failed" });
    await user.click(retry);
    await screen.findByRole("heading", { name: "Decoded from disk" });
    expect(chooseDestination).toHaveBeenLastCalledWith(
      expect.objectContaining({ suggestedName: "knight.png" })
    );
  });

  it("retries failed validation at the same path from the Export page", async () => {
    const { user, chooseDestination, writePng } = setup(
      [],
      undefined,
      "library"
    );
    writePng.mockRejectedValueOnce(new ORPCError("VALIDATION_FAILED"));
    await user.click(exportButton());
    await screen.findByRole("heading", { name: "Validation failed" });
    screen.getByText("Fail");
    screen.getByText(
      "Retry writes knight.png again and verifies the newly written bytes."
    );
    const retry = screen.getByRole("button", { name: "Retry export" });
    await waitFor(() => {
      expect(retry.hasAttribute("disabled")).toBeFalsy();
    });
    await user.click(retry);
    await screen.findByRole("heading", { name: "Decoded from disk" });
    expect(chooseDestination).toHaveBeenLastCalledWith(
      expect.objectContaining({ retrySelectionId: fixture.selectionId })
    );
  });

  it("opens the Export page when no save location could be chosen", async () => {
    const { user, chooseDestination } = setup([], undefined, "library");
    chooseDestination.mockRejectedValueOnce(new Error("No save folder"));
    await user.click(exportButton());
    await screen.findByRole("heading", { name: "Export failed" });
    expect(screen.getByRole("alert").textContent).toContain(
      "Could not choose a save location. Try again."
    );
    screen.getByText("Retry opens the Save dialog again.");
  });

  it("does not replay the failure after another Revision was chosen", async () => {
    const { user, writePng } = setup(
      [],
      "4430e1c9-6d75-4e3c-92a9-6a7bbc85abfc",
      "library"
    );
    writePng.mockRejectedValueOnce(new ORPCError("WRITE_FAILED"));
    await user.click(exportButton());
    await screen.findByRole("heading", { name: "Export failed" });
    for (const name of [/R1/u, /R2/u]) {
      const revisions = screen.getByRole("combobox", {
        name: "Approved Revision",
      });
      // oxlint-disable-next-line eslint/no-await-in-loop -- Each choice starts from the previous one.
      await waitFor(() => {
        expect(revisions.hasAttribute("disabled")).toBeFalsy();
      });
      // oxlint-disable-next-line eslint/no-await-in-loop -- Each choice starts from the previous one.
      await user.click(revisions);
      // oxlint-disable-next-line eslint/no-await-in-loop -- Each choice starts from the previous one.
      await user.click(await screen.findByRole("option", { name }));
      // oxlint-disable-next-line eslint/no-await-in-loop -- Each choice starts from the previous one.
      await screen.findByRole("heading", { name: "Export PNG" });
    }
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("takes its notification away when another workspace opens", async () => {
    const { user } = setup([], undefined, "library");
    await user.click(exportButton());
    await screen.findByText("Exported E-E14E");
    await user.click(screen.getByRole("button", { name: "Go to Jobs" }));
    await waitFor(() => {
      expect(screen.queryByText("Exported E-E14E")).toBeNull();
    });
  });

  it("takes its notification away when the project closes", async () => {
    const { user, unmount } = setup([], undefined, "library");
    await user.click(exportButton());
    await screen.findByText("Exported E-E14E");
    unmount();
    render(<Toaster />);
    // oxlint-disable-next-line promise/avoid-new -- Outlast Sonner's replay of open toasts.
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
    expect(screen.queryByText(/^Exported/u)).toBeNull();
  });

  it("stays silent when the project closes during the write", async () => {
    const { user, writePng, unmount } = setup([], undefined, "library");
    const pending = Promise.withResolvers<typeof fixture.result>();
    writePng.mockImplementationOnce(async () => await pending.promise);
    await user.click(exportButton());
    await screen.findByRole("button", { name: "Writing PNG…" });
    unmount();
    render(<Toaster />);
    pending.resolve(fixture.result);
    await pending.promise;
    // oxlint-disable-next-line promise/avoid-new -- Outlast the mutation's settle callbacks.
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
    expect(screen.queryByText(/^Exported/u)).toBeNull();
  });
});
