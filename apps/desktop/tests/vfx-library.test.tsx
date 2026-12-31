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

import { jobCounts } from "../src/renderer/features/jobs/ui/job-view-model";
import { reviewDecisions } from "../src/renderer/features/tilesets/ui/tileset-entries";
import { EffectLibraryLinks } from "../src/renderer/features/vfx/ui/effect-library";
import { vfxIds, vfxJob } from "./vfx-fake";

type Clips = ContractRouterClient<typeof contract>["clips"];

const ward: ClipAsset = {
  assetId: "0c100000-0000-4000-8000-000000000000",
  name: "Forest Ward",
  origin: { jobId: vfxIds.jobId, resultId: vfxIds.cleaned },
  separate: false,
  edited: false,
  editUnreadable: false,
  approvedResultIds: [vfxIds.cleaned],
  madeFromResultIds: [vfxIds.c1],
  active: {
    revisionId: "0c200000-0000-4000-8000-000000000000",
    number: 1,
    frames: 8,
    lengthMs: 640,
  },
};
const walk: ClipAsset = {
  ...ward,
  assetId: "0c300000-0000-4000-8000-000000000000",
  name: "Walk",
  origin: {
    ...ward.origin,
    referenceRevisionId: "0c400000-0000-4000-8000-000000000000",
  },
};

function renderLinks(list: Clips["list"]) {
  const open = vi.fn<(target: unknown) => void>();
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
      <EffectLibraryLinks
        clips={clips}
        projectId={vfxIds.projectId}
        open={open}
      />
    </QueryClientProvider>
  );
  return open;
}

describe("effects in the Library", () => {
  afterEach(cleanup);

  it("lists approved effects apart from the clips of characters", async () => {
    const open = renderLinks(
      async () => await Promise.resolve({ clips: [walk, ward], damaged: 0 })
    );
    const group = await screen.findByRole("navigation", { name: "Effects" });
    const effect = within(group).getByRole("button");
    expect(effect.textContent).toBe("Forest Ward8 frames");
    fireEvent.click(effect);
    expect(open).toHaveBeenCalledWith({
      kind: "asset",
      assetId: ward.assetId,
    });
  });

  it("decides only the Candidate an approved copy came from", () => {
    const job = vfxJob();
    const left = (clips: ClipAsset[]) => {
      const { approved, setAside } = reviewDecisions(
        [job],
        [],
        new Set(),
        clips
      );
      return jobCounts(job, approved, setAside).unapproved.map(
        (slot) => slot.attempts.at(-1)?.candidate?.resultId
      );
    };
    const { c1, c2, c3 } = vfxIds;
    expect(left([])).toStrictEqual([c1, c2, c3]);
    expect(left([ward])).toStrictEqual([c2, c3]);
  });
});
