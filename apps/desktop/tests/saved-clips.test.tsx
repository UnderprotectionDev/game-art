// @vitest-environment jsdom
import type { ClipAsset, contract } from "@gameartcraft/contracts";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AssetClips } from "../src/renderer/features/animations/ui/saved-clips";
import { projectId } from "./clip-editor-align-mount";
import { clipIds } from "./clip-editor-fake";

type Clips = ContractRouterClient<typeof contract>["clips"];

const walk: ClipAsset = {
  assetId: clipIds.assetId,
  name: "Walk",
  origin: {
    jobId: clipIds.jobId,
    resultId: clipIds.resultId,
    referenceRevisionId: clipIds.referenceRevisionId,
  },
  separate: false,
  edited: false,
  editUnreadable: false,
  active: {
    revisionId: "77777777-7777-4777-8777-777777777777",
    number: 2,
    frames: 8,
    lengthMs: 720,
  },
};
const otherCharacter: ClipAsset = {
  ...walk,
  assetId: "b09b09b0-6666-4666-8666-666666666666",
  name: "Slime hop",
  origin: {
    ...walk.origin,
    referenceRevisionId: "c09c09c0-6666-4666-8666-666666666666",
  },
};

function renderClips(list: Clips["list"]) {
  const openClip = vi.fn<Parameters<typeof AssetClips>[0]["openClip"]>();
  const { clips } = createTanstackQueryUtils<{ clips: Clips }>({
    clips: {
      list,
      open: vi.fn<Clips["open"]>(),
      edit: vi.fn<Clips["edit"]>(),
      approve: vi.fn<Clips["approve"]>(),
    },
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AssetClips
        clips={clips}
        projectId={projectId}
        revisionIds={[clipIds.referenceRevisionId]}
        openClip={openClip}
      />
    </QueryClientProvider>
  );
  return openClip;
}

describe("Animations of an Asset", () => {
  afterEach(cleanup);

  it("lists the approved clips drawn from the Asset and opens one", async () => {
    const openClip = renderClips(
      async () =>
        await Promise.resolve({ clips: [walk, otherCharacter], damaged: 0 })
    );
    const section = await screen.findByRole("region", { name: "Animations" });
    expect(within(section).getAllByRole("listitem")).toHaveLength(1);
    expect(
      within(section).getByText(/^A-.*\/R2 · 8 frames · 720 ms$/u)
    ).toBeTruthy();
    fireEvent.click(
      within(section).getByRole("button", { name: /^Edit clip Walk/u })
    );
    expect(openClip).toHaveBeenCalledWith({
      kind: "asset",
      assetId: walk.assetId,
    });
  });

  it("says when the clips can't be listed", async () => {
    renderClips(async () => await Promise.reject(new Error("unreadable")));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/^Approved clips can’t be listed/u);
  });
});
