// A small stateful Godot delivery core for screen tests and the state
// workbench. It keeps what the two files hold and answers like the Rust core;
// the core's own tests own the exact rules.
import type {
  GodotClipCheckResults,
  GodotClipContent,
  GodotClipDelivery,
  GodotClipError,
  GodotClipFrame,
  GodotClipOpenFile,
  GodotClipInput,
  GodotClipView,
  GodotDeliveryInput,
  GodotTarget,
  RecordGodotCheckInput,
  SpriteSheet,
  StartGodotClipInput,
} from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";

import { clipIds, paperClip } from "./clip-editor-fake";

type Kept = Extract<GodotClipView["disk"], { kind: "edited" }>;
type Part = "picture" | "animation";
const parts = ["picture", "animation"] as const satisfies readonly Part[];

export const deliveryIds = [
  "0e100000-9999-4999-8999-999999999999",
  "0e120000-9999-4999-8999-999999999999",
  "0e130000-9999-4999-8999-999999999999",
  "0e140000-9999-4999-8999-999999999999",
  "0e150000-9999-4999-8999-999999999999",
] as const;

const frame = (id: number, durationMs = 80): GodotClipFrame => ({
  id,
  durationMs,
});

const paperContent = {
  animation: "walk",
  plays: "loop",
  cell: { width: 96, height: 96 },
  pivot: { x: 48, y: 90 },
  hardEdges: true,
} as const;

/** Paper's Walk as two Revisions: the second one shows F5 again. */
export const walkWithoutF5: GodotClipContent = {
  ...paperContent,
  revision: { revisionId: clipIds.revisionId, number: 1 },
  frames: [
    frame(1, 160),
    frame(2),
    frame(3),
    frame(4),
    frame(6, 160),
    frame(7),
    frame(8),
  ],
  hidden: [5],
};
export const walkWithF5: GodotClipContent = {
  ...paperContent,
  revision: { revisionId: clipIds.secondRevisionId, number: 2 },
  frames: [
    frame(1, 160),
    frame(2),
    frame(3),
    frame(4),
    frame(5),
    frame(6, 160),
    frame(7),
    frame(8),
  ],
  hidden: [],
};

/** The sprite sheet of one of these Revisions. F4 hangs two rows lower. */
export function sheetOf(clip: GodotClipContent): SpriteSheet {
  const sheet = paperClip().spriteSheet({
    projectId: clipIds.jobId,
    assetId: clipIds.assetId,
    revisionId: clipIds.revisionId,
  });
  return {
    ...sheet,
    revisions: [clip.revision],
    width: clip.cell.width * clip.frames.length,
    track: {
      ...sheet.track,
      revision: clip.revision,
      frames: sheet.track.frames.map((shown) => ({
        ...shown,
        hidden: clip.hidden.includes(shown.id),
        position: { x: 0, y: shown.id === 4 ? 2 : 0 },
      })),
    },
  };
}

const file = (name: string) => ({ name, resPath: `res://art/${name}` });

export interface FakeGodotOptions {
  target?: GodotTarget;
  nearestFilter?: boolean;
  scenes?: GodotClipView["scenes"];
  revisions?: readonly GodotClipContent[];
  /** The time of the core's next answer. */
  now?: () => Date;
}

const sameFrames = (
  some: readonly GodotClipFrame[],
  others: readonly GodotClipFrame[]
) =>
  some.length === others.length &&
  some.every(
    ({ id, durationMs }, index) =>
      others[index]?.id === id && others[index]?.durationMs === durationMs
  );
const samePicture = (one: GodotClipContent, other: GodotClipContent) =>
  one.frames.map(({ id }) => id).join(" ") ===
  other.frames.map(({ id }) => id).join(" ");

/** The durations of `frames`, with the ones that were edited kept. */
const keep = (
  frames: readonly GodotClipFrame[],
  written: readonly GodotClipFrame[],
  onDisk: readonly GodotClipFrame[]
) =>
  frames.map((wanted) => {
    const now = onDisk.find(({ id }) => id === wanted.id);
    const was = written.find(({ id }) => id === wanted.id);
    return now === undefined || now.durationMs === was?.durationMs
      ? wanted
      : { ...wanted, durationMs: now.durationMs };
  });

