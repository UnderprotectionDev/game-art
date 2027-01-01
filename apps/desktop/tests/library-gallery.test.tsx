// @vitest-environment jsdom
import { projectSchema } from "@gameartcraft/contracts";
import type { Gallery, contract } from "@gameartcraft/contracts";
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
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import approval from "../../../packages/contracts/tests/fixtures/candidate-approval.json";
import examples from "../../../packages/contracts/tests/fixtures/library.json";
import projects from "../../../packages/contracts/tests/fixtures/projects.json";
import { PngImport } from "../src/renderer/features/candidates/ui/png-import";
import {
  labelBudget,
  middleEllipsis,
  suggestedName,
} from "../src/renderer/features/library/ui/asset-name";
import type { LibraryDetailActions } from "../src/renderer/features/library/ui/library-detail";
import { createLibraryStore } from "../src/renderer/features/library/ui/library-state";

const png = "data:image/png;base64,aW1hZ2U=";
type Client = ContractRouterClient<typeof contract>;
const [example] = examples.gallery.candidates;
if (example === undefined) {
  throw new Error("Missing Candidate fixture");
}
const { result: candidate } = example;
const {
  approval: { revision },
} = approval;
const gallery: Gallery = {
  previous: [],
  imports: [],
  candidates: [
    {
      result: candidate,
      origin: "ai",
      targetSize: { width: 32, height: 32 },
      artType: "pixelArt",
    },
  ],
  approved: [
    {
      resultId: revision.resultId,
      sourceId: revision.sourceId,
      imagePath: revision.imagePath,
      recordPath: revision.recordPath,
      approvedRevision: {
        assetId: approval.approval.assetId,
        revisionId: approval.approval.revisionId,
        sourceId: revision.sourceId,
        sha256: revision.sha256,
      },
      activeRevision: true,
      revisionResult: revision,
    },
  ],
};

function libraryClient(
  list: Client["library"]["list"],
  catalogNeedsRebuild = vi
    .fn<Client["library"]["catalogNeedsRebuild"]>()
    .mockResolvedValue(false)
) {
  return createTanstackQueryUtils({
    assets: {
      importPng: vi.fn<Client["assets"]["importPng"]>(),
      inspectImport: vi.fn<Client["assets"]["inspectImport"]>(),
      discardImport: vi.fn<Client["assets"]["discardImport"]>(),
      discardCandidates: vi.fn<Client["assets"]["discardCandidates"]>(),
      restoreDiscarded: vi.fn<Client["assets"]["restoreDiscarded"]>(),
      importedSourcePreview: vi.fn<Client["assets"]["importedSourcePreview"]>(),
    },
    library: {
      catalogNeedsRebuild,
      saveAssetTags: vi.fn<Client["library"]["saveAssetTags"]>(),
      record: vi.fn<Client["library"]["record"]>(),
      list,
      preview: vi.fn<Client["library"]["preview"]>().mockResolvedValue(png),
    },
  });
}

function renderLibrary(
  list = vi.fn<Client["library"]["list"]>().mockResolvedValue(gallery),
  detailActions?: LibraryDetailActions,
  queries = new QueryClient(),
  probe?: ReturnType<typeof vi.fn<Client["library"]["catalogNeedsRebuild"]>>
) {
  // jsdom does not lay out, so it can't scroll to a card or back to the top.
  // The gallery can be a new element by the time it scrolls.
  Object.defineProperties(Element.prototype, {
    scrollIntoView: {
      configurable: true,
      value: vi.fn<Element["scrollIntoView"]>(),
    },
    scrollTo: { configurable: true, value: vi.fn<Element["scrollTo"]>() },
  });
  const client = libraryClient(list, probe);
  const library = createLibraryStore();
  render(
    <QueryClientProvider client={queries}>
      <PngImport
        library={library}
        assets={client.assets}
        catalog={client.library}
        projectId={examples.input.projectId}
        choosePng={async () => await Promise.resolve(null)}
        detailActions={detailActions}
      />
    </QueryClientProvider>
  );
  return library;
}

