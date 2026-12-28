// @vitest-environment jsdom
import { importErrors } from "@gameartcraft/contracts";
import type {
  Candidate,
  Gallery,
  GalleryCandidate,
  ImportInspection,
  LibraryRecord,
  contract,
} from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import examples from "../../../packages/contracts/tests/fixtures/png-import.json";
import { ImportConfirmation } from "../src/renderer/features/candidates/ui/import-confirmation";
import { PngImport } from "../src/renderer/features/candidates/ui/png-import";
import { useProjectLibraryStore } from "../src/renderer/features/library/ui/library-state";

type Client = ContractRouterClient<typeof contract>;
type Assets = Client["assets"];

type SavedImport = Pick<
  GalleryCandidate,
  "result" | "targetSize" | "artType" | "fileName"
> &
  Partial<Pick<GalleryCandidate, "origin" | "parentResultId" | "operation">>;

function galleryFor(imports: SavedImport[]): Gallery {
  const saved = imports.map((item): GalleryCandidate => ({
    ...item,
    origin: item.origin ?? "import",
  }));
  return {
    approved: [],
    previous: [],
    imports: saved.filter((item) => item.origin === "import"),
    candidates: saved,
  };
}

function savedImport(result: Candidate, name?: string): SavedImport {
  return {
    result,
    targetSize: null,
    artType: null,
    ...(name === undefined ? {} : { fileName: name }),
  };
}

function recordFor({ result, targetSize }: SavedImport): LibraryRecord {
  return {
    source: {
      sourceId: result.sourceId,
      imagePath: result.imagePath,
      sha256: result.sha256,
    },
    origin: "import",
    steps: [
      {
        schemaVersion: 1,
        kind: "import",
        result,
        revision: null,
        correctionParent: null,
        targetSize,
        local: null,
      },
    ],
    generation: null,
    hasScaleInput: false,
    ...(targetSize && { pendingPreparation: { targetSize, hd: false } }),
  };
}

const file = "/Downloads/fern.png";
const preview = "data:image/png;base64,aW1hZ2U=";
function ApprovingFeature(
  props: Omit<
    Parameters<typeof PngImport>[0],
    "renderCandidateApproval" | "approvedCandidateIds" | "library"
  >
) {
  const library = useProjectLibraryStore(props.projectId);
  const [approved, setApproved] = useState<ReadonlySet<string>>(new Set());
  return (
    <>
      {/* The titlebar owns the one search field in the app. */}
      <input
        aria-label="Search assets"
        onChange={(event) => {
          library.actions.search(event.target.value);
        }}
      />
      <PngImport
        {...props}
        library={library}
        approvedCandidateIds={approved}
        renderCandidateApproval={(candidate) => (
          <button
            type="button"
            onClick={() => {
              setApproved(new Set([candidate.resultId]));
            }}
          >
            Review original
          </button>
        )}
      />
    </>
  );
}

async function importButton() {
  // The empty Library repeats the toolbar action; the toolbar comes first.
  const [button] = await screen.findAllByRole<HTMLButtonElement>("button", {
    name: "Import PNG",
  });
  if (button === undefined) {
    throw new Error("Import PNG is required");
  }
  await waitFor(() => {
    expect(button.disabled).toBeFalsy();
  });
  return button;
}