export function fakeGodot({
  target = {
    status: "ready",
    root: "/games/ormanci/game",
    deliveryFolder: "/games/ormanci/game/art",
    resFolder: "res://art",
    godotVersion: "4.5",
    tested: true,
  },
  nearestFilter = true,
  scenes = { names: [], complete: true },
  revisions = [walkWithoutF5, walkWithF5],
  now = () => new Date(),
}: FakeGodotOptions = {}) {
  let saved = target;
  let deliveries: GodotClipDelivery[] = [];
  /** The delivery whose content each file holds. */
  let onDisk: Record<Part, string | null> = { picture: null, animation: null };
  /** What an open delivery finds, when it isn't what the steps left. */
  let found: Partial<Record<Part, GodotClipOpenFile>> = {};
  /** Goes up with every change to the files. */
  let seen = 0;
  /** Files of an earlier, returned delivery hold its names. */
  let taken = false;
  let edited: Pick<Kept, Part> & { timing: GodotClipFrame[] | null } = {
    picture: "same",
    animation: "same",
    timing: null,
  };
  const failures = new Map<Part, GodotClipError>();
  const refusals = new Map<string, string>();
  /** What the screen asked for, in order. */
  const calls: string[] = [];

  const known = (id: string) => {
    const delivery = deliveries.find(({ deliveryId }) => deliveryId === id);
    if (delivery === undefined) {
      throw new ORPCError("DELIVERY_UNAVAILABLE");
    }
    return delivery;
  };
  const put = (delivery: GodotClipDelivery) => {
    deliveries = deliveries.map((other) =>
      other.deliveryId === delivery.deliveryId ? delivery : other
    );
    return delivery;
  };
  const answer = (name: string) => {
    calls.push(name);
    const refusal = refusals.get(name);
    if (refusal !== undefined) {
      throw new ORPCError(refusal);
    }
  };
  const contentOf = (id: string) => {
    const clip = revisions.find(({ revision }) => revision.revisionId === id);
    if (clip === undefined) {
      throw new ORPCError("CLIP_UNAVAILABLE");
    }
    return clip;
  };
  const isEdited = () => parts.some((part) => edited[part] !== "same");

  const diskOf = (clip: GodotClipContent): GodotClipView["disk"] => {
    const open = deliveries.find(({ status }) => status === "open");
    if (open !== undefined) {
      const reads = (part: Part) =>
        found[part] ??
        (open[part].before === "same" || open[part].state === "written"
          ? "after"
          : "before");
      return {
        kind: "open",
        deliveryId: open.deliveryId,
        picture: reads("picture"),
        animation: reads("animation"),
      };
    }
    const { picture: deliveryId } = onDisk;
    if (deliveryId === null) {
      return { kind: "new" };
    }
    const { frames, revision } = known(deliveryId).clip;
    const approved = contentOf(revision.revisionId).frames;
    if (!isEdited()) {
      const kept = keep(clip.frames, approved, frames);
      const loses = !sameFrames(kept, clip.frames);
      return {
        kind: "delivered",
        deliveryId,
        timing: loses
          ? { onDisk: frames, kept, keptChanges: !sameFrames(kept, frames) }
          : null,
      };
    }
    const { timing } = edited;
    return {
      kind: "edited",
      deliveryId,
      picture: edited.picture,
      animation: edited.animation,
      timing: timing && {
        onDisk: timing,
        kept: keep(clip.frames, approved, timing),
        keptChanges: true,
      },
    };
  };

  const beforeOf = (part: Part, clip: GodotClipContent) => {
    const { [part]: id } = onDisk;
    if (id === null || edited[part] === "missing") {
      return "nothing";
    }
    if (edited[part] === "edited") {
      return "edited";
    }
    const { clip: was } = known(id);
    const same =
      part === "picture"
        ? samePicture(was, clip)
        : samePicture(was, clip) && sameFrames(was.frames, clip.frames);
    return same ? "same" : "delivered";
  };

  const view = (revisionId: string): GodotClipView => {
    const clip = contentOf(revisionId);
    const stem = taken ? "warden_walk_a08" : "warden_walk";
    return {
      assetId: clipIds.assetId,
      name: "Walk",
      target: {
        resFolder: "res://art",
        nearestFilter,
      },
      picture: { ...file(`${stem}.png`), before: beforeOf("picture", clip) },
      animation: {
        ...file(`${stem}.tres`),
        before: beforeOf("animation", clip),
      },
      seen: `seen-${seen}`,
      clip,
      disk: diskOf(clip),
      deliveries,
      scenes,
    };
  };

  const start = ({
    revisionId,
    replaces,
    timing,
    seen: looked,
  }: StartGodotClipInput) => {
    const current = view(revisionId);
    const { disk, clip, picture, animation } = current;
    const last = disk.kind === "new" ? null : disk.deliveryId;
    if (disk.kind === "open" || last !== replaces || current.seen !== looked) {
      throw new ORPCError("DELIVERY_CHANGED");
    }
    const at = now().toISOString();
    const delivery: GodotClipDelivery = {
      deliveryId: deliveryIds[deliveries.length] ?? deliveryIds[0],
      status: "open",
      startedAt: at,
      updatedAt: at,
      clip:
        timing === "godot" && disk.kind !== "new" && disk.timing
          ? { ...clip, frames: disk.timing.kept }
          : clip,
      timing,
      replaces,
      resFolder: "res://art",
      picture: { ...picture, state: "waiting" },
      animation: { ...animation, state: "waiting" },
      failure: null,
      check: null,
    };
    deliveries = [delivery, ...deliveries];
    found = {};
    return delivery;
  };

  const advance = (deliveryId: string) => {
    const delivery = known(deliveryId);
    const part = parts.find((each) => delivery[each].state === "waiting");
    if (delivery.status !== "open" || part === undefined) {
      throw new ORPCError("DELIVERY_CHANGED");
    }
    const updatedAt = now().toISOString();
    const failure = failures.get(part) ?? null;
    if (failure !== null) {
      return put({ ...delivery, updatedAt, failure });
    }
    seen += 1;
    onDisk = { ...onDisk, [part]: deliveryId };
    edited = { ...edited, [part]: "same" };
    return put({
      ...delivery,
      updatedAt,
      failure,
      [part]: { ...delivery[part], state: "written" },
      status: part === "animation" ? "delivered" : "open",
    });
  };

  const giveBack = (deliveryId: string) => {
    const delivery = known(deliveryId);
    if (delivery.status !== "open") {
      throw new ORPCError("DELIVERY_CHANGED");
    }
    onDisk = { picture: delivery.replaces, animation: delivery.replaces };
    const back = (part: Part) => {
      const { [part]: finds } = found;
      if (finds === "other" || finds === "missing") {
        edited = {
          ...edited,
          [part]: finds === "other" ? "edited" : "missing",
        };
        taken ||= delivery.replaces === null;
        return { ...delivery[part], state: "left" as const };
      }
      const written =
        delivery[part].before !== "same" &&
        (delivery[part].state === "written" ||
          finds === "after" ||
          finds === "misread");
      return {
        ...delivery[part],
        state: written ? ("restored" as const) : ("untouched" as const),
      };
    };
    return put({
      ...delivery,
      status: "returned",
      updatedAt: now().toISOString(),
      failure: null,
      picture: back("picture"),
      animation: back("animation"),
    });
  };

  const check = (deliveryId: string, results: GodotClipCheckResults) =>
    put({
      ...known(deliveryId),
      check: {
        recordedAt: now().toISOString(),
        godotVersion: saved.status === "ready" ? saved.godotVersion : null,
        results,
      },
    });

  return {
    calls,
    deliveries: () => deliveries,
    /** Delivers a Revision as an earlier visit would have. `files` stops it
     * after that many. */
    deliver: (
      clip: GodotClipContent,
      files = 2,
      timing: StartGodotClipInput["timing"] = "clip"
    ) => {
      const { revisionId } = clip.revision;
      const { deliveryId } = start({
        projectId: clipIds.jobId,
        assetId: clipIds.assetId,
        revisionId,
        replaces: onDisk.picture,
        seen: view(revisionId).seen,
        timing,
      });
      for (let step = 0; step < files; step += 1) {
        advance(deliveryId);
      }
      return deliveryId;
    },
    contentOf,
    giveBack,
    check,
    /** Changes the files the way Godot or a person would. */
    edit: (change: Partial<typeof edited>) => {
      seen += 1;
      edited = { ...edited, ...change };
    },
    /** What the core finds at the paths of the open delivery. */
    find: (files: typeof found) => {
      found = files;
    },
    /** Makes writing one file fail, or work again. */
    failWrite: (part: Part, failure?: GodotClipError) => {
      if (failure === undefined) {
        failures.delete(part);
      } else {
        failures.set(part, failure);
      }
    },
    /** Makes the core turn a call down, or answer again. */
    refuse: (call: string, error?: string) => {
      if (error === undefined) {
        refusals.delete(call);
      } else {
        refusals.set(call, error);
      }
    },
    setTarget: (next: GodotTarget) => {
      saved = next;
    },
    handlers: {
      godotTarget: () => saved,
      godotClip: ({ revisionId }: GodotClipInput) => {
        answer("godotClip");
        return view(revisionId);
      },
      startGodotClip: (input: StartGodotClipInput) => {
        answer("startGodotClip");
        return start(input);
      },
      advanceGodotClip: ({ deliveryId }: GodotDeliveryInput) => {
        answer("advanceGodotClip");
        return advance(deliveryId);
      },
      returnGodotClip: ({ deliveryId }: GodotDeliveryInput) => {
        answer("returnGodotClip");
        return giveBack(deliveryId);
      },
      recordGodotCheck: ({ deliveryId, results }: RecordGodotCheckInput) => {
        answer("recordGodotCheck");
        return check(deliveryId, results);
      },
    },
  };
}
export type FakeGodot = ReturnType<typeof fakeGodot>;
