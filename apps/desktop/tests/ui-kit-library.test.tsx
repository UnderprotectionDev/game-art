// @vitest-environment jsdom
import type { Project } from "@gameartcraft/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  savedUiKits,
  UiKitLibrary,
} from "../src/renderer/features/ui-kits/ui/kit-library";
import {
  even,
  newQueries,
  projectId,
  sliceCore,
  sliceKit,
} from "./nine-slice-fake";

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

function openKit(
  core: ReturnType<typeof sliceCore>,
  kit: ReturnType<typeof sliceKit>
) {
  const onNineSlice = vi.fn<(piece: string) => void>();
  render(
    <QueryClientProvider client={newQueries()}>
      <UiKitLibrary
        kit={kit}
        assets={core.orpc.assets}
        uiKits={core.orpc.uiKits}
        onNineSlice={onNineSlice}
        projectId={projectId}
        jobs={[]}
        onBack={vi.fn<() => void>()}
        onReview={vi.fn<() => void>()}
        onGenerate={vi.fn<() => void>()}
        onAsset={vi.fn<() => void>()}
      />
    </QueryClientProvider>
  );
  return { user: userEvent.setup(), onNineSlice };
}
const pieces = () =>
  within(screen.getByRole("complementary", { name: "Kit pieces" }));
const marginOf = (name: string) =>
  screen.getByText(name, { selector: "dt" }).nextElementSibling?.textContent;

describe("UI kit library", () => {
  afterEach(cleanup);

  it("shows saved margins and draws the scene's two panels with them", async () => {
    const button = even(8, { left: 10, right: 10 });
    const core = sliceCore({
      saved: {
        panel: even(8),
        ready: button,
        waiting: button,
        unavailable: button,
      },
    });
    const { user, onNineSlice } = openKit(core, sliceKit());
    await expect(
      pieces().findByRole("button", {
        name: /^Panel\s*Approved, sliced$/u,
      })
    ).resolves.toBeTruthy();
    expect(marginOf("Panel")).toBe("8 on every side");
    expect(marginOf("Button, 3 states")).toBe("10 across, 8 down");
    await vi.waitFor(() => {
      expect(
        core.draws.map(({ width, height }) => [width, height])
      ).toStrictEqual([
        [64, 64],
        [112, 64],
      ]);
    });
    await user.click(screen.getByRole("button", { name: "Open Nine-slice" }));
    expect(onNineSlice).toHaveBeenCalledExactlyOnceWith("panel");
  });

  it("offers Nine-slice before the kit is complete", async () => {
    const core = sliceCore({
      saved: { ready: even(6, { left: 10, right: 12, top: 5 }) },
    });
    const { user, onNineSlice } = openKit(core, sliceKit(["ready", "waiting"]));
    await expect(
      pieces().findByRole("button", {
        name: /^Ready\s*Approved, sliced$/u,
      })
    ).resolves.toBeTruthy();
    expect(
      pieces().getByRole("button", { name: /^Waiting\s*Approved$/u })
    ).toBeTruthy();
    // One state still has no margins, so the button has no shared set.
    expect(marginOf("Button, 2 states")).toBe("Not set yet");
    expect(screen.queryByText("Panel", { selector: "dt" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Open Nine-slice" }));
    expect(onNineSlice).toHaveBeenCalledExactlyOnceWith("button");
  });

  it("names the four margins when they differ", async () => {
    openKit(
      sliceCore({
        saved: { panel: even(6, { left: 10, right: 12, top: 5 }) },
      }),
      sliceKit(["panel"])
    );
    await expect(
      screen.findByText("10 left, 12 right, 5 top, 6 bottom")
    ).resolves.toBeTruthy();
  });

  it("says when the saved margins cannot be read", async () => {
    const core = sliceCore();
    core.failures.margins = "unreadable";
    openKit(core, sliceKit(["panel"]));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(
      "The saved margins could not be read. Check the project files."
    );
    expect(marginOf("Panel")).toBe("Not read");
  });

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
          uiKits={sliceCore().orpc.uiKits}
          onNineSlice={vi.fn<() => void>()}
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