function setup(
  initial: SavedImport[] = [],
  inspected: Partial<ImportInspection> = {}
) {
  let saved = [...initial];
  const choose = vi.fn<() => Promise<string | null>>().mockResolvedValue(file);
  const importPng = vi
    .fn<Assets["importPng"]>()
    .mockImplementation(async ({ targetSize, artType }) => {
      saved = [
        {
          result: examples.candidate,
          targetSize: targetSize ?? null,
          artType: artType ?? null,
          fileName: "fern.png",
        },
        ...saved,
      ];
      return await Promise.resolve(examples.candidate);
    });
  const listGallery = vi.fn<Client["library"]["list"]>().mockImplementation(
    async ({ filter }) =>
      await Promise.resolve({
        ...galleryFor(saved),
        ...(filter && {
          matchedResults: saved
            .filter(
              (item) => item.fileName?.includes(filter.text ?? "") === true
            )
            .map((item) => item.result.resultId),
        }),
      })
  );
  const record = vi
    .fn<Client["library"]["record"]>()
    .mockImplementation(async ({ resultId }) => {
      const found = saved.find((item) => item.result.resultId === resultId);
      if (found === undefined) {
        throw new ORPCError("RECORD_INVALID");
      }
      return await Promise.resolve(recordFor(found));
    });
  const importedSourcePreview = vi
    .fn<Assets["importedSourcePreview"]>()
    .mockResolvedValue(preview);
  const inspectImport = vi.fn<Assets["inspectImport"]>().mockResolvedValue({
    file,
    preview,
    width: 2,
    height: 2,
    byteLength: 120,
    pixelArtEligible: true,
    sha256: examples.candidate.sha256,
    selectionId: "b26c4617-d157-4654-9754-f74fbb82062c",
    ...inspected,
  });
  const discardImport = vi
    .fn<Assets["discardImport"]>()
    .mockResolvedValue(null);
  const tools = vi
    .fn<NonNullable<Parameters<typeof PngImport>[0]["renderCandidateTools"]>>()
    .mockImplementation((_candidate, _settings, { onBack }) => (
      <section aria-label="Editor">
        <button
          type="button"
          onClick={() => {
            onBack();
          }}
        >
          Library
        </button>
      </section>
    ));
  const queryClient = new QueryClient();
  const renderFeature = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <ApprovingFeature
          assets={
            createTanstackQueryUtils({
              assets: {
                importPng,
                importedSourcePreview,
                inspectImport,
                discardImport,
                discardCandidates: vi.fn<Assets["discardCandidates"]>(),
                restoreDiscarded: vi.fn<Assets["restoreDiscarded"]>(),
              },
            }).assets
          }
          catalog={
            createTanstackQueryUtils({
              library: {
                catalogNeedsRebuild: vi
                  .fn<Client["library"]["catalogNeedsRebuild"]>()
                  .mockResolvedValue(false),
                list: listGallery,
                preview: importedSourcePreview,
                saveAssetTags: vi.fn<Client["library"]["saveAssetTags"]>(),
                record,
              },
            }).library
          }
          projectId={examples.input.projectId}
          choosePng={choose}
          renderCandidateTools={tools}
        />
      </QueryClientProvider>
    );
  const mounted = renderFeature();
  return {
    choose,
    tools,
    importPng,
    inspectImport,
    discardImport,
    importedSourcePreview,
    listGallery,
    mounted,
    renderFeature,
  };
}