function renderRecovery(
  list = vi.fn<Client["jobs"]["list"]>().mockResolvedValue([])
) {
  const probe = Promise.withResolvers<boolean>();
  const client = libraryClient(
    vi
      .fn<Client["library"]["list"]>()
      .mockReturnValue(Promise.withResolvers<Gallery>().promise),
    vi
      .fn<Client["library"]["catalogNeedsRebuild"]>()
      .mockReturnValue(probe.promise)
  );
  const { jobs } = createTanstackQueryUtils({ jobs: { list } });
  const queries = new QueryClient();
  const queryKey = jobs.list.queryKey({ input: examples.input });
  const view = (projectId: string) => (
    <QueryClientProvider client={queries}>
      <PngImport
        key={projectId}
        library={createLibraryStore()}
        assets={client.assets}
        catalog={client.library}
        jobs={jobs}
        projectId={projectId}
        choosePng={async () => await Promise.resolve(null)}
      />
    </QueryClientProvider>
  );
  const { rerender } = render(view(examples.input.projectId));
  return {
    list,
    probe,
    waitForJournal: async (status: "success" | "error") => {
      await waitFor(() => {
        expect(queries.getQueryState(queryKey)?.status).toBe(status);
      });
    },
    refresh: async () => {
      await queries.refetchQueries({ queryKey });
    },
    switchProject: (id: string) => {
      rerender(view(id));
    },
  };
}

function sizedAssetTile() {
  return screen.getByRole("button", {
    name: /^Asset baaaaaaa/u,
    description: `${revision.width} × ${revision.height} px`,
  });
}

function detailHeading(prefix: "A" | "C") {
  return screen.queryByRole("heading", {
    level: 1,
    name: new RegExp(`· ${prefix}-`, "u"),
  });
}

