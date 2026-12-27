// A small stateful clip core for editor tests and the state workbench. It
// answers like the Rust core; the core's own tests own the exact rules.
import type {
  ApproveClipInput,
  ClipAction,
  ClipChange,
  ClipDocument,
  ClipFrame,
  ClipTrack,
  OpenedClip,
  SpriteSheet,
  SpriteSheetInput,
} from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";

type WriteFailure = NonNullable<ClipDocument["unsaved"]>["reason"];

interface Pose {
  picture: string;
  /** Lowest opaque row. */
  low: number;
  feetX?: number;
  edge?: ClipFrame["edge"];
}

export interface FakeClipOptions {
  size: number;
  groundY: number;
  poses: readonly Pose[];
  pictures: OpenedClip["pictures"];
  target: ClipDocument["target"];
  origin: ClipDocument["origin"];
  name?: string;
  /** Approved before; otherwise the base is the generated clip. */
  approved?: boolean;
  editUnreadable?: boolean;
  /** The packed PNG. */
  sheetPicture?: string;
}

type ApprovedTrack = SpriteSheet["track"];

export const clipIds = {
  assetId: "a08a08a0-6666-4666-8666-666666666666",
  jobId: "a2102100-2222-4222-8222-222222222222",
  resultId: "c2112110-3333-4333-8333-333333333333",
  revisionId: "77777777-7777-4777-8777-777777777777",
  secondRevisionId: "88888888-8888-4888-8888-888888888888",
  referenceRevisionId: "44444444-4444-4444-8444-444444444444",
} as const;

export function pictureHash(index: number) {
  return index.toString(16).padStart(2, "0").repeat(32);
}

const kept = (track: ClipTrack, other: ClipTrack) =>
  track.frames
    .map(({ id }) => id)
    .filter((id) => other.frames.some((frame) => frame.id === id));

function changesBetween(base: ClipTrack, edit: ClipTrack): ClipChange[] {
  const changes: ClipChange[] = [];
  const before = kept(base, edit);
  const after = kept(edit, base);
  // One moved frame explains the new order when removing it restores it.
  const moved = after.find(
    (id) =>
      before.join(",") !== after.join(",") &&
      before.filter((other) => other !== id).join(",") ===
        after.filter((other) => other !== id).join(",")
  );
  for (const frame of edit.frames) {
    const { id } = frame;
    const was = base.frames.find((other) => other.id === id);
    if (was === undefined) {
      const of = base.frames.find(({ picture }) => picture === frame.picture);
      changes.push({ type: "repeated", frame: id, of: of?.id ?? 1 });
      continue;
    }
    if (id === moved) {
      const index = edit.frames.indexOf(frame);
      const previous = edit.frames[index - 1];
      changes.push({ type: "moved", frame: id, after: previous?.id ?? null });
    }
    if (was.durationMs !== frame.durationMs) {
      changes.push({
        type: "duration",
        frame: id,
        from: was.durationMs,
        to: frame.durationMs,
      });
    }
    if (was.hidden !== frame.hidden) {
      changes.push({ type: frame.hidden ? "hidden" : "shown", frame: id });
    }
    if (was.pivot.x !== frame.pivot.x || was.pivot.y !== frame.pivot.y) {
      changes.push({
        type: "pivot",
        frame: id,
        from: was.pivot,
        to: frame.pivot,
      });
    }
    if (was.feet !== frame.feet || was.rootOffset !== frame.rootOffset) {
      changes.push({
        type: "height",
        frame: id,
        from: was.feet,
        to: frame.feet,
        inAir: frame.rootOffset > 0,
      });
    }
  }
  for (const { id } of base.frames) {
    if (!edit.frames.some((frame) => frame.id === id)) {
      changes.push({ type: "deleted", frame: id });
    }
  }
  if (base.groundY !== edit.groundY) {
    changes.push({ type: "ground", from: base.groundY, to: edit.groundY });
  }
  if (base.plays !== edit.plays) {
    changes.push({ type: "plays", to: edit.plays });
  }
  return changes;
}

