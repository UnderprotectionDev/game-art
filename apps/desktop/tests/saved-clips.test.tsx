// @vitest-environment jsdom
import type { ClipAsset, contract, Project } from "@gameartcraft/contracts";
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
  approvedResultIds: [],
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

/** A generated clip as the Project keeps it. */
function generated(
  jobId: string,
  resultId: string,
  title: string,
  referenceRevisionId: string = clipIds.referenceRevisionId
): Project["generationRecords"][number] {
  return {
    resultId,
    sourceId: resultId,
    recordPath: `${title}.generation.json`,
    imagePath: `${title}.png`,
    clip: { jobId, title, referenceRevisionId, frames: 8, plays: "loop" },
  };
}

function renderClips(
  list: Clips["list"],
  records?: Project["generationRecords"]
) {
  const openClip = vi.fn<Parameters<typeof AssetClips>[0]["openClip"]>();
  const openSheet = vi.fn<Parameters<typeof AssetClips>[0]["openSheet"]>();
  const review = vi.fn<Parameters<typeof AssetClips>[0]["review"]>();
  const { clips } = createTanstackQueryUtils<{ clips: Clips }>({
    clips: {
      list,
      open: vi.fn<Clips["open"]>(),
      edit: vi.fn<Clips["edit"]>(),
      approve: vi.fn<Clips["approve"]>(),
      spriteSheet: vi.fn<Clips["spriteSheet"]>(),
    },
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AssetClips
        clips={clips}
        projectId={projectId}
        records={records}
        revisionIds={[clipIds.referenceRevisionId]}
        openClip={openClip}
        openSheet={openSheet}
        review={review}
      />
    </QueryClientProvider>
  );
  return { openClip, openSheet, review };
}

describe("Animations of an Asset", () => {
  afterEach(cleanup);

  it("lists the approved clips drawn from the Asset and opens one", async () => {
    const { openClip } = renderClips(
      async () =>
        await Promise.resolve({ clips: [walk, otherCharacter], damaged: 0 })
    );
    const section = await screen.findByRole("region", { name: "Animations" });
    expect(within(section).getAllByRole("listitem")).toHaveLength(1);
    expect(
      within(section).getByText(/^A-.*\/R2 · 8 frames play · 720 ms$/u)
    ).toBeTruthy();
    fireEvent.click(
      within(section).getByRole("button", { name: /^Edit clip Walk/u })
    );
    expect(openClip).toHaveBeenCalledWith({
      kind: "asset",
      assetId: walk.assetId,
    });
  });

  it("opens an approved clip as its sprite sheet", async () => {
    const { openSheet, openClip } = renderClips(
      async () => await Promise.resolve({ clips: [walk], damaged: 0 }),
      [
        generated(
          "d10d10d0-6666-4666-8666-666666666666",
          "d11d11d0-6666-4666-8666-666666666666",
          "Jump"
        ),
      ]
    );
    fireEvent.click(
      await screen.findByRole("button", { name: /^Sprite sheet of Walk, A-/u })
    );
    expect(openSheet).toHaveBeenCalledWith({
      kind: "asset",
      assetId: walk.assetId,
    });
    expect(openClip).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("button", { name: /^Sprite sheet of Jump/u })
    ).toBeNull();
  });

  it("lists the generated clips that still wait for approval", async () => {
    const jumpJob = "d10d10d0-6666-4666-8666-666666666666";
    const { review } = renderClips(
      async () => await Promise.resolve({ clips: [walk], damaged: 0 }),
      [
        generated(clipIds.jobId, clipIds.resultId, "Walk"),
        generated(jumpJob, "d11d11d0-6666-4666-8666-666666666666", "Jump"),
        generated(
          "e10e10e0-6666-4666-8666-666666666666",
          "e11e11e0-6666-4666-8666-666666666666",
          "Slime hop",
          otherCharacter.origin.referenceRevisionId
        ),
      ]
    );
    const section = await screen.findByRole("region", { name: "Animations" });
    expect(within(section).getAllByRole("listitem")).toHaveLength(2);
    expect(within(section).getByText("1 approved · 1 to approve")).toBeTruthy();
    fireEvent.click(
      within(section).getByRole("button", { name: "Review saved clip Jump" })
    );
    expect(review).toHaveBeenCalledWith(jumpJob);
  });

  it("lists the walks drawn from the Asset's views as one action", async () => {
    const characterAssetId = "f12f12f0-6666-4666-8666-666666666666";
    const facing = (view: "s" | "e", assetId: string): ClipAsset => ({
      ...otherCharacter,
      assetId,
      direction: {
        action: "Walk",
        view: {
          characterAssetId,
          characterName: "Fox",
          facing: view,
          plan: { camera: "side", equipment: [] },
        },
      },
    });
    renderClips(
      async () =>
        await Promise.resolve({
          clips: [
            facing("s", "a13a13a0-6666-4666-8666-666666666666"),
            facing("e", "a14a14a0-6666-4666-8666-666666666666"),
          ],
          damaged: 0,
        }),
      [
        {
          resultId: clipIds.resultId,
          sourceId: clipIds.resultId,
          recordPath: "fox.generation.json",
          imagePath: "fox.png",
          approvedRevision: {
            assetId: characterAssetId,
            revisionId: clipIds.referenceRevisionId,
            sourceId: clipIds.resultId,
            sha256: "0".repeat(64),
          },
        },
      ]
    );
    const section = await screen.findByRole("region", { name: "Animations" });
    expect(within(section).getByText("1 approved")).toBeTruthy();
    expect(
      within(section).getByText("2 directions · in the Character card")
    ).toBeTruthy();
  });

  it("calls an old clip named after a preset's description by the preset", async () => {
    const attack = {
      ...walk,
      name: "Wind up, swing the equipped weapon once, follow through, then recover to guard.",
    };
    renderClips(
      async () => await Promise.resolve({ clips: [attack], damaged: 0 })
    );
    await expect(
      screen.findByRole("button", { name: /^Edit clip Attack, A-/u })
    ).resolves.toBeTruthy();
  });

  it("says when the clips can't be listed", async () => {
    renderClips(async () => await Promise.reject(new Error("unreadable")));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/^Approved clips can’t be listed/u);
  });
});