describe("Library gallery", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    onlineManager.setOnline(true);
  });

  it("reuses a healthy catalog probe but reads the gallery again on return", async () => {
    const queries = new QueryClient();
    const probe = vi
      .fn<Client["library"]["catalogNeedsRebuild"]>()
      .mockResolvedValue(false);
    const list = vi.fn<Client["library"]["list"]>().mockResolvedValue(gallery);
    renderLibrary(list, undefined, queries, probe);
    await waitFor(() => {
      expect(list).toHaveBeenCalledOnce();
    });
    cleanup();
    renderLibrary(list, undefined, queries, probe);
    await waitFor(() => {
      expect(list).toHaveBeenCalledTimes(2);
    });
    expect(probe).toHaveBeenCalledOnce();
  });

  it("keeps the direction views of a character on a shelf of their own", async () => {
    const view = {
      characterAssetId: approval.approval.assetId,
      characterName: "Knight",
      facing: "n",
    } as const;
    const [knight] = gallery.approved;
    const entry = (index: number, extra: object) => ({
      ...knight,
      resultId: `view-${index}`,
      approvedRevision: {
        ...knight.approvedRevision,
        assetId: `view-asset-${index}`,
        revisionId: `view-revision-${index}`,
      },
      revisionResult: { ...revision, resultId: `view-${index}` },
      ...extra,
    });
    renderLibrary(
      vi.fn<Client["library"]["list"]>().mockResolvedValue({
        ...gallery,
        approved: [
          knight,
          entry(0, { assetName: "Knight, north view", view }),
          entry(1, {
            assetName: "Knight, east view",
            view: { ...view, facing: "e" },
          }),
        ],
      })
    );
    const shelf = await screen.findByRole("heading", {
      name: "Knight · Views 2",
    });
    expect(shelf).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Images 1" })).toBeTruthy();
    // The shelf says whose views they are, so the labels say only which.
    const east = screen.getByRole("button", { name: /^Knight, east view/u });
    expect(within(east).getByText("East view")).toBeTruthy();
  });

  it("measures only visible shelf labels until All opens the remaining Assets", async () => {
    const user = userEvent.setup();
    const segment = vi.spyOn(Intl.Segmenter.prototype, "segment");
    // Two rows of six 106px tiles fit the 768px fallback viewport, including
    // gaps and insets. The tagged Asset makes a second shelf.
    const approved = Array.from({ length: 14 }, (_, index) => {
      const resultId = `result-${index}`;
      return {
        ...gallery.approved[0],
        resultId,
        assetName: `Knight ${index}`,
        approvedRevision: {
          ...gallery.approved[0].approvedRevision,
          assetId: `asset-${index}`,
          revisionId: `revision-${index}`,
        },
        revisionResult: {
          ...revision,
          resultId,
          width: index === 12 ? 128 : 32,
        },
      };
    });
    try {
      renderLibrary(
        vi.fn<Client["library"]["list"]>().mockResolvedValue({
          ...gallery,
          approved,
          assetTags: { "asset-13": ["Hero"] },
        })
      );
      const all = await screen.findByRole("button", { name: "All 13 ›" });
      expect(segment).not.toHaveBeenCalledWith("Knight 12");
      await user.click(all);
      expect(
        screen.getByRole("button", {
          name: "Knight 12",
          description: `128 × ${revision.height} px`,
        })
      ).toBeTruthy();
    } finally {
      segment.mockRestore();
    }
  });

  it("reuses a fresh journal after a delayed rebuild probe and reads the next Project separately", async () => {
    const { list, probe, waitForJournal, switchProject } = renderRecovery();
    await waitForJournal("success");
    probe.resolve(true);
    await screen.findByText("Checked 0 jobs against the journal");
    expect(list).toHaveBeenCalledOnce();

    const next = "22222222-2222-4222-8222-222222222222";
    const pending = Promise.withResolvers<[]>();
    list.mockReturnValueOnce(pending.promise);
    switchProject(next);
    await screen.findByText("Reading the reconciled job journal");
    pending.resolve([]);
    await screen.findByText("Checked 0 jobs against the journal");
    expect(list.mock.calls.map(([input]) => input.projectId)).toStrictEqual([
      examples.input.projectId,
      next,
    ]);
  });

  it("shares an in-flight journal read when recovery mounts", async () => {
    const pending = Promise.withResolvers<[]>();
    const { list, probe } = renderRecovery(
      vi.fn<Client["jobs"]["list"]>().mockReturnValue(pending.promise)
    );
    probe.resolve(true);
    await screen.findByText("Reading the reconciled job journal");
    pending.resolve([]);
    await screen.findByText("Checked 0 jobs against the journal");
    expect(list).toHaveBeenCalledOnce();
  });

  it.each(["initial", "background"])(
    "retries a failed %s journal read when recovery mounts",
    async (phase) => {
      const list = vi.fn<Client["jobs"]["list"]>().mockResolvedValue([]);
      if (phase === "initial") {
        list.mockRejectedValueOnce(new Error("unavailable"));
      }
      const { probe, waitForJournal, refresh } = renderRecovery(list);
      if (phase === "background") {
        await waitForJournal("success");
        list.mockRejectedValueOnce(new Error("unavailable"));
        await refresh();
      }
      await waitForJournal("error");
      probe.resolve(true);
      await screen.findByText("Checked 0 jobs against the journal");
      expect(list).toHaveBeenCalledTimes(phase === "initial" ? 2 : 3);
    }
  );

  it("queries Library once after a burst of search input", async () => {
    const list = vi.fn<Client["library"]["list"]>().mockResolvedValue(gallery);
    const client = libraryClient(list);
    const { projectId } = examples.input;
    const library = createLibraryStore();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PngImport
          library={library}
          assets={client.assets}
          catalog={client.library}
          projectId={projectId}
          choosePng={async () => await Promise.resolve(null)}
        />
      </QueryClientProvider>
    );
    await screen.findByRole("button", { name: /^Asset baaaaaaa/u });
    list.mockClear();
    vi.useFakeTimers();

    for (const value of ["k", "kn", "knight"]) {
      act(() => {
        library.actions.search(value);
      });
      act(() => {
        vi.advanceTimersByTime(100);
      });
    }
    expect(list).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(list).toHaveBeenCalledOnce();
    expect(list.mock.calls[0]?.[0]).toMatchObject({
      projectId,
      filter: { text: "knight" },
    });
  });

  it("hands the keyboard to the found Asset when a search is sent", async () => {
    const library = renderLibrary();
    await screen.findByRole("button", { name: /^Asset baaaaaaa/u });
    act(() => {
      library.actions.search("a-baaa");
      library.actions.submitSearch(true);
    });
    await screen.findByRole("heading", { name: "Search results" });
    await waitFor(() => {
      expect(document.activeElement?.textContent).toContain("Asset baaaaaaa");
    });
    expect(library.state.focusResults).toBeFalsy();
  });

  it("numbers interleaved revisions per Asset before filtering the gallery", async () => {
    const user = userEvent.setup();
    const [active] = gallery.approved;
    if (active === undefined) {
      throw new Error("Missing approved Revision fixture");
    }
    const other = {
      ...active,
      resultId: "other",
      revisionResult: { ...revision, resultId: "other" },
      approvedRevision: {
        ...active.approvedRevision,
        assetId: "other-asset",
        revisionId: "other",
      },
    };
    const previous = (entry: typeof active, resultId: string) => ({
      ...entry,
      resultId,
      activeRevision: false as const,
      revisionResult: { ...revision, resultId },
      approvedRevision: { ...entry.approvedRevision, revisionId: resultId },
    });
    renderLibrary(
      vi.fn<Client["library"]["list"]>().mockResolvedValue({
        ...gallery,
        approved: [active, other],
        previous: [
          previous(active, "middle"),
          previous(other, "unrelated"),
          previous(active, "oldest"),
        ],
        matchedResults: [active.resultId, "middle"],
      })
    );

    const activeTile = await screen.findByTitle(active.resultId);
    expect(activeTile.textContent).toContain("R3");
    const inspector = screen.getByRole("complementary", {
      name: "Selected result",
    });
    expect(
      within(inspector)
        .getAllByRole("button", { name: /^R\d/u })
        .map((button) => button.querySelector("strong")?.textContent)
    ).toStrictEqual(["R3 · active", "R2", "R1"]);
    await user.click(
      screen.getByRole("button", { name: /^Previous revisions/u })
    );
    const previousTile = await screen.findByTitle("middle");
    expect(previousTile.textContent).toContain("R2");
    expect(screen.queryByTitle("oldest")).toBeNull();
  });

  it("reports records left out at open and keeps showing healthy Assets", async () => {
    const user = userEvent.setup();
    const client = createTanstackQueryUtils({
      assets: {
        importPng: vi.fn<Client["assets"]["importPng"]>(),
        inspectImport: vi.fn<Client["assets"]["inspectImport"]>(),
        discardImport: vi.fn<Client["assets"]["discardImport"]>(),
        discardCandidates: vi.fn<Client["assets"]["discardCandidates"]>(),
        restoreDiscarded: vi.fn<Client["assets"]["restoreDiscarded"]>(),
        importedSourcePreview:
          vi.fn<Client["assets"]["importedSourcePreview"]>(),
      },
      library: {
        catalogNeedsRebuild: vi
          .fn<Client["library"]["catalogNeedsRebuild"]>()
          .mockResolvedValue(false),
        saveAssetTags: vi.fn<Client["library"]["saveAssetTags"]>(),
        record: vi.fn<Client["library"]["record"]>(),
        list: vi.fn<Client["library"]["list"]>().mockResolvedValue(gallery),
        preview: vi.fn<Client["library"]["preview"]>().mockResolvedValue(png),
      },
    });
    const project = projectSchema.parse(projects.damagedProject);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PngImport
          library={createLibraryStore()}
          assets={client.assets}
          catalog={client.library}
          project={project}
          projectId={examples.input.projectId}
          choosePng={async () => await Promise.resolve(null)}
        />
      </QueryClientProvider>
    );

    await screen.findByRole("button", { name: /^Asset baaaaaaa/u });
    const notice = screen
      .getByText("3 records couldn't be read")
      .closest("output");
    if (notice === null) {
      throw new Error("Missing damaged records notice");
    }
    expect(screen.queryByRole("list", { name: "Damaged records" })).toBeNull();
    await user.click(
      within(notice).getByRole("button", { name: "Show files" })
    );
    const list = screen.getByRole("list", { name: "Damaged records" });
    const files = (reason: string) =>
      within(within(list).getByRole("list", { name: reason }))
        .getAllByRole("listitem")
        .map((row) => row.textContent);
    expect(
      within(list)
        .getAllByText(/^\d+ · /u)
        .map((group) => group.textContent)
    ).toStrictEqual([
      "1 · Built from a damaged record",
      "1 · Image file is missing",
      "1 · Record file can't be read",
    ]);
    expect(files("Built from a damaged record")).toStrictEqual([
      "Candidate · assets/knight/candidate.generation.json",
    ]);
    expect(files("Image file is missing")).toStrictEqual([
      "Source · assets/knight/source.png · Record assets/knight/source.generation.json",
    ]);
    expect(files("Record file can't be read")).toStrictEqual([
      "Revision · assets/revision-44444444-4444-4444-8444-444444444444/result.generation.json",
    ]);
    within(notice).getByRole("button", { name: "Hide files" });
  });

  it("opens the approved and pending shelves offline and isolates a missing Candidate preview", async () => {
    onlineManager.setOnline(false);
    const user = userEvent.setup();
    const client = createTanstackQueryUtils({
      assets: {
        importPng: vi.fn<Client["assets"]["importPng"]>(),
        inspectImport: vi.fn<Client["assets"]["inspectImport"]>(),
        discardImport: vi.fn<Client["assets"]["discardImport"]>(),
        discardCandidates: vi.fn<Client["assets"]["discardCandidates"]>(),
        restoreDiscarded: vi.fn<Client["assets"]["restoreDiscarded"]>(),
        importedSourcePreview:
          vi.fn<Client["assets"]["importedSourcePreview"]>(),
      },
      library: {
        catalogNeedsRebuild: vi
          .fn<Client["library"]["catalogNeedsRebuild"]>()
          .mockResolvedValue(false),
        saveAssetTags: vi.fn<Client["library"]["saveAssetTags"]>(),
        record: vi.fn<Client["library"]["record"]>(),
        list: vi.fn<Client["library"]["list"]>().mockResolvedValue(gallery),
        preview: vi
          .fn<Client["library"]["preview"]>()
          .mockImplementation(async ({ resultId }) => {
            if (resultId === candidate.resultId) {
              throw new ORPCError("ARTIFACT_UNAVAILABLE");
            }
            return await Promise.resolve(png);
          }),
      },
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PngImport
          library={createLibraryStore()}
          assets={client.assets}
          catalog={client.library}
          projectId={examples.input.projectId}
          choosePng={async () => await Promise.resolve(null)}
        />
      </QueryClientProvider>
    );

    const assetTile = await screen.findByRole("button", {
      name: /^Asset baaaaaaa/u,
      description: `${revision.width} × ${revision.height} px`,
    });
    await waitFor(() => {
      expect(assetTile.querySelector("img")?.getAttribute("src")).toBe(png);
    });
    expect(screen.queryByRole("button", { name: /AI Candidate/u })).toBeNull();
    const pendingNav = screen.getByRole("button", { name: /^Candidates 1/u });
    pendingNav.focus();
    await user.keyboard("{Enter}");
    const shelf = screen.getByRole("region", { name: /^Awaiting approval/u });
    const candidateTile = await within(shelf).findByRole("button", {
      name: /AI Candidate 33333333.*Preview unavailable/u,
    });
    expect(candidateTile.getAttribute("aria-pressed")).toBe("true");
    expect(
      screen.queryByRole("button", {
        name: /^Asset baaaaaaa/u,
        description: `${revision.width} × ${revision.height} px`,
      })
    ).toBeNull();
    const inspector = screen.getByRole("complementary", {
      name: "Selected result",
    });
    expect(within(inspector).getByText("Image unavailable")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: /^All assets 1/u }));
    await expect(
      screen.findByRole("button", { name: /^Asset baaaaaaa/u })
    ).resolves.toBeTruthy();
  });

  it("opens the selected Asset by Enter and inspector and returns to its card", async () => {
    const user = userEvent.setup();
    renderLibrary();

    await screen.findByRole("button", { name: /^Asset baaaaaaa/u });
    sizedAssetTile().focus();
    await user.keyboard("{Enter}");
    expect(detailHeading("A")).toBeTruthy();
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(document.activeElement).toBe(sizedAssetTile());
    });
    expect(sizedAssetTile().getAttribute("aria-pressed")).toBe("true");

    await user.click(
      within(
        screen.getByRole("complementary", { name: "Selected result" })
      ).getByRole("button", {
        name: "Open Asset",
      })
    );
    expect(detailHeading("A")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Library" }));
    await waitFor(() => {
      expect(document.activeElement).toBe(sizedAssetTile());
    });
  });

  it("keeps AI edit off for a tileset and says where to change it", async () => {
    const user = userEvent.setup();
    const reason =
      "AI edit can't change a tileset. Change it in the Tilesets tab.";
    const tilesets = {
      ...gallery,
      approved: gallery.approved.map((entry) => ({
        ...entry,
        tileset: true as const,
      })),
    };
    const onReference = vi.fn<LibraryDetailActions["onReference"]>();
    renderLibrary(
      vi.fn<Client["library"]["list"]>().mockResolvedValue(tilesets),
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only the actions these buttons read are needed.
      {
        exports: createTanstackQueryUtils({
          list: vi
            .fn<Client["exports"]["list"]>()
            .mockResolvedValue({ entries: [], issues: [] }),
        }),
        renderExport: () => null,
        renderExportAgain: () => null,
        onReference,
      } as unknown as LibraryDetailActions
    );
    await screen.findByRole("button", { name: /^Asset baaaaaaa/u });
    sizedAssetTile().focus();
    const inspector = within(
      await screen.findByRole("complementary", { name: "Selected result" })
    );
    const edit = await inspector.findByRole("button", { name: "AI edit…" });
    expect(edit).toHaveProperty("disabled", true);
    expect(edit.getAttribute("title")).toBe(reason);
    await user.pointer({ keys: "[MouseRight]", target: sizedAssetTile() });
    const item = await screen.findByRole("menuitem", { name: "AI edit…" });
    expect(item.getAttribute("aria-disabled")).toBe("true");
    expect(item.getAttribute("title")).toBe(reason);
    await user.click(
      screen.getByRole("menuitem", { name: "Use as reference…" })
    );
    expect(onReference).toHaveBeenCalledOnce();
  });

  it("opens a Candidate from its card and keeps the Candidates view", async () => {
    const user = userEvent.setup();
    const library = renderLibrary();

    await screen.findByRole("button", { name: /^Asset baaaaaaa/u });
    await user.click(screen.getByRole("button", { name: /^Candidates 1/u }));
    await user.dblClick(
      await screen.findByRole("button", { name: /AI Candidate 33333333/u })
    );
    expect(detailHeading("C")).toBeTruthy();
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: /AI Candidate 33333333/u })
      );
    });
    expect(library.state.filter).toBe("candidates");
  });

  it("finds a result by the short code its tile shows", async () => {
    const library = renderLibrary(
      vi.fn<Client["library"]["list"]>().mockImplementation(
        async (input) =>
          await Promise.resolve({
            ...gallery,
            // The catalog has no text that contains the short code.
            ...(input.filter?.text === undefined ? {} : { matchedResults: [] }),
          })
      )
    );
    await screen.findByRole("button", { name: /^Asset baaaaaaa/u });
    act(() => {
      library.actions.search("a-baaa");
    });
    await expect(
      screen.findByRole("heading", { name: "Search results" })
    ).resolves.toBeTruthy();
    expect(
      screen.getByRole("button", { name: /^Asset baaaaaaa/u })
    ).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: /^Candidates/u }));
    act(() => {
      library.actions.search("C-9999");
    });
    await expect(
      screen.findByText("No matching Candidates")
    ).resolves.toBeTruthy();
    act(() => {
      library.actions.search("C-3333");
    });
    await expect(
      screen.findByRole("button", { name: /AI Candidate 33333333/u })
    ).resolves.toBeTruthy();
  });

  it("approves a saved Candidate from Library and keeps it mounted after it leaves its shelf", async () => {
    const user = userEvent.setup();
    const list = vi.fn<Client["library"]["list"]>().mockResolvedValue({
      ...gallery,
      approved: [],
      imports: [],
      candidates: gallery.candidates.map((item) => ({
        ...item,
        targetSize: null,
      })),
    });
    const client = createTanstackQueryUtils({
      assets: {
        importPng: vi.fn<Client["assets"]["importPng"]>(),
        inspectImport: vi.fn<Client["assets"]["inspectImport"]>(),
        discardImport: vi.fn<Client["assets"]["discardImport"]>(),
        discardCandidates: vi.fn<Client["assets"]["discardCandidates"]>(),
        restoreDiscarded: vi.fn<Client["assets"]["restoreDiscarded"]>(),
        importedSourcePreview: vi
          .fn<Client["assets"]["importedSourcePreview"]>()
          .mockResolvedValue(png),
      },
      library: {
        catalogNeedsRebuild: vi
          .fn<Client["library"]["catalogNeedsRebuild"]>()
          .mockResolvedValue(false),
        saveAssetTags: vi.fn<Client["library"]["saveAssetTags"]>(),
        record: vi.fn<Client["library"]["record"]>(),
        list,
        preview: vi.fn<Client["library"]["preview"]>().mockResolvedValue(png),
      },
    });
    const queries = new QueryClient();
    const library = createLibraryStore();
    const view = (approved: ReadonlySet<string>) => (
      <QueryClientProvider client={queries}>
        <PngImport
          library={library}
          assets={client.assets}
          catalog={client.library}
          projectId={examples.input.projectId}
          choosePng={async () => await Promise.resolve(null)}
          approvedCandidateIds={approved}
          renderCandidateApproval={(saved) => <p>Approve {saved.resultId}</p>}
        />
      </QueryClientProvider>
    );
    const { rerender } = render(view(new Set()));

    await user.click(
      await screen.findByRole("button", { name: /AI Candidate 33333333/u })
    );
    const inspector = screen.getByRole("complementary", {
      name: "Selected result",
    });
    await user.click(
      await within(inspector).findByText(`Approve ${candidate.resultId}`)
    );
    // The Library list can refresh before the Project records name the approval.
    const review = within(inspector).getByText(`Approve ${candidate.resultId}`);
    list.mockResolvedValue({
      ...gallery,
      approved: gallery.approved.map((entry) => ({
        ...entry,
        approvedCandidateResultId: candidate.resultId,
      })),
      candidates: [],
    });
    await queries.invalidateQueries();
    await waitFor(() => {
      expect(
        screen.queryByRole("region", { name: /^Awaiting approval/u })
      ).toBeNull();
    });
    expect(review.isConnected).toBeTruthy();
    list.mockResolvedValue({ ...gallery, approved: [], candidates: [] });
    rerender(view(new Set([candidate.resultId])));
    await queries.invalidateQueries();
    await waitFor(() => {
      expect(
        screen.queryByRole("region", { name: /^Awaiting approval/u })
      ).toBeNull();
    });
    expect(
      within(inspector).getByText("Approved as a new Revision")
    ).toBeTruthy();
  });
});

