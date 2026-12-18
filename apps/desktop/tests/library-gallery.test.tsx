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
  fireEvent,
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
  ...examples.gallery,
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

describe("Library gallery", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    onlineManager.setOnline(true);
  });

  it("queries Library once after a burst of search input", async () => {
    const list = vi.fn<Client["library"]["list"]>().mockResolvedValue(gallery);
    const client = createTanstackQueryUtils({
      assets: {
        importPng: vi.fn<Client["assets"]["importPng"]>(),
        inspectImport: vi.fn<Client["assets"]["inspectImport"]>(),
        discardImport: vi.fn<Client["assets"]["discardImport"]>(),
        importedSourcePreview:
          vi.fn<Client["assets"]["importedSourcePreview"]>(),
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
    const { projectId } = examples.input;
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PngImport
          library={createLibraryStore()}
          assets={client.assets}
          catalog={client.library}
          projectId={projectId}
          choosePng={async () => await Promise.resolve(null)}
        />
      </QueryClientProvider>
    );
    await screen.findByRole("button", { name: /^Asset baaaaaaa/u });
    const search = screen.getByRole("textbox", { name: "Filter library" });
    list.mockClear();
    vi.useFakeTimers();

    for (const value of ["k", "kn", "knight"]) {
      fireEvent.change(search, { target: { value } });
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

  it("reports records left out at open and keeps showing healthy Assets", async () => {
    const user = userEvent.setup();
    const client = createTanstackQueryUtils({
      assets: {
        importPng: vi.fn<Client["assets"]["importPng"]>(),
        inspectImport: vi.fn<Client["assets"]["inspectImport"]>(),
        discardImport: vi.fn<Client["assets"]["discardImport"]>(),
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
    const rows = within(
      screen.getByRole("list", { name: "Damaged records" })
    ).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toStrictEqual([
      "assets/knight/candidate.generation.jsonBuilt from a damaged record",
      "assets/knight/source.generation.jsonImage file is missing",
      "assets/revision-44444444-4444-4444-8444-444444444444/result.generation.jsonRecord file can't be read",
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
      screen.queryByRole("button", { name: /^Asset baaaaaaa/u })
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
