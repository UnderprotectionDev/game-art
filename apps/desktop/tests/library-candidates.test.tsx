// @vitest-environment jsdom
import { gallerySchema, jobSchema } from "@gameartcraft/contracts";
import type {
  Candidate,
  Gallery,
  LibraryRecord,
  Project,
  contract,
} from "@gameartcraft/contracts";
import { Toaster, toast } from "@gameartcraft/ui/components/sonner";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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
import { afterEach, describe, expect, it, vi } from "vitest";

import removal from "../../../packages/contracts/tests/fixtures/candidate-removal.json";
import jobExamples from "../../../packages/contracts/tests/fixtures/jobs.json";
import examples from "../../../packages/contracts/tests/fixtures/library.json";
import { PngImport } from "../src/renderer/features/candidates/ui/png-import";
import {
  createDraftBoundary,
  DraftBoundary,
} from "../src/renderer/features/editor/ui/workspace/draft-guard";
import {
  candidateItems,
  openWorkLabel,
  removableResults,
  resultsOf,
  savedSelection,
  usedInText,
} from "../src/renderer/features/library/ui/library-candidates";
import { createLibraryStore } from "../src/renderer/features/library/ui/library-state";

type Client = ContractRouterClient<typeof contract>;
type Saved = Gallery["candidates"][number];

const png = "data:image/png;base64,aW1hZ2U=";
const { projectId } = examples.input;
// The fixture holds an AI Candidate, an import and its 64×64 grid.
const gallery = gallerySchema.parse(examples.gallery);
const [aiCandidate, grid, imported] = gallery.candidates;
if (aiCandidate === undefined || grid === undefined || imported === undefined) {
  throw new Error("Missing gallery fixture");
}
const sprite: Saved = {
  ...grid,
  result: {
    ...grid.result,
    resultId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    recordPath: "assets/bbbbbbbb/result.generation.json",
  },
  operation: "cleanup",
  parentResultId: grid.result.resultId,
};
const chain: Gallery = {
  ...gallery,
  candidates: [aiCandidate, sprite, grid, imported],
};

function approvedFrom(result: Candidate, name: string) {
  const approvedRevision = {
    assetId: "ffffffff-ffff-4fff-8fff-ffffffffffff",
    revisionId: "99999999-9999-4999-8999-999999999998",
    sourceId: result.sourceId,
    sha256: result.sha256,
  };
  const revisionResult = {
    ...result,
    resultId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
    imagePath: "assets/revision/result.png",
    recordPath: "assets/revision/result.generation.json",
  };
  return {
    resultId: revisionResult.resultId,
    sourceId: result.sourceId,
    imagePath: revisionResult.imagePath,
    recordPath: revisionResult.recordPath,
    assetName: name,
    approvedCandidateResultId: result.resultId,
    approvedRevision,
    activeRevision: true as const,
    revisionResult,
  };
}