describe("PNG import requests", () => {
  afterEach(cleanup);

  it("imports a PNG dropped during another import after that one", async () => {
    const client = createTanstackQueryUtils({
      assets: {
        importPng: vi.fn<Client["assets"]["importPng"]>(),
        inspectImport: vi
          .fn<Client["assets"]["inspectImport"]>()
          .mockRejectedValue(new Error("Not inspected in this test")),
        discardImport: vi.fn<Client["assets"]["discardImport"]>(),
        discardCandidates: vi.fn<Client["assets"]["discardCandidates"]>(),
        restoreDiscarded: vi.fn<Client["assets"]["restoreDiscarded"]>(),
        importedSourcePreview:
          vi.fn<Client["assets"]["importedSourcePreview"]>(),
      },
      library: {
        catalogNeedsRebuild: vi
          .fn<Client["library"]["catalogNeedsRebuild"]>()
          .mockResolvedValue(false),
        saveAssetTags: vi.fn<Client["library"]["saveAssetTags"]>(),
        record: vi.fn<Client["library"]["record"]>(),
        list: vi.fn<Client["library"]["list"]>(
          async () =>
            await Promise.withResolvers<
              Awaited<ReturnType<Client["library"]["list"]>>
            >().promise
        ),
        preview: vi.fn<Client["library"]["preview"]>(),
      },
    });
    const library = createLibraryStore();
    const answer = Promise.withResolvers<string | null>();
    const choosePng = vi
      .fn<(file?: File) => Promise<string | null>>()
      .mockResolvedValue(null)
      .mockReturnValueOnce(answer.promise);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PngImport
          library={library}
          assets={client.assets}
          catalog={client.library}
          projectId={examples.input.projectId}
          choosePng={choosePng}
          approvedCandidateIds={new Set()}
          renderCandidateApproval={() => null}
        />
      </QueryClientProvider>
    );
    const [first, second] = ["first.png", "second.png"].map(
      (name) => new File([], name)
    );
    act(() => {
      library.actions.requestImport(first);
    });
    await waitFor(() => {
      expect(choosePng).toHaveBeenCalledExactlyOnceWith(first);
    });
    act(() => {
      library.actions.requestImport(second);
    });
    expect(choosePng).toHaveBeenCalledOnce();
    answer.resolve("/art/first.png");
    await waitFor(() => {
      expect(choosePng).toHaveBeenLastCalledWith(second);
    });
  });
});

