import type {
  ActionClips,
  ClipDirection,
  ClipDocument,
  ClipList,
  Facing,
  GenerationJob,
  OpenedClip,
} from "@gameartcraft/contracts";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { vi } from "vitest";

import {
  characterAssetId,
  fail,
  fakeViews,
  plan,
  viewJob,
} from "./character-view-jobs-fake";
import type { Client } from "./character-view-jobs-fake";
import { fakeClip, pictureHash } from "./clip-editor-fake";
import { slots, uuid } from "./tileset-core";

export const direction = (facing: Facing): ClipDirection => ({
  action: "Walk",
  view: { characterAssetId, characterName: "Knight", facing, plan },
});

export function clipJob(
  id: string,
  facing: Facing,
  slot: GenerationJob["slots"][number]
): GenerationJob {
  const { request, ...job } = viewJob(id, facing, slot);
  const { view, ...image } = request;
  return {
    ...job,
    request: {
      ...image,
      prompt: `Knight, ${facing} walk`,
      motion: {
        clip: { preset: "walk", name: "Walk", frames: 6, plays: "loop", view },
      },
    },
  };
}

type Clips = ActionClips["clips"][number];

export const approvedClip = (facing: Facing, asset: string): Clips => ({
  facing,
  approved: {
    assetId: uuid(asset),
    revision: {
      revisionId: uuid(`e${asset.slice(1)}`),
      number: 1,
      frames: 6,
      lengthMs: 600,
    },
    groundY: 59,
  },
  pending: null,
});
export const clipInReview = (
  facing: Facing,
  job: string,
  head: string
): Clips => ({
  facing,
  approved: null,
  pending: {
    state: "inReview",
    jobId: uuid(job),
    resultId: uuid(head),
    plan,
  },
});

/** A clip of `frames` pictures at 100 ms, drawn for one direction. */
export function openedClip(
  target: ClipDocument["target"],
  facing: Facing,
  {
    frames = 6,
    approved = target.kind === "asset",
    ...change
  }: { frames?: number; approved?: boolean } & Partial<ClipDocument> = {}
): OpenedClip {
  const hashes = Array.from({ length: frames }, (_, index) =>
    pictureHash(index + 1)
  );
  const pictures = Object.fromEntries(
    hashes.map((hash) => [hash, `data:image/png;base64,${hash}`])
  );
  const clip = fakeClip({
    size: 64,
    groundY: 59,
    poses: hashes.map((picture) => ({ picture, low: 58 })),
    pictures,
    target,
    origin: {
      jobId: target.kind === "candidate" ? target.jobId : uuid("10ff"),
      resultId: target.kind === "candidate" ? target.resultId : uuid("c0ff"),
      referenceRevisionId: uuid("ee17"),
    },
    approved,
  });
  for (let frame = 1; frame <= frames; frame += 1) {
    clip.prepare({ type: "setDuration", frame, durationMs: 100 });
  }
  const document = clip.document();
  const base = document.base.revision
    ? { ...document.edit, revision: document.base.revision }
    : document.base;
  return {
    document: { ...document, base, direction: direction(facing), ...change },
    pictures,
  };
}

/** A project whose north-west walk waits next to its approved neighbours. */
export function fakeDirectionClips({
  jobs = [clipJob("10b1", "nw", slots.done(1, "c322"))],
  clips = [
    approvedClip("w", "a016"),
    approvedClip("n", "a010"),
    clipInReview("nw", "10b1", "c322"),
  ],
}: { jobs?: GenerationJob[]; clips?: Clips[] } = {}) {
  const views = fakeViews({ jobs });
  const opened = new Map(
    clips.flatMap(({ facing, approved, pending }) => [
      ...(approved
        ? [
            [
              approved.assetId,
              openedClip({ kind: "asset", assetId: approved.assetId }, facing),
            ] as const,
          ]
        : []),
      ...(pending
        ? [
            [
              pending.resultId,
              openedClip(
                {
                  kind: "candidate",
                  jobId: pending.jobId,
                  resultId: pending.resultId,
                },
                facing
              ),
            ] as const,
          ]
        : []),
    ])
  );
  const list: ClipList = { clips: [], damaged: 0 };
  const state = Object.assign(views.state, { opened, list });
  const show = (next: Clips[]) => {
    state.clips = {
      characterAssetId,
      damaged: 0,
      actions: [
        {
          action: "Walk",
          request: { preset: "walk", frames: 6, plays: "loop" },
          plan,
          targetSize: { width: 64, height: 64 },
          palette: null,
          groundY: 59,
          clips: next,
        },
      ],
    };
  };
  show(clips);
  const calls = Object.assign(views.calls, {
    approveClip: vi.fn<Client["characters"]["approveClip"]>(),
    rejectClip: vi.fn<Client["characters"]["rejectClip"]>(
      async ({ rejection }) => await Promise.resolve(rejection)
    ),
    openClip: vi.fn<Client["clips"]["open"]>(
      async ({ target }) =>
        await Promise.resolve(
          opened.get(
            target.kind === "asset" ? target.assetId : target.resultId
          ) ?? fail("CLIP_UNAVAILABLE")
        )
    ),
  });
  const client = {
    ...views.client,
    characters: calls,
    jobs: {
      ...views.client.jobs,
      clipPreview: vi.fn<Client["jobs"]["clipPreview"]>(() =>
        fail("ARTIFACT_UNAVAILABLE")
      ),
    },
    clips: {
      open: calls.openClip,
      list: async () => await Promise.resolve(state.list),
    },
  };
  return {
    state,
    calls,
    show,
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only the calls this screen makes are there.
    orpc: createTanstackQueryUtils(client as unknown as Client),
  };
}