export function fakeClip(options: FakeClipOptions) {
  const { size, poses, pictures } = options;
  const root = { x: size / 2, y: options.groundY };
  const lows = new Map(poses.map(({ picture, low }) => [picture, low]));

  const track = (
    frames: readonly ClipFrame[],
    change: Partial<ClipTrack> = {}
  ): ClipTrack => {
    const visible = frames.filter(({ hidden }) => !hidden);
    const [first] = visible;
    const last = visible.at(-1);
    // A picture keeps its vertical nudge in its place on the canvas.
    const ground = change.root ?? root;
    const next: ClipTrack = {
      revision: null,
      plays: "loop",
      groundY: options.groundY,
      root,
      canvas: { width: size, height: size },
      frames: frames.map((frame) => ({
        ...frame,
        feet: ground.y - frame.position.y - (lows.get(frame.picture) ?? 0) - 1,
        position: { x: ground.x - frame.pivot.x, y: frame.position.y },
      })),
      lengthMs: visible.reduce((sum, { durationMs }) => sum + durationMs, 0),
      loop: null,
      ...change,
    };
    if (first !== undefined && last !== undefined && first !== last) {
      const held = first.durationMs > last.durationMs ? first : last;
      next.loop = {
        last: last.id,
        first: first.id,
        shiftX: 0,
        shiftY: 0,
        shift: 0,
        heldFrame: held.id,
        heldMs: held.durationMs,
        neighbourMs: 80,
        jump: false,
        hold: held.durationMs > 80,
      };
    }
    return next;
  };

  const generated = track(
    poses.map(({ picture, feetX = root.x, edge = null }, index) => ({
      id: index + 1,
      picture,
      durationMs: 80,
      hidden: false,
      pivot: root,
      rootOffset: 0,
      feet: 0,
      feetX,
      position: { x: 0, y: 0 },
      edge,
    }))
  );
  const revisions: ApprovedTrack[] =
    options.approved === true
      ? [
          {
            ...generated,
            revision: { revisionId: clipIds.revisionId, number: 1 },
          },
        ]
      : [];
  let base: ClipTrack = revisions[0] ?? generated;
  let { target } = options;
  let name = options.name ?? "Walk";
  let previous: ClipTrack | null = null;
  let edit: ClipTrack = { ...base, revision: null };
  let saved = edit;
  let unsaved: WriteFailure | null = null;
  let version = 0;
  let undone: ClipTrack[] = [];
  let history: ClipTrack[] = [];
  let nextId = poses.length + 1;
  let failure: WriteFailure | undefined;
  let refusal: Error | undefined;
  const actions: ClipAction[] = [];
  const approvals: ApproveClipInput[] = [];
  const sheets: SpriteSheetInput[] = [];

  const document = (): ClipDocument => ({
    target,
    name,
    origin: options.origin,
    pictureSize: size,
    version,
    base,
    previous,
    edit,
    changes: changesBetween(base, edit),
    unsaved:
      unsaved === null
        ? null
        : {
            reason: unsaved,
            changes: changesBetween(saved, edit),
            saved: changesBetween(base, saved),
          },
    editUnreadable: options.editUnreadable === true,
    canUndo: history.length > 0,
    canRedo: undone.length > 0,
    loopNote: null,
  });

  const persist = () => {
    unsaved = failure ?? null;
    if (failure === undefined) {
      saved = edit;
    }
  };

  // oxlint-disable-next-line eslint/complexity -- One case for each action.
  const changed = (action: ClipAction): ClipTrack => {
    const { frames, plays, groundY, root: from } = edit;
    const again = (
      next: readonly ClipFrame[],
      change: Partial<ClipTrack> = {}
    ) => track(next, { plays, groundY, root: from, ...change });
    const place = (frame: ClipFrame, pivot: ClipFrame["pivot"]) => ({
      ...frame,
      pivot,
      position: {
        x: from.x - pivot.x,
        y: frame.position.y + frame.pivot.y - pivot.y,
      },
    });
    const patch = (id: number, change: Partial<ClipFrame>) =>
      again(
        frames.map((frame) =>
          frame.id === id ? { ...frame, ...change } : frame
        )
      );
    // oxlint-disable-next-line typescript/switch-exhaustiveness-check -- The rest is answered before, or not needed here.
    switch (action.type) {
      case "move": {
        const moving = frames.filter(({ id }) => id === action.frame);
        return again(
          frames
            .filter(({ id }) => id !== action.frame)
            .toSpliced(action.to, 0, ...moving)
        );
      }
      case "setDuration": {
        return patch(action.frame, { durationMs: action.durationMs });
      }
      case "setHidden": {
        return patch(action.frame, { hidden: action.hidden });
      }
      case "delete": {
        return again(frames.filter(({ id }) => id !== action.frame));
      }
      case "repeat": {
        const copies = frames
          .filter(({ id }) => id === action.frame)
          .map((frame) => ({ ...frame, id: nextId }));
        nextId += 1;
        return again([...frames, ...copies]);
      }
      case "resetFrame": {
        const was = base.frames.find(({ id }) => id === action.frame);
        return patch(action.frame, {
          durationMs: was?.durationMs ?? 80,
          hidden: was?.hidden ?? false,
          pivot: was?.pivot ?? root,
          rootOffset: was?.rootOffset ?? 0,
          position: was?.position ?? { x: 0, y: 0 },
        });
      }
      case "setPivot": {
        return again(
          frames.map((frame) =>
            frame.id === action.frame ? place(frame, action.pivot) : frame
          )
        );
      }
      case "pivotToAll": {
        const pivot = frames.find(({ id }) => id === action.frame)?.pivot;
        return again(frames.map((frame) => place(frame, pivot ?? frame.pivot)));
      }
      case "setGround": {
        const by = action.y - groundY;
        return again(
          frames.map((frame) => ({
            ...frame,
            position: { x: frame.position.x, y: frame.position.y + by },
          })),
          { groundY: action.y, root: { x: from.x, y: from.y + by } }
        );
      }
      case "setRootOffset": {
        const { rootOffset } = action;
        return again(
          frames.map((frame) =>
            frame.id === action.frame
              ? {
                  ...frame,
                  rootOffset,
                  position: {
                    x: frame.position.x,
                    y: frame.position.y + frame.feet - rootOffset,
                  },
                }
              : frame
          )
        );
      }
      case "setPlays": {
        return again(frames, { plays: action.plays });
      }
      case "discard": {
        return { ...base, revision: null };
      }
      default: {
        return edit;
      }
    }
  };

  const apply = (action: ClipAction) => {
    if (action.type === "save") {
      persist();
      return;
    }
    if (action.type === "dropUnsaved") {
      edit = saved;
      unsaved = null;
      return;
    }
    if (action.type === "undo" || action.type === "redo") {
      const [from, to] =
        action.type === "undo" ? [history, undone] : [undone, history];
      const next = from.pop();
      if (next !== undefined) {
        to.push(edit);
        edit = next;
      }
    } else {
      history.push(edit);
      undone = [];
      edit = changed(action);
    }
    version += 1;
    persist();
  };

  return {
    actions,
    approvals,
    /** What was asked to be packed. */
    sheets,
    document,
    /** Changes the clip as an earlier visit would have. */
    prepare: (...steps: readonly ClipAction[]) => {
      for (const step of steps) {
        apply(step);
      }
      return document();
    },
    /** Puts a frame's picture where the core would place it. */
    place: (id: number, position: ClipFrame["position"]) => {
      edit = {
        ...edit,
        frames: edit.frames.map((frame) =>
          frame.id === id ? { ...frame, position } : frame
        ),
      };
    },
    /** Makes the next writes fail, or work again. */
    failWrites: (reason?: WriteFailure) => {
      failure = reason;
    },
    /** Makes the core turn the next edits down. */
    refuse: (error?: Error) => {
      refusal = error;
    },
    open: (): OpenedClip => ({ document: document(), pictures }),
    edit: ({ action }: { action: ClipAction }) => {
      actions.push(action);
      if (refusal !== undefined) {
        throw refusal;
      }
      apply(action);
      return document();
    },
    approve: (input: ApproveClipInput) => {
      approvals.push(input);
      if (failure !== undefined) {
        throw new ORPCError(failure);
      }
      previous = base.revision === null ? null : base;
      const approved = {
        ...edit,
        revision: {
          revisionId: input.operationId,
          number: (base.revision?.number ?? 0) + 1,
        },
      };
      revisions.push(approved);
      base = approved;
      if (target.kind === "candidate") {
        target = { kind: "asset", assetId: clipIds.assetId };
      }
      if (input.as.kind === "asset") {
        ({ name } = input.as);
      }
      history = [];
      undone = [];
      return document();
    },
    /** Packs a Revision. A failed write still answers with the sheet. */
    spriteSheet: (input: SpriteSheetInput): SpriteSheet => {
      sheets.push(input);
      const packed = revisions.find(
        ({ revision }) =>
          revision.revisionId ===
          (input.revisionId ?? base.revision?.revisionId)
      );
      if (packed === undefined) {
        throw new ORPCError("CLIP_UNAVAILABLE");
      }
      const { width, height } = packed.canvas;
      return {
        assetId: input.assetId,
        name,
        referenceRevisionId: options.origin.referenceRevisionId,
        revisions: revisions.map(({ revision }) => revision),
        track: packed,
        changes: changesBetween(base, edit),
        width: width * packed.frames.filter(({ hidden }) => !hidden).length,
        height,
        colours: 28,
        hardEdges: true,
        file: {
          name: "warden_walk.png",
          path: `sprite-sheets/${input.assetId}.${packed.revision.revisionId}/warden_walk.png`,
        },
        failure: failure ?? null,
        picture: options.sheetPicture ?? "data:image/png;base64,sheet",
      };
    },
  };
}
export type FakeClip = ReturnType<typeof fakeClip>;