function setup(
  options: {
    gallery?: Gallery;
    project?: Project;
    jobs?: Client["jobs"]["list"];
    record?: LibraryRecord;
  } = {}
) {
  Object.defineProperty(Element.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn<Element["scrollIntoView"]>(),
  });
  const preview = vi.fn<Client["library"]["preview"]>().mockResolvedValue(png);
  let shown = options.gallery ?? chain;
  let before = shown;
  const discardCandidates = vi
    .fn<Client["assets"]["discardCandidates"]>()
    .mockImplementation(async ({ resultIds }) => {
      before = shown;
      const left = (items: Saved[]) =>
        items.filter((item) => !resultIds.includes(item.result.resultId));
      shown = {
        ...shown,
        candidates: left(shown.candidates),
        imports: left(shown.imports),
      };
      return await Promise.resolve({
        discardId: removal.discarded.discardId,
        removed: resultIds,
      });
    });
  const restoreDiscarded = vi
    .fn<Client["assets"]["restoreDiscarded"]>()
    .mockImplementation(async () => {
      shown = before;
      return await Promise.resolve({ restored: [] });
    });
  // The app prefixes every key with its connection.
  const client = createTanstackQueryUtils(
    {
      jobs: {
        list:
          options.jobs ?? vi.fn<Client["jobs"]["list"]>().mockResolvedValue([]),
      },
      assets: {
        importPng: vi.fn<Client["assets"]["importPng"]>(),
        inspectImport: vi.fn<Client["assets"]["inspectImport"]>(),
        discardImport: vi.fn<Client["assets"]["discardImport"]>(),
        importedSourcePreview:
          vi.fn<Client["assets"]["importedSourcePreview"]>(),
        discardCandidates,
        restoreDiscarded,
      },
      library: {
        catalogNeedsRebuild: vi
          .fn<Client["library"]["catalogNeedsRebuild"]>()
          .mockResolvedValue(false),
        saveAssetTags: vi.fn<Client["library"]["saveAssetTags"]>(),
        record: vi
          .fn<Client["library"]["record"]>()
          .mockImplementation(async () => {
            if (options.record === undefined) {
              throw new ORPCError("RECORD_INVALID");
            }
            return await Promise.resolve(options.record);
          }),
        list: vi
          .fn<Client["library"]["list"]>()
          .mockImplementation(async () => await Promise.resolve(shown)),
        preview,
      },
    },
    { path: ["core", "1"] }
  );
  const library = createLibraryStore();
  const back: { latest?: Candidate } = {};
  const boundary = createDraftBoundary();
  const view = (project?: Project) => (
    <QueryClientProvider client={queries}>
      <DraftBoundary.Provider value={boundary}>
        <PngImport
          library={library}
          assets={client.assets}
          catalog={client.library}
          jobs={client.jobs}
          project={project}
          projectId={projectId}
          choosePng={async () => await Promise.resolve(null)}
          onGenerate={vi.fn<() => void>()}
          onJobs={vi.fn<() => void>()}
          renderCandidateTools={(
            candidate,
            _settings,
            { onBack, onEditOriginal }
          ) => {
            const leave: (latest?: Candidate) => void = onBack;
            return (
              <section aria-label={`Editing ${candidate.resultId}`}>
                <button
                  type="button"
                  onClick={() => {
                    leave(back.latest);
                  }}
                >
                  Leave editor
                </button>
                <button type="button" onClick={onEditOriginal}>
                  Edit its original
                </button>
              </section>
            );
          }}
        />
        <Toaster />
      </DraftBoundary.Provider>
    </QueryClientProvider>
  );
  const queries = new QueryClient();
  const { rerender } = render(view(options.project));
  return {
    library,
    preview,
    back,
    boundary,
    discardCandidates,
    restoreDiscarded,
    show: async (next: Gallery, project?: Project) => {
      shown = next;
      rerender(view(project));
      await queries.invalidateQueries();
    },
  };
}

/** What opening the chain's import leads to. */
function work(next: Partial<Gallery>) {
  const [item] = candidateItems({ ...chain, ...next }).imports;
  return item?.work === undefined ? undefined : openWorkLabel(item.work);
}

function recordStep({ origin, result }: Saved): LibraryRecord["steps"][number] {
  return {
    schemaVersion: 1,
    kind: origin,
    result,
    revision: null,
    correctionParent: null,
    targetSize: null,
    local: null,
  };
}

const inspector = () =>
  within(screen.getByRole("complementary", { name: "Selected result" }));

