// @vitest-environment jsdom
import type { Project } from "@gameartcraft/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  savedUiKits,
  UiKitLibrary,
} from "../src/renderer/features/ui-kits/ui/kit-library";

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only the fields the Library reads are there.
const records = ["ready", "waiting"].map((piece) => ({
  resultId: `result-${piece}`,
  revisionResult: { width: 72, height: 24 },
  approvedRevision: {
    assetId: `00000000-0000-4000-8000-asset-${piece}`,
    revisionId: `00000000-0000-4000-8000-revision-${piece}`,
  },
  uiKit: {
    kitId: "a-kit",
    name: "Inventory",
    piece,
    plannedPieces: ["ready", "waiting", "unavailable"],
  },
})) as unknown as Project["generationRecords"];

describe("UI kit library", () => {
  afterEach(cleanup);

  it("shows the missing state, reports unreadable previews and generates only that state", async () => {
    const user = userEvent.setup();
    const generate = vi.fn<(target: { piece: string }) => void>();
    const kit = savedUiKits(records).get("a-kit");
    if (!kit) {
      throw new Error("The records hold one kit");
    }
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The Library calls no other procedure.
    const assets = {
      approvedRevisionPreview: {
        queryOptions: ({ input }: { input: { revisionId: string } }) => ({
          queryKey: [input.revisionId],
          queryFn: async () => {
            await Promise.resolve();
            throw new Error("unreadable");
          },
          retry: false,
        }),
      },
    } as unknown as Parameters<typeof UiKitLibrary>[0]["assets"];
    render(
      <QueryClientProvider client={new QueryClient()}>
        <UiKitLibrary
          kit={kit}
          assets={assets}
          projectId="a-project"
          jobs={[]}
          onBack={vi.fn<() => void>()}
          onReview={vi.fn<() => void>()}
          onGenerate={generate}
          onAsset={vi.fn<() => void>()}
        />
      </QueryClientProvider>
    );

    expect(
      screen.getByRole("heading", { name: "Unavailable is still missing" })
    ).toBeTruthy();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(
      "An approved Revision preview could not be read."
    );
    screen.getByRole("button", { name: "Generate Unavailable" }).focus();
    await user.keyboard("{Enter}");
    expect(generate).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ kitId: "a-kit", piece: "unavailable" })
    );
  });
});
