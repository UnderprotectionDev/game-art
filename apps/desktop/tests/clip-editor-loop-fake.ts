// Clips with a measured loop point for the loop tests and state scenes. The
// Rust core measures for real; here each clip says what was found.
import type {
  ClipAction,
  ClipDocument,
  ClipLoopMeasure,
  ClipLoopNote,
  ClipTarget,
  ClipTrack,
  OpenedClip,
} from "@gameartcraft/contracts";

import { clipIds, paperClip } from "./clip-editor-fake";
import type { FakeClip } from "./clip-editor-fake";

export const compareIds = {
  jump: "c2102100-3333-4333-8333-333333333333",
  hold: "c2112110-3333-4333-8333-333333333333",
  even: "c2122120-3333-4333-8333-333333333333",
} as const;

export function candidateTarget(
  resultId: string,
  jobId: string = clipIds.jobId
) {
  return { kind: "candidate", jobId, resultId } as const satisfies ClipTarget;
}

/** Adds the user's note to a fake clip, as the core keeps it. */
export function notedClip(
  clip: FakeClip,
  change: (track: ClipTrack) => ClipTrack = (track) => track,
  first: ClipLoopNote | null = null
) {
  let note = first;
  let version = 0;
  const actions: ClipAction[] = [];
  const seen = (document: ClipDocument): ClipDocument => ({
    ...document,
    version: document.version + version,
    base: change(document.base),
    edit: change(document.edit),
    loopNote: note,
  });
  return {
    actions,
    open: (): OpenedClip => ({
      ...clip.open(),
      document: seen(clip.document()),
    }),
    edit: ({ action }: { action: ClipAction }) => {
      actions.push(action);
      if (action.type === "setLoopNote") {
        ({ note } = action);
        version += 1;
        return seen(clip.document());
      }
      return seen(clip.edit({ action }));
    },
  };
}
export type NotedClip = ReturnType<typeof notedClip>;

const measured = (
  track: ClipTrack,
  change: Partial<ClipLoopMeasure>
): ClipTrack => ({
  ...track,
  loop: track.loop && { ...track.loop, ...change },
});

/** The last frame's body is 6 px to the left of the first one's. */
export function jumps(track: ClipTrack): ClipTrack {
  const last = track.frames.at(-1)?.id;
  return measured(
    {
      ...track,
      frames: track.frames.map((frame) =>
        frame.id === last
          ? {
              ...frame,
              position: { ...frame.position, x: frame.position.x - 6 },
            }
          : frame
      ),
    },
    { shiftX: 6, shift: 6, jump: true }
  );
}

/** The last frame stays three times as long as the others. */
export function holds(track: ClipTrack): ClipTrack {
  const last = track.frames.at(-1)?.id;
  return measured(
    {
      ...track,
      lengthMs: track.lengthMs + 160,
      frames: track.frames.map((frame) =>
        frame.id === last ? { ...frame, durationMs: 240 } : frame
      ),
    },
    { heldFrame: last, heldMs: 240, hold: true }
  );
}

/** Paper's three walk candidates: a jump, a pause and an even loop. */
export function candidateClips(
  art?: readonly string[],
  notes: { jump?: ClipLoopNote; hold?: ClipLoopNote } = {}
): Record<keyof typeof compareIds, NotedClip> {
  const clip = (resultId: string) =>
    paperClip(
      {
        target: candidateTarget(resultId),
        origin: {
          jobId: clipIds.jobId,
          resultId,
          referenceRevisionId: clipIds.referenceRevisionId,
        },
        approved: false,
      },
      art
    );
  return {
    jump: notedClip(clip(compareIds.jump), jumps, notes.jump),
    hold: notedClip(clip(compareIds.hold), holds, notes.hold),
    even: notedClip(clip(compareIds.even)),
  };
}

export const compareTargets = [
  candidateTarget(compareIds.jump),
  candidateTarget(compareIds.hold),
  candidateTarget(compareIds.even),
];

/** Answers `clips.open` and `clips.edit` for several clips. */
export function clipsById(clips: ReturnType<typeof candidateClips>) {
  const find = (target: ClipTarget) => {
    const known = Object.entries(compareIds).find(
      ([, id]) => target.kind === "candidate" && target.resultId === id
    );
    const key = known?.[0];
    return key === "jump" || key === "hold" ? clips[key] : clips.even;
  };
  return {
    open: ({ target }: { target: ClipTarget }) => find(target).open(),
    edit: ({ target, action }: { target: ClipTarget; action: ClipAction }) =>
      find(target).edit({ action }),
  };
}
