import { contract } from "@gameartcraft/contracts";
import type { CodexDiagnosis, GenerationJob } from "@gameartcraft/contracts";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, configure, render, screen, within } from "@testing-library/react";
import { vi } from "vitest";

import { JobQueue } from "../src/renderer/features/jobs/ui/job-queue";
import { kitPicture, vfxIds, vfxJob } from "./vfx-fake";
import type { FakeVfx } from "./vfx-fake";

// These screens take a while to draw while other checks run.
configure({ asyncUtilTimeout: 3000 });

type Client = ContractRouterClient<typeof contract>;

const verified: CodexDiagnosis = {
  diagnosticId: "11111111-1111-4111-8111-111111111111",
  canSignIn: false,
  capabilityCheckFailed: false,
  status: "chatgptSession",
  executable: "/fixture/codex",
  version: "0.174.0",
  imageGenerationCapability: true,
  imageToolStatus: "verified",
};

const partNames: Record<string, readonly [string, string]> = {
  [vfxIds.parts.glow]: ["Soft glow", "part_glow"],
  [vfxIds.parts.ring]: ["Rune ring", "part_ring"],
  [vfxIds.parts.sparks]: ["Gold sparks", "part_sparks"],
};

/** Procedures these screens name and never call. */
const unanswered = (procedures: object) =>
  Object.fromEntries(
    Object.keys(procedures).map((name) => [
      name,
      async () => await Promise.withResolvers<never>().promise,
    ])
  );

/** Opens the effect's job in the Jobs workspace. */
export function renderEffect(
  fake: FakeVfx,
  {
    job = vfxJob(),
    connected = true,
    approvedResultIds = [],
    view: shown = "jobs",
  }: {
    job?: GenerationJob;
    connected?: boolean;
    approvedResultIds?: string[];
    view?: "generate" | "jobs";
  } = {}
) {
  const openClip = vi.fn<(target: unknown) => void>();
  const approveClip = vi.fn<(target: unknown) => void>();
  const changeSetAside = vi.fn<(ids: string[], aside: boolean) => void>();
  const cancel = vi.fn<Client["jobs"]["cancel"]>();
  const retry = vi.fn<Client["jobs"]["retry"]>();
  const jobs = {
    ...unanswered(contract.jobs),
    cancel,
    retry,
    list: async () => await Promise.resolve([job]),
    journal: async () =>
      await Promise.resolve({ state: "available", damagedJobIds: [] }),
    usageLimit: async () => await Promise.resolve({ state: "available" }),
    preview: async () => await Promise.resolve(kitPicture("raw_1")),
  };
  const clips = {
    ...unanswered(contract.clips),
    list: async () =>
      await Promise.resolve({
        clips:
          approvedResultIds.length === 0
            ? []
            : [
                {
                  assetId: "0c000000-0000-4000-8000-000000000000",
                  origin: { jobId: job.id, resultId: approvedResultIds[0] },
                  approvedResultIds,
                },
              ],
        damaged: 0,
      }),
  };
  const library = {
    preview: async ({ resultId }: { resultId: string }) =>
      await Promise.resolve(kitPicture(partNames[resultId]?.[1] ?? "raw_1")),
    record: async ({ resultId }: { resultId: string }) =>
      await Promise.resolve({
        steps: [],
        generation: { prompt: partNames[resultId]?.[0] ?? "Unknown" },
      }),
  };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only what these screens read is answered.
  const utils = createTanstackQueryUtils({
    jobs,
    clips,
    library,
    references: {},
    editing: unanswered(contract.editing),
    styles: {
      ...unanswered(contract.styles),
      getStyleProfile: async () => await Promise.resolve(null),
      listPalettes: async () =>
        await Promise.resolve({ palettes: [], damaged: [] }),
    },
    vfx: fake.handlers,
  } as unknown as Client);
  const queries = new QueryClient();
  const view = render(
    <QueryClientProvider client={queries}>
      <JobQueue
        view={shown}
        jobs={utils.jobs}
        clips={utils.clips}
        styles={utils.styles}
        editing={utils.editing}
        referenceReview={utils}
        vfx={utils.vfx}
        openClip={openClip}
        approveClip={approveClip}
        changeSetAside={changeSetAside}
        projectId={vfxIds.projectId}
        diagnosis={connected ? verified : undefined}
        generationRecords={[]}
        reviewRequest={{ jobId: job.id, mode: "review" }}
      />
    </QueryClientProvider>
  );
  return { ...view, openClip, approveClip, changeSetAside, cancel, retry };
}

/** Holds the playback clock and returns the way to let it run for some ms. */
export function holdClock() {
  let frames: FrameRequestCallback[] = [];
  let now = 0;
  vi.stubGlobal("requestAnimationFrame", (step: FrameRequestCallback) =>
    frames.push(step)
  );
  vi.stubGlobal("cancelAnimationFrame", () => {
    frames = [];
  });
  return (ms: number) => {
    act(() => {
      for (const elapsed of [0, ms]) {
        now += elapsed;
        for (const step of frames.splice(0)) {
          step(now);
        }
      }
    });
  };
}

/** The rows of a list of facts, as "name: value". */
export function facts(name: string) {
  return within(screen.getByLabelText(name))
    .getAllByRole("term")
    .map((term) => `${term.textContent}: ${term.nextSibling?.textContent}`);
}
