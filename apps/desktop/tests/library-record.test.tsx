// @vitest-environment jsdom
import { libraryRecordResultSchema } from "@gameartcraft/contracts";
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

import examples from "../../../packages/contracts/tests/fixtures/library-record.json";
import { PngImport } from "../src/renderer/features/candidates/ui/png-import";
import { createLibraryStore } from "../src/renderer/features/library/ui/library-state";

type Client = ContractRouterClient<typeof contract>;
const parsed = libraryRecordResultSchema.parse({ Ok: examples.detail });
if ("Err" in parsed || parsed.Ok.steps[0].revision === null) {
  throw new Error("Missing approved Record fixture");
}
const detail = parsed.Ok;
const [selected] = detail.steps;
const png = "data:image/png;base64,aW1hZ2U=";
const gallery: Gallery = {
  candidates: [],
  imports: [],
  previous: [],
  approved: [
    {
      ...selected.result,
      activeRevision: true,
      approvedRevision: parsed.Ok.steps[0].revision,
      revisionResult: selected.result,
    },
  ],
};

function openLibrary(
  record: Client["library"]["record"],
  preview = vi.fn<Client["library"]["preview"]>().mockResolvedValue(png)
) {
  const client = createTanstackQueryUtils({
    assets: {
      importPng: vi.fn<Client["assets"]["importPng"]>(),
      inspectImport: vi.fn<Client["assets"]["inspectImport"]>(),
      discardImport: vi.fn<Client["assets"]["discardImport"]>(),
      importedSourcePreview: vi.fn<Client["assets"]["importedSourcePreview"]>(),
    },
    library: {
      list: vi.fn<Client["library"]["list"]>().mockResolvedValue(gallery),
      preview,
      record,
      saveAssetTags: vi.fn<Client["library"]["saveAssetTags"]>(),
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
        renderRevision={() => <img alt="Approved Revision preview" src={png} />}
      />
    </QueryClientProvider>
  );
}

describe("Library Record inspector", () => {
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
  });

  it("opens the approved result's Record by keyboard and previews the saved input Revision offline", async () => {
    onlineManager.setOnline(false);
    openLibrary(vi.fn<Client["library"]["record"]>().mockResolvedValue(detail));
    const user = userEvent.setup();
    const preview = await screen.findByRole("tab", { name: "Preview" });
    preview.focus();
    await user.keyboard("{ArrowRight}{Enter}");
    const panel = screen.getByRole("tabpanel", { name: "Record" });
    await expect(
      within(panel).findByText("Fixture: a tiny knight icon")
    ).resolves.toBeTruthy();
    expect(
      ["Verified PNG", "Failed", "Approved", "Not verified"].map(
        (text) => within(panel).getByText(text).textContent
      )
    ).toStrictEqual(["Verified PNG", "Failed", "Approved", "Not verified"]);
    expect(within(panel).getByText("assets/knight/source.png")).toBeTruthy();
    expect(
      within(panel).getByText("77777777-7777-4777-8777-777777777777")
    ).toBeTruthy();
    await user.click(
      within(panel).getByRole("button", { name: "Preview sent reference" })
    );
    const reference = await within(panel).findByRole("img", {
      name: "Saved reference preview",
    });
    expect(reference.getAttribute("src")).toBe(png);
  });

  it("keeps saved history visible when selected media is missing and previews the original Source", async () => {
    openLibrary(
      vi.fn<Client["library"]["record"]>().mockResolvedValue(detail),
      vi
        .fn<Client["library"]["preview"]>()
        .mockImplementation(async ({ artifact }) => {
          if (artifact !== "source") {
            throw new ORPCError("ARTIFACT_UNAVAILABLE");
          }
          return await Promise.resolve(png);
        })
    );
    const user = userEvent.setup();
    await user.click(await screen.findByRole("tab", { name: "Record" }));
    const panel = within(screen.getByRole("tabpanel", { name: "Record" }));
    await expect(
      panel.findByText("Selected result preview unavailable.")
    ).resolves.toBeTruthy();
    expect(panel.getByText("Fixture: a tiny knight icon")).toBeTruthy();
    await user.click(
      panel.getByRole("button", { name: "Preview original Source" })
    );
    await expect(
      panel.findByRole("img", { name: "Original Source preview" })
    ).resolves.toBeTruthy();
    await user.click(
      panel.getByRole("button", { name: "Preview sent reference" })
    );
    await expect(
      panel.findByText("Saved reference preview unavailable.")
    ).resolves.toBeTruthy();
  });

  it("keeps the Preview tab available when the portable Record is invalid", async () => {
    openLibrary(
      vi
        .fn<Client["library"]["record"]>()
        .mockRejectedValue(new ORPCError("RECORD_INVALID"))
    );
    const user = userEvent.setup();
    await user.click(await screen.findByRole("tab", { name: "Record" }));
    await expect(
      screen.findByText(/Could not verify the Generation Record/u)
    ).resolves.toBeTruthy();
    await user.click(screen.getByRole("tab", { name: "Preview" }));
    expect(
      screen.getByRole("img", { name: "Approved Revision preview" })
    ).toBeTruthy();
  });
});
