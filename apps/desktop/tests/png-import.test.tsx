// @vitest-environment jsdom
import type { Candidate, Gallery, contract } from "@gameartcraft/contracts";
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

function galleryFor(imports: Candidate[]): Gallery {
  return {
    approved: [],
    previous: [],
    imports,
    candidates: imports.map((result) => ({
      result,
      origin: "import",
      targetSize: null,
      artType: null,
    })),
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

function setup(initial: Candidate[] = []) {
  let candidates = [...initial];
  const choose = vi.fn<() => Promise<string | null>>().mockResolvedValue(file);
  const importPng = vi
    .fn<Assets["importPng"]>()
    .mockImplementation(async () => {
      candidates = [examples.candidate, ...candidates];
      return await Promise.resolve(examples.candidate);
    });
  const listGallery = vi.fn<Client["library"]["list"]>().mockImplementation(
    async ({ filter }) =>
      await Promise.resolve({
        ...galleryFor(candidates),
        // The catalog never knows a session import's file name.
        ...(filter ? { matchedResults: [] } : {}),
      })
  );
  const importedSourcePreview = vi
    .fn<Assets["importedSourcePreview"]>()
    .mockResolvedValue(preview);
  const inspectImport = vi.fn<Assets["inspectImport"]>().mockResolvedValue({
    file,
    preview,
    width: 2,
    height: 2,
    byteLength: 120,
    sha256: examples.candidate.sha256,
    selectionId: "b26c4617-d157-4654-9754-f74fbb82062c",
  });
  const discardImport = vi
    .fn<Assets["discardImport"]>()
    .mockResolvedValue(null);
  const tools = vi
    .fn<NonNullable<Parameters<typeof PngImport>[0]["renderCandidateTools"]>>()
    .mockImplementation((_candidate, _settings, { onBack }) => (
      <section aria-label="Editor">
        <button type="button" onClick={onBack}>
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
                record: vi.fn<Client["library"]["record"]>(),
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
    setup([examples.candidate]);
    await screen.findByRole("img", { name: "Saved Candidate preview" });
    expect(screen.getAllByText("Approval pending")).not.toHaveLength(0);
  });

  it("does not show cached Candidates while reopening a project with the same identity", async () => {
    const { listGallery, mounted, renderFeature } = setup([examples.candidate]);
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
    const { tools } = setup();
    fireEvent.click(await importButton());
    await screen.findByRole("img", { name: "Selected PNG preview" });
    fireEvent.change(screen.getByLabelText("Target width"), {
      target: { value: "64" },
    });
    fireEvent.change(screen.getByLabelText("Target height"), {
      target: { value: "32" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Import and edit" }));
    await screen.findByRole("region", { name: "Editor" }, { timeout: 2500 });
    expect(tools.mock.lastCall?.slice(0, 2)).toStrictEqual([
      examples.candidate,
      { artType: "pixelArt", targetSize: { width: 64, height: 32 } },
    ]);
  });

  it("opens only the newly confirmed Candidate and keeps older imports in the gallery", async () => {
    const older = {
      ...examples.candidate,
      resultId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    };
    const { tools } = setup([older]);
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
    const newest = await screen.findByRole("button", { name: /^fern\.png/u });
    const olderTile = screen.getByRole("button", {
      name: /Imported PNG aaaaaaaa/u,
    });
    const tiles = screen.getAllByRole("button", {
      name: /fern.png|Imported PNG aaaaaaaa/u,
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
    fireEvent.change(screen.getByLabelText("Target width"), {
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
    setup([examples.candidate]);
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

  it("finds a session import by its file name, which the catalog does not hold", async () => {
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
      screen.findByRole("button", { name: /^fern\.png/u })
    ).resolves.toBeTruthy();
  });

  it("zooms a sprite tile by an exact multiple of its pixels", async () => {
    setup([{ ...examples.candidate, width: 64, height: 48 }]);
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

  it("does not offer approval of the original from Library while a Target Size is pending", async () => {
    setup();
    fireEvent.click(await importButton());
    await screen.findByRole("img", { name: "Selected PNG preview" });
    fireEvent.change(screen.getByLabelText("Target width"), {
      target: { value: "64" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Import and edit" }));
    await screen.findByRole("region", { name: "Editor" }, { timeout: 2500 });
    fireEvent.click(screen.getByRole("button", { name: "Library" }));
    await screen.findByText(/Apply the selected Target Size/u);
    expect(
      screen.queryByRole("button", { name: "Review original" })
    ).toBeNull();
  });
});
