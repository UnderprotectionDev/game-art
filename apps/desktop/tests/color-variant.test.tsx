// @vitest-environment jsdom
import type { contract, Project } from "@gameartcraft/contracts";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import imported from "../../../packages/contracts/tests/fixtures/png-import.json";
import { RevisionCorrection } from "../src/renderer/features/candidates/ui/revision-corrections";
import type { CoreQueryUtils } from "../src/renderer/ipc/client";

type Client = ContractRouterClient<typeof contract>["editing"];
describe("Color variant", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("keeps a saved variant approvable after its input Revision is superseded", async () => {
    const user = userEvent.setup();
    const saved = {
      ...imported.candidate,
      resultId: "44444444-4444-4444-8444-444444444444",
    };
    type Router = ContractRouterClient<typeof contract>;
    const orpc = createTanstackQueryUtils({
      library: {
        record: vi.fn<Router["library"]["record"]>(),
        saveAssetTags: vi.fn<Router["library"]["saveAssetTags"]>(),
        preview: vi
          .fn<Router["library"]["preview"]>()
          .mockResolvedValue(imported.preview.dataUrl),
        list: vi.fn<Router["library"]["list"]>().mockResolvedValue({
          approved: [],
          candidates: [],
          previous: [],
          imports: [],
        }),
      },
      editing: {
        listColorVariants: vi
          .fn<Client["listColorVariants"]>()
          .mockResolvedValue([saved]),
        colorVariantPreview: vi
          .fn<Client["colorVariantPreview"]>()
          .mockResolvedValue(imported.preview.dataUrl),
      },
      assets: { approve: vi.fn<Router["assets"]["approve"]>() },
      projects: { current: vi.fn<Router["projects"]["current"]>() },
    });
    const entry = {
      resultId: imported.candidate.resultId,
      sourceId: imported.candidate.sourceId,
      imagePath: imported.candidate.imagePath,
      recordPath: imported.candidate.recordPath,
      approvedRevision: {
        assetId: "55555555-5555-4555-8555-555555555555",
        revisionId: "66666666-6666-4666-8666-666666666666",
        sourceId: imported.candidate.sourceId,
        sha256: imported.candidate.sha256,
      },
      revisionResult: imported.candidate,
      activeRevision: false,
    };
    const project: Project = {
      id: imported.input.projectId,
      name: "Potion",
      folder: "/project",
      generationRecords: [entry],
    };
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RevisionCorrection
          // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only the procedures this surface reads are needed.
          orpc={orpc as unknown as CoreQueryUtils}
          entry={entry}
          project={project}
          approvedCandidateIds={new Set()}
        />
      </QueryClientProvider>
    );
    await user.click(
      await screen.findByRole("button", { name: "Review approval" })
    );
    await screen.findByRole("button", { name: "Approve separate Asset" });
    expect(
      screen.queryByRole("button", { name: "Apply color variant" })
    ).toBeNull();
  });
});