describe("Library shelf labels", () => {
  it("keeps the distinguishing end of long names visible", () => {
    const budget = labelBudget();
    const names = [1, 2, 3].map((index) =>
      middleEllipsis(`Blue Shield Knight ${index}`, budget)
    );

    expect(names).toStrictEqual([
      "Blue Shi…Knight 1",
      "Blue Shi…Knight 2",
      "Blue Shi…Knight 3",
    ]);
    expect(middleEllipsis("Slime", budget)).toBe("Slime");
  });

  it("drops one or two letters left of a cut word", () => {
    expect(middleEllipsis("Necromancer Staff Weapon Icon", 28)).toBe(
      "Necromancer…Weapon Icon"
    );
    expect(middleEllipsis("Su Değirmeni Çarkı — Dönüş 2/8", 27)).toBe(
      "Su Değirmeni…— Dönüş 2/8"
    );
  });

  it("never splits a grapheme and shrinks with narrow tiles", () => {
    const name = "👩‍🚀👩‍🚀👩‍🚀 Uzay Şövalyesi 宇宙の騎士 👩‍🚀";
    const short = middleEllipsis(name, labelBudget(76));
    const graphemes = [
      ...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(
        short
      ),
    ];

    expect(graphemes.length).toBeLessThanOrEqual(labelBudget(76));
    expect(short.endsWith("👩‍🚀")).toBeTruthy();
    expect(short.startsWith("👩‍🚀")).toBeTruthy();
  });
});

describe("suggested names", () => {
  it.each([
    ["Warm ring of light, small sparks", "Warm ring of light"],
    [
      "Fenerden yayılan sıcak turuncu ışık halkası",
      "Fenerden yayılan sıcak turuncu",
    ],
    ["Walk", "Walk"],
  ])("starts %s from a few whole words", (text, name) => {
    expect(suggestedName(text)).toBe(name);
  });
});