describe("Library Candidate items", () => {
  it("opens a result under the name of its origin", () => {
    const [, head] = candidateItems(chain).heads;
    expect(head?.name).toBe("01-fener-bekcisi · 64×64 erased");
    if (head === undefined) {
      throw new Error("The chain has a local result");
    }
    expect(savedSelection(head.saved, head.name).name).toBe("01-fener-bekcisi");
  });

  it("folds local steps under the newest result and never folds AI", () => {
    const { heads, imports } = candidateItems(chain);
    expect(heads.map((item) => item.name)).toStrictEqual([
      "AI Candidate 33333333",
      "01-fener-bekcisi · 64×64 erased",
    ]);
    expect(heads[1]?.earlier.map((item) => item.name)).toStrictEqual([
      "01-fener-bekcisi · 64×64 grid",
      "01-fener-bekcisi",
    ]);
    expect(imports.map((item) => item.name)).toStrictEqual([
      "01-fener-bekcisi",
    ]);

    const edited = candidateItems({
      ...gallery,
      candidates: [
        { ...grid, parentResultId: aiCandidate.result.resultId },
        aiCandidate,
      ],
    });
    expect(edited.heads).toHaveLength(2);
  });

  it("keeps the result the editor last showed as its own card", () => {
    const { heads } = candidateItems(chain, {
      shownId: grid.result.resultId,
    });
    expect(heads.map((item) => item.name)).toStrictEqual([
      "AI Candidate 33333333",
      "01-fener-bekcisi · 64×64 erased",
      "01-fener-bekcisi · 64×64 grid",
    ]);
  });

  it("marks a set aside result and no longer calls it the import's newest work", () => {
    const { heads } = candidateItems(chain);
    const newest = heads.find((item) => item.saved.origin === "local");
    const id = newest?.candidate.resultId ?? "";
    const next = candidateItems(chain, { setAside: new Set([id]) });
    expect(
      next.heads.filter((item) => item.aside).map((item) => item.name)
    ).toStrictEqual([newest?.name]);
    expect(next.imports.map(({ aside }) => aside)).toStrictEqual([false]);
    const [newer] = next.imports.map((item) => item.work);
    expect(newer?.kind === "result" && newer.saved.result.resultId).not.toBe(
      id
    );
  });

  it("names AI results after their job", () => {
    const { heads } = candidateItems(chain, {
      jobNames: new Map([[aiCandidate.result.sourceId, "Fern 2"]]),
    });
    expect(heads.map((item) => item.name)).toContain("Fern 2");
  });

  it("shows both results when two edits start from one step", () => {
    const other: Saved = {
      ...sprite,
      result: {
        ...sprite.result,
        resultId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      },
      operation: "palette",
    };
    const { heads, all } = candidateItems({
      ...chain,
      candidates: [other, ...chain.candidates],
    });
    const [first] = heads;
    if (first === undefined) {
      throw new Error("Missing head");
    }
    expect(heads).toHaveLength(3);
    // The shared grid and import still belong to the other result.
    expect(removableResults(first, all)).toStrictEqual([other.result.resultId]);
  });

  it("removes a whole chain but never a used or an AI result", () => {
    const { heads, all } = candidateItems(chain);
    const [ai, head] = heads;
    if (ai === undefined || head === undefined) {
      throw new Error("Missing heads");
    }
    expect(removableResults(head, all)).toStrictEqual([
      sprite.result.resultId,
      grid.result.resultId,
      imported.result.resultId,
    ]);
    expect(removableResults(ai, all)).toBeUndefined();
    const [middle] = head.earlier;
    expect(middle?.name).toBe("01-fener-bekcisi · 64×64 grid");
    expect(removableResults(middle, all)).toBeUndefined();
    // Its inspector names the result that has to go first.
    if (middle === undefined) {
      throw new Error("Missing step");
    }
    expect(
      resultsOf(middle, heads, all).map((item) => item.candidate.resultId)
    ).toStrictEqual([sprite.result.resultId]);
  });

  it("names the Asset an import is used in", () => {
    const { imports } = candidateItems({
      ...gallery,
      candidates: [],
      approved: [approvedFrom(imported.result, "Fener Bekçisi")],
    });
    expect(imports.map(usedInText)).toStrictEqual(["Used in Fener Bekçisi"]);
    expect(candidateItems(gallery).imports.map(usedInText)).toStrictEqual([
      "Newest: 64×64 grid",
    ]);
    expect(
      candidateItems({ ...gallery, candidates: [imported] }).imports.map(
        usedInText
      )
    ).toStrictEqual(["Not used yet"]);
  });

  it("leads an import to its newest work", () => {
    expect(work({})).toBe("Open C-BBBB · 64×64");
    expect(work({ candidates: [imported] })).toBeUndefined();

    // An approval settles the other attempts from the same import.
    const approved = [approvedFrom(grid.result, "Fener Bekçisi")];
    const attempt = { ...sprite, parentResultId: imported.result.resultId };
    expect(work({ approved, candidates: [attempt] })).toBe(
      "Open Fener Bekçisi"
    );
    // An edit that continues from the approved image is newer.
    expect(work({ approved, candidates: [sprite] })).toBe(
      "Open C-BBBB · 64×64"
    );
  });
});

/** Presses Undo on one toast and waits until that toast has left. */
async function undo(toastText: string) {
  // The toast that was answered leaves with an animation; use the new one.
  const text = await screen.findByText(toastText);
  const shown = text.closest("[data-sonner-toast]");
  if (!(shown instanceof HTMLElement)) {
    throw new TypeError("Missing toast");
  }
  fireEvent.click(within(shown).getByRole("button", { name: "Undo" }));
  await waitFor(() => {
    expect(shown.isConnected).toBeFalsy();
  });
}

