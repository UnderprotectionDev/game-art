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
        godotOpen={false}
        onGodot={vi.fn<(open: boolean) => void>()}
        renderGodot={() => null}
      />
    </QueryClientProvider>
  );
  return { user: userEvent.setup(), onNineSlice };
}
const pieces = () =>
  within(screen.getByRole("complementary", { name: "Kit pieces" }));
const marginOf = (name: string) =>
  screen.getByText(name, { selector: "dt" }).nextElementSibling?.textContent;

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

const unavailableJob = (slot: object) => ({
  id: "a-job",
  canCancel: false,
  request: { uiKit: { kitId: "a-kit", piece: "unavailable" } },
  slots: [slot],
});

type Props = Parameters<typeof UiKitLibrary>[0];
type Records = Project["generationRecords"];

function mount(of: Records, changes: Partial<Props> = {}) {
  const kit = savedUiKits(of).get("a-kit");
  if (!kit) {
    throw new Error("The records hold one kit");
  }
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
        onGenerate={vi.fn<() => void>()}
        onAsset={vi.fn<() => void>()}
        godotOpen={false}
        onGodot={vi.fn<(open: boolean) => void>()}
        renderGodot={() => null}
        {...changes}
      />
    </QueryClientProvider>
  );
}

/** Stands for the manifest: only its way out of a missing picture. */
const renderGodot: Props["renderGodot"] = ({ missing }) => {
  const next = missing("unavailable");
  return (
    next && (
      <button type="button" onClick={next.handleOpen}>
        {next.label}
      </button>
    )
  );
};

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
    mount(records, { onGenerate: generate });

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

  it("opens the asset manifest while a picture is still missing", async () => {
    const onGodot = vi.fn<(open: boolean) => void>();
    mount(records, { onGodot });
    expect(
      screen.getByRole("button", { name: "Generate Unavailable" })
    ).toBeTruthy();
    screen.getByRole("button", { name: "Asset manifest" }).focus();
    await userEvent.keyboard("{Enter}");
    expect(onGodot).toHaveBeenCalledExactlyOnceWith(true);
  });

  it("leads from a complete kit to its Godot export", async () => {
    const onGodot = vi.fn<(open: boolean) => void>();
    const complete = records.map((record) => ({
      ...record,
      uiKit: record.uiKit && {
        ...record.uiKit,
        plannedPieces: ["ready", "waiting"] as const,
      },
    }));
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only the plan changed.
    mount(complete as unknown as Records, { onGodot });
    expect(
      screen.getByText("Check it in Godot. We cannot see it there.")
    ).toBeTruthy();
    await userEvent.click(
      screen.getByRole("button", { name: "Deliver to Godot…" })
    );
    expect(onGodot).toHaveBeenCalledExactlyOnceWith(true);
  });

  it("tells the manifest how to go on with a missing picture", async () => {
    const onReview = vi.fn<(id: string) => void>();
    const onGenerate = vi.fn<() => void>();
    mount(records, { godotOpen: true, renderGodot, onGenerate });
    await userEvent.click(
      screen.getByRole("button", { name: "Generate Unavailable" })
    );
    expect(onGenerate).toHaveBeenCalledOnce();
    cleanup();

    const job = {
      id: "a-job",
      canCancel: false,
      request: { uiKit: { kitId: "a-kit", piece: "unavailable" } },
      slots: [{ attempts: [{ candidate: { resultId: "a-result" } }] }],
    };
    mount(records, {
      godotOpen: true,
      renderGodot,
      onReview,
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only the fields the Library reads are there.
      jobs: [job] as unknown as Props["jobs"],
    });
    await userEvent.click(
      screen.getByRole("button", { name: "Review Unavailable" })
    );
    expect(onReview).toHaveBeenCalledExactlyOnceWith("a-job");
  });

  it("says where an unfinished piece stands and opens its job", async () => {
    const onReview = vi.fn<(id: string) => void>();
    for (const [slot, title, action] of [
      [
        { status: "failed", attempts: [] },
        "Unavailable has no picture yet",
        "Open Unavailable to retry…",
      ],
      [
        { attempts: [{ candidate: { resultId: "a-result" } }] },
        "Unavailable is ready to review",
        "Review Unavailable",
      ],
    ] as const) {
      mount(records, {
        onReview,
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only the fields the Library reads are there.
        jobs: [unavailableJob(slot)] as unknown as Props["jobs"],
      });
      expect(screen.getAllByText(title).length).toBeGreaterThan(0);
      screen.getByRole("button", { name: action }).focus();
      // oxlint-disable-next-line eslint/no-await-in-loop -- Each kit is opened on its own.
      await userEvent.keyboard("{Enter}");
      expect(onReview).toHaveBeenLastCalledWith("a-job");
      cleanup();
    }
  });

  it("gives the manifest a waiting picture only when there is one", () => {
    const seen: unknown[] = [];
    for (const results of [["one"], ["one", "two"], []]) {
      const job = {
        id: "a-job",
        canCancel: false,
        request: { uiKit: { kitId: "a-kit", piece: "unavailable" } },
        slots: results.map((resultId) => ({
          attempts: [{ candidate: { resultId } }],
        })),
      };
      mount(records, {
        godotOpen: true,
        renderGodot: ({ candidate }) => {
          seen.push(candidate("unavailable"));
          return null;
        },
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only the fields the Library reads are there.
        jobs: [job] as unknown as Props["jobs"],
      });
      cleanup();
    }
    expect(seen).toStrictEqual([
      { jobId: "a-job", result: { resultId: "one" } },
      null,
      null,
    ]);
  });
});
