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
      screen.getByRole("button", { name: "Go to Godot export" })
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
});