describe("Library Candidates", () => {
  afterEach(() => {
    toast.dismiss();
    cleanup();
  });

  it("counts folded results once and opens an earlier step", async () => {
    const user = userEvent.setup();
    const { library } = setup();
    await user.click(
      await screen.findByRole("button", { name: /^Candidates 2/u })
    );
    expect(
      screen.getByRole("button", { name: /^Imported PNGs 1/u })
    ).toBeTruthy();
    await user.click(
      screen.getByRole("button", { name: /^01-fener-bekcisi · 64×64 erased/u })
    );
    const steps = within(
      inspector().getByRole("region", { name: "Earlier steps" })
    );
    expect(steps.getByText("Earlier steps (2)")).toBeTruthy();
    await user.click(steps.getByRole("button", { name: /^64×64 grid/u }));
    expect(library.state.detail?.resultId).toBe(grid.result.resultId);
  });

  it("confirms a chain removal and brings it back with Undo", async () => {
    const user = userEvent.setup();
    const { discardCandidates, restoreDiscarded } = setup();
    await user.click(
      await screen.findByRole("button", {
        name: /^01-fener-bekcisi · 64×64 erased/u,
      })
    );
    await user.click(inspector().getByRole("button", { name: "Remove…" }));
    const dialog = within(await screen.findByRole("alertdialog"));
    expect(dialog.getByText("Remove 3 results?")).toBeTruthy();
    expect(discardCandidates).not.toHaveBeenCalled();
    await user.click(dialog.getByRole("button", { name: "Remove 3 results" }));
    await screen.findByText("Removed 01-fener-bekcisi · 64×64 erased");
    expect(discardCandidates.mock.lastCall?.[0]).toStrictEqual({
      projectId,
      resultIds: [
        sprite.result.resultId,
        grid.result.resultId,
        imported.result.resultId,
      ],
    });
    await screen.findByRole("button", { name: /^Candidates 1/u });
    expect(
      screen.getByRole("button", { name: /^Imported PNGs 0/u })
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await screen.findByRole("button", { name: /^Candidates 2/u });
    expect(restoreDiscarded.mock.lastCall?.[0]).toStrictEqual({
      projectId,
      discardId: removal.discarded.discardId,
    });
    await waitFor(() => {
      expect(
        screen
          .getByRole("button", { name: /^01-fener-bekcisi · 64×64 erased/u })
          .getAttribute("aria-pressed")
      ).toBe("true");
    });
  });

  it("keeps Undo in reach until the removal is undone", async () => {
    const user = userEvent.setup();
    const { restoreDiscarded } = setup({
      gallery: { ...gallery, candidates: [imported] },
    });
    restoreDiscarded
      .mockRejectedValueOnce(new ORPCError("WRITE_FAILED"))
      .mockRejectedValueOnce(new ORPCError("RESTORE_BLOCKED"));
    await user.click(await screen.findByRole("button", { name: "Remove" }));
    await undo("Removed 01-fener-bekcisi");
    await undo("Could not undo the removal");
    await undo("Could not undo the removal");
    await waitFor(() => {
      expect(restoreDiscarded).toHaveBeenCalledTimes(3);
    });
    expect(restoreDiscarded.mock.lastCall?.[0]).toStrictEqual({
      projectId,
      discardId: removal.discarded.discardId,
    });
    await waitFor(() => {
      expect(screen.queryByText("Could not undo the removal")).toBeNull();
    });
  });

  it("removes a single result at once and explains a refusal", async () => {
    const user = userEvent.setup();
    const { discardCandidates } = setup({
      gallery: { ...gallery, candidates: [imported] },
    });
    discardCandidates.mockRejectedValueOnce(new ORPCError("IN_USE"));
    const button = await screen.findByRole("button", { name: "Remove" });
    await user.click(button);
    await screen.findByText("Could not remove 01-fener-bekcisi");
    await waitFor(() => {
      expect(button.hasAttribute("disabled")).toBeFalsy();
    });
    await user.click(button);
    await screen.findByText("Removed 01-fener-bekcisi");
    expect(discardCandidates).toHaveBeenCalledTimes(2);
  });

  it("does not offer to remove an AI Candidate", async () => {
    setup({ gallery: { ...gallery, candidates: [aiCandidate], imports: [] } });
    await screen.findByRole("button", { name: /^AI Candidate/u });
    expect(screen.queryByRole("button", { name: /^Remove/u })).toBeNull();
  });

  it("leads from an import to its results before it can be removed", async () => {
    const user = userEvent.setup();
    const { library } = setup();
    await user.click(
      await screen.findByRole("button", { name: /^Imported PNGs 1/u })
    );
    const selection = inspector();
    selection.getByText("In progress");
    selection.getByRole("button", { name: "Edit original" });
    expect(selection.queryByRole("button", { name: /^Remove…?$/u })).toBeNull();
    const made = within(
      selection.getByRole("region", { name: "Made from this PNG" })
    );
    expect(made.getAllByRole("button")).toHaveLength(1);
    await user.click(
      selection.getByRole("button", { name: "Remove its result first" })
    );
    expect(library.state.filter).toBe("candidates");
    const tile = await screen.findByRole("button", {
      name: /^01-fener-bekcisi · 64×64 erased/u,
    });
    expect(tile.getAttribute("aria-pressed")).toBe("true");
    expect(inspector().getByRole("button", { name: "Remove…" })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: /^Imported PNGs 1/u }));
    await user.click(
      inspector().getByRole("button", { name: "Open C-BBBB · 64×64" })
    );
    await screen.findByRole("button", { name: "Leave editor" });
  });

  it("leads to the import itself when its result cannot be read", async () => {
    const user = userEvent.setup();
    const { preview } = setup();
    preview.mockImplementation(async ({ resultId }) => {
      if (resultId === sprite.result.resultId) {
        throw new ORPCError("ARTIFACT_UNAVAILABLE");
      }
      return await Promise.resolve(png);
    });
    await user.click(
      await screen.findByRole("button", { name: /^Imported PNGs 1/u })
    );
    await waitFor(() => {
      expect(
        inspector().queryByRole("button", { name: "Open C-BBBB · 64×64" })
      ).toBeNull();
    });
    await user.click(
      inspector().getByRole("button", { name: "Open in Editor" })
    );
    await screen.findByRole("region", {
      name: `Editing ${imported.result.resultId}`,
    });
  });

  it("asks about unsaved work before it opens the original", async () => {
    const user = userEvent.setup();
    const { boundary } = setup();
    await user.click(
      await screen.findByRole("button", { name: /^Imported PNGs 1/u })
    );
    await user.click(
      inspector().getByRole("button", { name: "Open C-BBBB · 64×64" })
    );
    const edited = `Editing ${sprite.result.resultId}`;
    await screen.findByRole("region", { name: edited });
    let leave: (() => void) | undefined;
    const release = boundary.register((proceed) => {
      leave = proceed;
    }, "library");
    await user.click(screen.getByRole("button", { name: "Edit its original" }));
    expect(screen.getByRole("region", { name: edited })).toBeTruthy();
    release();
    act(() => {
      leave?.();
    });
    await screen.findByRole("region", {
      name: `Editing ${imported.result.resultId}`,
    });
  });

  it("reads the lineage strip from the Source to the newest step", async () => {
    setup({
      gallery: { ...chain, candidates: [sprite, grid, imported] },
      record: {
        source: {
          sourceId: imported.result.sourceId,
          imagePath: imported.result.imagePath,
          sha256: imported.result.sha256,
        },
        origin: "import",
        steps: [recordStep(sprite), recordStep(grid), recordStep(imported)],
        generation: null,
        hasScaleInput: false,
      },
    });
    const strip = await screen.findByText("SRC-9999 › … › C-BBBB");
    expect(strip.title).toBe("SRC-9999 › C-8888 › C-AAAA › C-BBBB");
  });

  it("names the edits of an approved import and its Revision", async () => {
    const entry = approvedFrom(sprite.result, "Fener Bekçisi");
    const edit = (saved: Saved, operation: string) => ({
      ...recordStep(saved),
      local: {
        selectionId: null,
        selectionSha256: null,
        operation,
        parameters: {},
        localSeed: null,
        algorithmVersion: "1",
      },
    });
    setup({
      gallery: { ...chain, candidates: [], approved: [entry] },
      record: {
        source: {
          sourceId: imported.result.sourceId,
          imagePath: imported.result.imagePath,
          sha256: imported.result.sha256,
        },
        origin: "import",
        steps: [
          {
            ...edit(sprite, "approveCandidate"),
            result: entry.revisionResult,
            revision: entry.approvedRevision,
          },
          edit(sprite, "integerScale"),
          edit(grid, "pixelGrid"),
          recordStep(imported),
        ],
        generation: null,
        hasScaleInput: false,
      },
    });
    await screen.findByText("Imported PNG · grid, scaled");
    expect(inspector().getByText(/^SRC-9999 › … › R-9999$/u).title).toBe(
      "SRC-9999 › C-8888 › C-AAAA › C-BBBB › R-9999"
    );
  });

  it("points an empty All assets view to the waiting Candidates", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(
      await screen.findByRole("button", { name: /^All assets/u })
    );
    await screen.findByText("2 Candidates are waiting for your review.");
    await user.click(screen.getByRole("button", { name: "Review Candidates" }));
    await expect(
      screen.findByRole("button", { name: /^AI Candidate/u })
    ).resolves.toBeTruthy();
  });

  it("explains an empty Candidates view when Assets exist", async () => {
    const user = userEvent.setup();
    setup({
      gallery: {
        ...gallery,
        candidates: [],
        approved: [approvedFrom(imported.result, "Fener Bekçisi")],
      },
    });
    await user.click(
      await screen.findByRole("button", { name: /^Candidates 0/u })
    );
    await screen.findByText("Nothing is waiting");
    await user.click(screen.getByRole("button", { name: "View all assets" }));
    await expect(
      screen.findByRole("button", { name: /^Fener Bekçisi/u })
    ).resolves.toBeTruthy();
  });

  it("mentions failed slots only when there are some", async () => {
    const job = jobSchema.parse(jobExamples.job);
    const [slot] = job.slots;
    if (slot === undefined) {
      throw new Error("Missing slot fixture");
    }
    setup();
    await screen.findByRole("button", { name: /^AI Candidate/u });
    expect(screen.queryByText("Failed slots stay in Jobs")).toBeNull();
    cleanup();
    setup({
      jobs: vi
        .fn<Client["jobs"]["list"]>()
        .mockResolvedValue([
          { ...job, slots: [{ ...slot, status: "failed" }] },
        ]),
    });
    await screen.findByText("1 generation slot has no saved image.");
  });

  it("shows the newest result after leaving the editor", async () => {
    const user = userEvent.setup();
    const { back, library, show } = setup({
      gallery: { ...gallery, candidates: [imported] },
    });
    await user.click(
      await screen.findByRole("button", { name: "Open in Editor" })
    );
    back.latest = grid.result;
    await show({ ...gallery, candidates: [grid, imported] });
    await user.click(screen.getByRole("button", { name: "Leave editor" }));
    const tile = await screen.findByRole("button", {
      name: /^01-fener-bekcisi · 64×64 grid/u,
    });
    expect(tile.getAttribute("aria-pressed")).toBe("true");
    expect(library.state.filter).toBe("candidates");
  });

  it("shows the new Asset after an approval in the editor", async () => {
    const user = userEvent.setup();
    const { back, show } = setup({
      gallery: { ...gallery, candidates: [grid, imported] },
      project: {
        id: projectId,
        name: "Knight",
        folder: "/knight",
        generationRecords: [],
      },
    });
    await user.click(
      await screen.findByRole("button", { name: "Open in Editor" })
    );
    const entry = approvedFrom(grid.result, "Fener Bekçisi");
    back.latest = grid.result;
    await show(
      { ...gallery, candidates: [], approved: [entry] },
      {
        id: projectId,
        name: "Knight",
        folder: "/knight",
        generationRecords: [entry],
      }
    );
    await user.click(screen.getByRole("button", { name: "Leave editor" }));
    const tile = await screen.findByRole("button", {
      name: /^Fener Bekçisi/u,
    });
    expect(tile.getAttribute("aria-pressed")).toBe("true");
    expect(
      screen
        .getByRole("button", { name: /^All assets 1/u })
        .getAttribute("aria-pressed")
    ).toBe("true");
  });
});
