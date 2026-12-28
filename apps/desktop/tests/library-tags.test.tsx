// @vitest-environment jsdom
import { gallerySchema } from "@gameartcraft/contracts";
import type { Gallery, contract } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import approval from "../../../packages/contracts/tests/fixtures/candidate-approval.json";
import examples from "../../../packages/contracts/tests/fixtures/library.json";
import { PngImport } from "../src/renderer/features/candidates/ui/png-import";
import { createLibraryStore } from "../src/renderer/features/library/ui/library-state";

type Client = ContractRouterClient<typeof contract>;
const { assetId, revisionId, revision } = approval.approval;
const saved = {
  ...gallerySchema.parse(examples.gallery),
  approved: [
    {
      resultId: revision.resultId,
      sourceId: revision.sourceId,
      imagePath: revision.imagePath,
      recordPath: revision.recordPath,
      approvedRevision: {
        assetId,
        revisionId,
        sourceId: revision.sourceId,
        sha256: revision.sha256,
      },
      activeRevision: true,
      revisionResult: revision,
    },
  ],
} satisfies Gallery;

describe("Library tags", () => {
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
  });

  it("keeps the tag draft on an offline save failure and supports keyboard add, discard, and retry", async () => {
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
        record: vi.fn<Client["library"]["record"]>(),
        list: vi
          .fn<Client["library"]["list"]>()
          .mockResolvedValueOnce(saved)
          .mockResolvedValue({
            ...saved,
            assetTags: { [assetId]: ["Knight"] },
            tagOptions: ["Knight"],
          }),
        preview: vi
          .fn<Client["library"]["preview"]>()
          .mockResolvedValue("data:image/png;base64,aW1hZ2U="),
        saveAssetTags: vi
          .fn<Client["library"]["saveAssetTags"]>()
          .mockRejectedValueOnce(new ORPCError("TAGS_WRITE_FAILED"))
          .mockResolvedValueOnce(["Knight"]),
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

    const editor = await screen.findByRole("button", { name: /Edit tags$/u });
    editor.focus();
    await user.keyboard("{Enter}");
    const first = await screen.findByRole("dialog", {
      name: "Edit Asset tags",
    });
    await user.type(
      within(first).getByRole("textbox", { name: "New tag" }),
      "Discard me{Enter}"
    );
    await within(first).findByRole("button", { name: "Remove tag Discard me" });
    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(editor);

    await user.keyboard("{Enter}");
    const retry = await screen.findByRole("dialog", {
      name: "Edit Asset tags",
    });
    expect(
      within(retry).queryByRole("button", { name: "Remove tag Discard me" })
    ).toBeNull();
    await user.type(
      within(retry).getByRole("textbox", { name: "New tag" }),
      "Knight{Enter}"
    );
    within(retry).getByRole("button", { name: "Save tags" }).focus();
    await user.keyboard("{Enter}");
    const failure = await within(retry).findByRole("alert");
    expect(failure.textContent).toContain("Could not save tags");
    expect(
      within(retry).getByRole("button", { name: "Remove tag Knight" })
    ).toBeTruthy();

    within(retry).getByRole("button", { name: "Retry save" }).focus();
    await user.keyboard("{Enter}");
    const inspector = screen.getByRole("complementary", {
      name: "Selected result",
    });
    await expect(within(inspector).findByText("Knight")).resolves.toBeTruthy();
  });
});