describe("Import PNG", () => {
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
  });

  it("previews without writing, confirms the selected PNG offline and opens the same candidate", async () => {
    onlineManager.setOnline(false);
    const { importPng } = setup();
    fireEvent.click(await importButton());
    await screen.findByRole("img", { name: "Selected PNG preview" });
    expect(importPng).not.toHaveBeenCalled();
    expect(screen.getByText(file)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Import and edit" }));
    await screen.findByRole("heading", { name: "fern.png imported" });
    expect(importPng.mock.calls[0]?.[0]).toMatchObject({
      projectId: examples.input.projectId,
      selectionId: "b26c4617-d157-4654-9754-f74fbb82062c",
    });
    await screen.findByRole("region", { name: "Editor" }, { timeout: 2500 });
  });

  it("cancels the automatic Editor transition if the confirmation unmounts", () => {
    vi.useFakeTimers();
    try {
      const onContinue = vi.fn<() => void>();
      const { unmount } = render(
        <ImportConfirmation
          draft={{ file }}
          pending={false}
          saved={examples.candidate}
          onChange={vi.fn<() => void>()}
          onCancel={vi.fn<() => void>()}
          onConfirm={vi.fn<() => void>()}
          onContinue={onContinue}
          onOpenExisting={vi.fn<() => void>()}
          onImportAgain={vi.fn<() => void>()}
        />
      );
      expect(screen.getByText("Import complete")).toBeTruthy();
      act(() => {
        vi.advanceTimersByTime(500);
      });
      expect(onContinue).not.toHaveBeenCalled();
      unmount();
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(onContinue).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows recovered imports offline without selecting the external file", async () => {
    onlineManager.setOnline(false);
    setup([savedImport(examples.candidate)]);
    await screen.findByRole("img", { name: "Saved Candidate preview" });
    expect(screen.getAllByText("Approval pending")).not.toHaveLength(0);
  });

  it("does not show cached Candidates while reopening a project with the same identity", async () => {
    const { listGallery, mounted, renderFeature } = setup([
      savedImport(examples.candidate),
    ]);
    await screen.findByRole("img", { name: "Saved Candidate preview" });
    mounted.unmount();

    const next = Promise.withResolvers<Gallery>();
    listGallery.mockReturnValueOnce(next.promise);
    renderFeature();
    expect(screen.queryByText("Approval pending")).toBeNull();
    next.resolve(galleryFor([]));
    await screen.findByText("Your Library starts here");
  });

  it("does not create a Candidate on chooser cancellation, invalid PNG, or preview cancellation", async () => {
    const { choose, inspectImport, importPng, discardImport } = setup();
    choose.mockResolvedValueOnce(null);
    inspectImport.mockRejectedValueOnce(new ORPCError("INVALID_PNG"));
    fireEvent.click(await importButton());
    await waitFor(() => {
      expect(choose).toHaveBeenCalledOnce();
    });
    expect(importPng).not.toHaveBeenCalled();
    fireEvent.click(await importButton());
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Choose a valid PNG.");
    expect(importPng).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Choose PNG…" }));
    await screen.findByRole("img", { name: "Selected PNG preview" });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await importButton();
    expect(discardImport).toHaveBeenCalledOnce();
    expect(importPng).not.toHaveBeenCalled();
  });

  it("leaves the import screen with Escape", async () => {
    const { discardImport } = setup();
    fireEvent.click(await importButton());
    await screen.findByRole("img", { name: "Selected PNG preview" });
    fireEvent.keyDown(document.body, { key: "Escape" });
    await importButton();
    expect(discardImport).toHaveBeenCalledOnce();
  });

  it("leaves the import screen with Escape from a size field", async () => {
    const { discardImport } = setup();
    fireEvent.click(await importButton());
    await screen.findByRole("img", { name: "Selected PNG preview" });
    fireEvent.click(screen.getByRole("button", { name: "Custom" }));
    const width = screen.getByLabelText("Sprite width");
    width.focus();
    fireEvent.keyDown(width, { key: "Escape" });
    await importButton();
    expect(discardImport).toHaveBeenCalledOnce();
  });

  it("requires a fresh confirmation after a changed file and never retries an older selection", async () => {
    const user = userEvent.setup();
    const { importPng, inspectImport } = setup();
    importPng.mockRejectedValueOnce(new ORPCError("FILE_CHANGED"));
    const button = await importButton();
    button.focus();
    await user.keyboard("{Enter}");
    await screen.findByRole("img", { name: "Selected PNG preview" });
    await user.click(screen.getByRole("button", { name: "Import and edit" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("changed after preview");
    expect(screen.queryByRole("button", { name: "Retry import" })).toBeNull();
    inspectImport.mockResolvedValueOnce({
      file,
      preview,
      width: 2,
      height: 2,
      byteLength: 130,
      pixelArtEligible: true,
      sha256: examples.candidate.sha256,
      selectionId: "083988b4-63d7-4f3a-ad31-9cce8e8a29e0",
    });
    await user.click(screen.getByRole("button", { name: "Choose PNG…" }));
    await screen.findByRole("button", { name: "Import and edit" });
    expect(importPng).toHaveBeenCalledOnce();
    await user.click(screen.getByRole("button", { name: "Import and edit" }));
    await screen.findByRole("heading", { name: "fern.png imported" });
    expect(importPng.mock.lastCall?.[0]).toMatchObject({
      projectId: examples.input.projectId,
      selectionId: "083988b4-63d7-4f3a-ad31-9cce8e8a29e0",
    });
  });

  it("passes the selected pixel-art target to the Editor without resizing the imported Source", async () => {
    const { tools, importPng } = setup();
    fireEvent.click(await importButton());
    await screen.findByRole("img", { name: "Selected PNG preview" });
    fireEvent.click(screen.getByRole("button", { name: "Custom" }));
    fireEvent.change(screen.getByLabelText("Sprite width"), {
      target: { value: "64" },
    });
    fireEvent.change(screen.getByLabelText("Sprite height"), {
      target: { value: "32" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Import and edit" }));
    await screen.findByRole("region", { name: "Editor" }, { timeout: 2500 });
    expect(tools.mock.lastCall?.slice(0, 2)).toStrictEqual([
      examples.candidate,
      { artType: "pixelArt", targetSize: { width: 64, height: 32 } },
    ]);
    expect(importPng.mock.lastCall?.[0]).toMatchObject({
      artType: "pixelArt",
      targetSize: { width: 64, height: 32 },
    });
  });

  it("opens only the newly confirmed Candidate and keeps older imports in the gallery", async () => {
    const older = {
      ...examples.candidate,
      resultId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    };
    const { tools } = setup([savedImport(older)]);
    await screen.findByRole("button", { name: /Imported PNG aaaaaaaa/u });
    expect(screen.getAllByRole("button", { name: "Import PNG" })).toHaveLength(
      1
    );
    fireEvent.click(screen.getByRole("button", { name: "Import PNG" }));
    await screen.findByRole("img", { name: "Selected PNG preview" });
    fireEvent.click(screen.getByRole("button", { name: "Import and edit" }));
    await screen.findByRole("region", { name: "Editor" }, { timeout: 2500 });
    expect(tools.mock.lastCall?.[0]).toStrictEqual(examples.candidate);
    expect(
      screen.queryByRole("button", { name: /Imported PNG aaaaaaaa/u })
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Library" }));
    const newest = await screen.findByRole("button", { name: /^fern/u });
    const olderTile = screen.getByRole("button", {
      name: /Imported PNG aaaaaaaa/u,
    });
    const tiles = screen.getAllByRole("button", {
      name: /^fern|Imported PNG aaaaaaaa/u,
    });
    expect(tiles).toStrictEqual([newest, olderTile]);
    fireEvent.click(olderTile);
    await waitFor(() => {
      expect(olderTile.getAttribute("aria-pressed")).toBe("true");
    });
    fireEvent.click(
      await screen.findByRole("button", { name: "Open in Editor" })
    );
    expect(tools.mock.lastCall?.[0]).toStrictEqual(older);
  });

  it("opens HD at the original dimensions and forwards the mode for background editing", async () => {
    const { tools, importPng } = setup();
    fireEvent.click(await importButton());
    await screen.findByRole("img", { name: "Selected PNG preview" });
    fireEvent.click(screen.getByRole("button", { name: "Custom" }));
    fireEvent.change(screen.getByLabelText("Sprite width"), {
      target: { value: "32" },
    });
    fireEvent.click(screen.getByRole("button", { name: "HD" }));
    expect(screen.getByLabelText<HTMLInputElement>("Target width").value).toBe(
      "2"
    );
    expect(
      screen.getByLabelText<HTMLInputElement>("Target width").disabled
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Import and edit" }));
    await screen.findByRole("region", { name: "Editor" }, { timeout: 2500 });
    expect(tools.mock.lastCall?.slice(0, 2)).toStrictEqual([
      examples.candidate,
      { artType: "hd", targetSize: { width: 2, height: 2 } },
    ]);
    expect(importPng.mock.lastCall?.[0]).toMatchObject({ artType: "hd" });
  });

  it("keeps the inspected Candidate mounted when keyboard approval moves it off its shelf", async () => {
    const user = userEvent.setup();
    setup([savedImport(examples.candidate)]);
    const review = await screen.findByRole("button", {
      name: "Review original",
    });
    review.focus();
    await user.keyboard("{Enter}");
    await screen.findByText("Approved as a new Revision");
    expect(
      screen.getByRole("complementary", { name: "Selected result" })
    ).toBeTruthy();
  });

  it("finds an import by its file name", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(await importButton());
    await user.click(
      await screen.findByRole("button", { name: "Import and edit" })
    );
    await screen.findByRole("region", { name: "Editor" }, { timeout: 2500 });
    await user.click(screen.getByRole("button", { name: "Library" }));
    await user.type(
      screen.getByRole("textbox", { name: "Search assets" }),
      "fern"
    );
    await expect(
      screen.findByRole("button", { name: /^fern/u })
    ).resolves.toBeTruthy();
  });

  it("zooms a sprite tile by an exact multiple of its pixels", async () => {
    setup([savedImport({ ...examples.candidate, width: 64, height: 48 })]);
    const tile = await screen.findByRole("button", { name: /^Imported PNG /u });
    await waitFor(() => {
      expect(tile.querySelector("img")?.style.width).toBe("");
    });
    const zoom = screen.getByRole("group", { name: "Library zoom" });
    fireEvent.click(within(zoom).getByRole("button", { name: "3×" }));
    expect(tile.querySelector("img")?.style.width).toBe("192px");
    fireEvent.click(within(zoom).getByRole("button", { name: "2×" }));
    expect(tile.querySelector("img")?.style.width).toBe("128px");
    expect(tile.querySelector("img")?.style.height).toBe("96px");
  });

  it("asks for the chosen sprite size instead of approval in Library", async () => {
    const { tools } = setup([], { width: 1254, height: 1254 });
    fireEvent.click(await importButton());
    fireEvent.click(
      await screen.findByRole("button", { name: "Import and edit" })
    );
    await screen.findByRole("region", { name: "Editor" }, { timeout: 2500 });
    fireEvent.click(screen.getByRole("button", { name: "Library" }));
    const prepare = await screen.findByRole("button", {
      name: "Prepare at 64×64",
    });
    expect(
      screen.getByText("This Candidate is 2×2. Its sprite size is 64×64.")
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Review original" })
    ).toBeNull();
    fireEvent.click(prepare);
    await screen.findByRole("region", { name: "Editor" });
    expect(tools.mock.lastCall?.[1]).toStrictEqual({
      artType: "pixelArt",
      targetSize: { width: 64, height: 64 },
    });
  });

  it("offers sprite sizes below a large source and keeps its proportions", async () => {
    const user = userEvent.setup();
    const { importPng } = setup([], { width: 1200, height: 600 });
    await user.click(await importButton());
    const sizes = within(
      await screen.findByRole("group", { name: "Sprite size" })
    );
    expect(
      sizes.getAllByRole("button").map((button) => button.textContent)
    ).toStrictEqual(["16", "32", "64", "128", "Custom", "Source size"]);
    expect(
      sizes.getByRole("button", { name: "64" }).getAttribute("aria-pressed")
    ).toBe("true");
    expect(screen.getByText("64 × 32 px")).toBeTruthy();
    await user.click(sizes.getByRole("button", { name: "128" }));
    expect(screen.getByText(/You prepare it at 128×64 next/u)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Import and edit" }));
    await screen.findByRole("heading", { name: "fern.png imported" });
    expect(importPng.mock.lastCall?.[0]).toMatchObject({
      targetSize: { width: 128, height: 64 },
    });
  });

  it("keeps a PNG Grid cannot read as HD and says why", async () => {
    const user = userEvent.setup();
    setup([], { width: 4097, height: 4096, pixelArtEligible: false });
    await user.click(await importButton());
    const mode = within(
      await screen.findByRole("group", { name: "Import mode" })
    );
    expect(mode.getByRole("button", { name: "Pixel art" })).toHaveProperty(
      "disabled",
      true
    );
    expect(
      screen.getByText(/up to 4096×4096 px, and this PNG is 4097×4096/u)
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Import and edit" })
    ).toHaveProperty("disabled", false);
  });

  it("sends no target for the source size", async () => {
    const user = userEvent.setup();
    const { importPng } = setup([], { width: 1254, height: 1254 });
    await user.click(await importButton());
    await user.click(
      await screen.findByRole("button", { name: "Source size" })
    );
    await user.click(screen.getByRole("button", { name: "Import and edit" }));
    await screen.findByRole("heading", { name: "fern.png imported" });
    expect(importPng.mock.lastCall?.[0]).not.toHaveProperty("targetSize");
  });

  it("explains a custom size it cannot use", async () => {
    const user = userEvent.setup();
    setup([], { width: 1254, height: 1254 });
    await user.click(await importButton());
    await user.click(await screen.findByRole("button", { name: "Custom" }));
    fireEvent.change(screen.getByLabelText("Sprite width"), {
      target: { value: "400" },
    });
    expect(screen.getByRole("alert").textContent).toBe(
      "Enter a sprite size from 1 to 128 px on each side."
    );
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Import and edit" })
        .disabled
    ).toBeTruthy();
  });

  it("offers the import a Project already has before making a copy", async () => {
    const user = userEvent.setup();
    const existing = { result: examples.candidate, fileName: "old-fern.png" };
    const { importPng, discardImport, tools } = setup(
      [savedImport(examples.candidate, "old-fern.png")],
      { existing }
    );
    await user.click(await importButton());
    const notice = within(
      await screen.findByRole("region", { name: "Already in this project" })
    );
    notice.getByText(/^The same image was imported as old-fern\.png\./u);
    notice.getByText(/Nothing was made from it yet\./u);
    const open = notice.getByRole("button", { name: /^Open C-\w{4} · 2×2$/u });
    expect(document.activeElement).toBe(open);
    await user.click(open);
    // Without results the import itself opens in the editor.
    await screen.findByRole("region", { name: "Editor" });
    expect(tools.mock.lastCall?.[0]).toStrictEqual(examples.candidate);
    expect(discardImport).toHaveBeenCalledOnce();
    expect(importPng).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Library" }));

    await user.click(await importButton());
    await user.click(
      await screen.findByRole("button", { name: "Import again" })
    );
    await user.click(screen.getByRole("button", { name: "Import and edit" }));
    await screen.findByRole("heading", { name: "fern.png imported" });
    expect(importPng).toHaveBeenCalledOnce();
  });

  it("opens the newest result made from an import it already has", async () => {
    const user = userEvent.setup();
    const target = { width: 64, height: 64 };
    const sprite: SavedImport = {
      result: {
        ...examples.candidate,
        ...target,
        resultId: "abcdefab-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      },
      targetSize: target,
      artType: "pixelArt",
      origin: "local",
      operation: "pixelGrid",
      parentResultId: examples.candidate.resultId,
    };
    const older: SavedImport = {
      ...sprite,
      result: {
        ...sprite.result,
        width: 32,
        height: 32,
        resultId: "bbbbbbbb-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      },
    };
    const { tools } = setup(
      [
        sprite,
        older,
        {
          ...savedImport(examples.candidate, "old-fern.png"),
          targetSize: target,
          artType: "pixelArt",
        },
      ],
      { existing: { result: examples.candidate, fileName: "old-fern.png" } }
    );
    await user.click(await importButton());
    await screen.findByText(/Its newest result is 64×64 grid\./u);
    await user.click(
      screen.getByRole("button", { name: "Open C-ABCD · 64×64" })
    );
    await screen.findByRole("region", { name: "Editor" });
    expect(tools.mock.lastCall?.slice(0, 2)).toStrictEqual([
      sprite.result,
      { artType: "pixelArt", targetSize: target },
    ]);
  });

  it("starts from the art's own size and lets the user change it", async () => {
    const user = userEvent.setup();
    const { importPng } = setup([], {
      width: 512,
      height: 512,
      spriteSize: { width: 32, height: 32 },
    });
    await user.click(await importButton());
    await screen.findByText("This art is 32×32, enlarged 16×.");
    const sizes = within(screen.getByRole("group", { name: "Sprite size" }));
    expect(
      sizes.getByRole("button", { name: "32" }).getAttribute("aria-pressed")
    ).toBe("true");
    await user.click(sizes.getByRole("button", { name: "64" }));
    await user.click(screen.getByRole("button", { name: "Import and edit" }));
    await screen.findByRole("heading", { name: "fern.png imported" });
    expect(importPng.mock.lastCall?.[0]).toMatchObject({
      targetSize: { width: 64, height: 64 },
    });
  });

  it("offers an own size outside the presets as Custom", async () => {
    const user = userEvent.setup();
    const { importPng } = setup([], {
      width: 480,
      height: 240,
      spriteSize: { width: 48, height: 24 },
    });
    await user.click(await importButton());
    await screen.findByText("This art is 48×24, enlarged 10×.");
    expect(screen.getByLabelText<HTMLInputElement>("Sprite width").value).toBe(
      "48"
    );
    await user.click(screen.getByRole("button", { name: "Import and edit" }));
    await screen.findByRole("heading", { name: "fern.png imported" });
    expect(importPng.mock.lastCall?.[0]).toMatchObject({
      targetSize: { width: 48, height: 24 },
    });
  });

  it.each(Object.entries(importErrors))(
    "explains %s in its own words",
    async (code, { message }) => {
      const { inspectImport } = setup();
      inspectImport.mockRejectedValueOnce(new ORPCError(code));
      fireEvent.click(await importButton());
      await expect(
        screen.findByRole("heading", { name: message })
      ).resolves.toBeTruthy();
    }
  );

  it("starts on its main control and gives focus back on Cancel", async () => {
    const user = userEvent.setup();
    const { choose } = setup();
    await user.click(await importButton());
    const submit = await screen.findByRole("button", {
      name: "Import and edit",
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(submit);
    });
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    const [toolbar] = await screen.findAllByRole("button", {
      name: "Import PNG",
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(toolbar);
    });

    // A closed file dialog returns to the button that opened it.
    choose.mockResolvedValueOnce(null);
    const [, empty] = screen.getAllByRole("button", { name: "Import PNG" });
    if (empty === undefined) {
      throw new Error("The empty Library offers Import PNG");
    }
    await user.click(empty);
    await waitFor(() => {
      expect(document.activeElement).toBe(empty);
    });
    await user.click(empty);
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getAllByRole("button", { name: "Import PNG" })[1]
      );
    });
  });
});