/** F4 reaches the top of its picture and F5 the right side. */
const paperEdges: Record<number, ClipFrame["edge"]> = {
  3: { side: "top", at: 0, from: 23, to: 31 },
  4: { side: "right", at: 96, from: 23, to: 55 },
};

/** Paper's Walk: eight 96 px frames, F4 two rows up, F4 and F5 at the edge. */
export function paperClip(
  change: Partial<FakeClipOptions> = {},
  art?: readonly string[]
) {
  const hashes = Array.from({ length: 8 }, (_, index) =>
    pictureHash(index + 1)
  );
  return fakeClip({
    size: 96,
    groundY: 90,
    poses: hashes.map((picture, index) => ({
      picture,
      low: index === 3 ? 87 : 89,
      feetX: [64, 64, 47, 37, 50, 61, 48, 37][index],
      edge: paperEdges[index],
    })),
    pictures: Object.fromEntries(
      hashes.map((hash, index) => [
        hash,
        art?.[index] ?? `data:image/png;base64,frame${index + 1}`,
      ])
    ),
    target: { kind: "asset", assetId: clipIds.assetId },
    origin: {
      jobId: clipIds.jobId,
      resultId: clipIds.resultId,
      referenceRevisionId: clipIds.referenceRevisionId,
    },
    approved: true,
    ...change,
  });
}

/** The three changes every Paper frame starts from. */
export const paperEdit = [
  { type: "setDuration", frame: 1, durationMs: 160 },
  { type: "setHidden", frame: 5, hidden: true },
  { type: "setDuration", frame: 6, durationMs: 160 },
] as const satisfies readonly ClipAction[];

/** Paper's sheet: R2 holds the three changes, F2's pivot moved after it. */
export function approvePaperEdit(clip: FakeClip) {
  clip.prepare(...paperEdit);
  clip.approve({
    projectId: clipIds.jobId,
    target: clip.document().target,
    version: clip.document().version,
    operationId: clipIds.secondRevisionId,
    as: { kind: "revision" },
  });
  return clip;
}
