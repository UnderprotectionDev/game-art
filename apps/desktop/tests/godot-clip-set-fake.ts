// A small stateful core for the delivery of a character's directions. It keeps
// what each file holds and answers like the Rust core; the core's own tests
// own the exact rules.
import type {
  Facing,
  GodotClipCheckResults,
  GodotClipError,
  GodotClipOpenFile,
  GodotClipSetDelivery,
  GodotClipSetFile,
  GodotClipSetFrame,
  GodotClipSetInput,
  GodotClipSetView,
  GodotDeliveryInput,
  GodotDirectionClip,
  GodotDirectionPlan,
  GodotTarget,
  RecordGodotCheckInput,
  SpriteSheet,
  StartGodotClipSetInput,
} from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";

import { deliveryIds, sheetOf, walkWithF5 } from "./godot-clip-fake";

export const characterAssetId = "a0080000-0000-4000-8000-000000000000";
const folder = "res://art/warden";
const ring: readonly Facing[] = ["n", "ne", "e", "se", "s", "sw", "w", "nw"];
const straight: readonly Facing[] = ["n", "e", "s", "w"];

const digits = (facing: Facing) => String(ring.indexOf(facing) + 1);

const setFrame = (
  id: number,
  durationMs = 80,
  more: Partial<GodotClipSetFrame> = {}
): GodotClipSetFrame => ({
  id,
  durationMs,
  rootOffset: 0,
  repeats: null,
  ...more,
});

const clipOfFrames = (
  facing: Facing,
  action: string,
  number: number,
  frames: readonly GodotClipSetFrame[],
  rest: Pick<GodotDirectionClip, "cell" | "pivot" | "plays">
): GodotDirectionClip => ({
  facing,
  animation: `${action}_${facing}`,
  assetId: `a01${digits(facing)}0000-0000-4000-8000-000000000000`,
  revision: {
    revisionId: `b0${number}${digits(facing)}0000-0000-4000-8000-000000000000`,
    number,
  },
  frames: [...frames],
  lengthMs: frames.reduce((sum, { durationMs }) => sum + durationMs, 0),
  hidden: [],
  hardEdges: true,
  ...rest,
});

/** One of Paper's walks: 7 frames in 720 ms, or 8 in 800 ms. */
export const walkOf = (facing: Facing, number = 1, frames = 7) =>
  clipOfFrames(
    facing,
    "walk",
    number,
    Array.from({ length: frames }, (_, index) =>
      setFrame(index + 1, index === 0 || index === 4 ? 160 : 80)
    ),
    {
      plays: "loop",
      cell: { width: 96, height: 96 },
      pivot: { x: 48, y: 90 },
    }
  );
export const walks = ring.map((facing) => walkOf(facing));

/** The app's usual walk: eight frames that hold four drawings. */
export const heldWalks = ring.map((facing) => ({
  ...walkOf(facing, 1, 8),
  frames: Array.from({ length: 8 }, (_, index) =>
    setFrame(index + 1, 80, index % 2 === 0 ? {} : { repeats: index })
  ),
  lengthMs: 640,
}));

/** Paper's jump: F1 opens and closes it, and F3 is 18 px up. */
export const jumps = ring.map((facing) =>
  clipOfFrames(
    facing,
    "jump",
    1,
    [
      setFrame(1, 90),
      setFrame(2, 110),
      setFrame(3, 160, { rootOffset: 18 }),
      setFrame(4, 110),
      setFrame(5, 90, { repeats: 1 }),
    ],
    {
      plays: "once",
      cell: { width: 64, height: 64 },
      pivot: { x: 32, y: 60 },
    }
  )
);

/** The sprite sheet of a direction, as its clip was approved. */
export function directionSheet(clip: GodotDirectionClip): SpriteSheet {
  const sheet = sheetOf(walkWithF5);
  const [shown] = sheet.track.frames;
  if (shown === undefined) {
    throw new Error("The fake sheet holds frames");
  }
  return {
    ...sheet,
    assetId: clip.assetId,
    revisions: [clip.revision],
    width: clip.cell.width * clip.frames.length,
    height: clip.cell.height,
    track: {
      ...sheet.track,
      revision: clip.revision,
      canvas: clip.cell,
      root: clip.pivot,
      plays: clip.plays,
      frames: clip.frames.map(({ id, durationMs }) => ({
        ...shown,
        id,
        durationMs,
        hidden: false,
        position: { x: 0, y: 0 },
      })),
    },
  };
}

export interface FakeSetOptions {
  action?: string;
  character?: string;
  /** What is approved at first. */
  clips?: readonly GodotDirectionClip[];
  target?: GodotTarget;
  folderExists?: boolean;
  scenes?: GodotClipSetView["scenes"];
  /** The time of the core's next answer. */
  now?: () => Date;
}

type Files = Map<string, "edited" | "missing">;

const pictureName = ({ animation }: { animation: string }) =>
  `${animation}.png`;

const pictureOf = ({ cell, frames }: GodotDirectionClip) => {
  const poses = frames.filter(({ repeats }) => repeats === null).length;
  return {
    width: cell.width * poses,
    height: cell.height,
    cells: frames.length,
    poses,
  };
};

const timesOf = ({ frames }: Pick<GodotDirectionClip, "frames">) =>
  frames.map(({ id, durationMs }) => `${id}:${durationMs}`).join(" ");

const retime = (
  clip: GodotDirectionClip,
  frames: readonly GodotClipSetFrame[]
): GodotDirectionClip => ({
  ...clip,
  frames: [...frames],
  lengthMs: frames.reduce((sum, { durationMs }) => sum + durationMs, 0),
});

const waiting = ({ files }: GodotClipSetDelivery) =>
  files.find(({ state, facing }) => state === "waiting" && facing !== null) ??
  files.find(({ state }) => state === "waiting");

const contentText = (clip: GodotDirectionClip | null) =>
  clip && `${clip.revision.revisionId} ${timesOf(clip)}`;

export function fakeGodotSet({
  action = "Walk",
  character = "Warden",
  clips = walks,
  target = {
    status: "ready",
    root: "/games/ormanci/game",
    deliveryFolder: "/games/ormanci/game/art",
    resFolder: "res://art",
    godotVersion: "4.8",
    tested: true,
  },
  folderExists = false,
  scenes = { names: [], complete: true },
  now = () => new Date(),
}: FakeSetOptions = {}) {
  const approved = new Map(clips.map((clip) => [clip.facing, clip]));
  /** Every Revision, by its ID. */
  const revisions = new Map(
    clips.map((clip) => [clip.revision.revisionId, clip])
  );
  const resourceName = `${character.toLowerCase()}_${action.toLowerCase()}.tres`;
  let deliveries: GodotClipSetDelivery[] = [];
  /** What the files hold, by direction. */
  let onDisk = new Map<Facing, GodotDirectionClip>();
  /** What they held before the open delivery. */
  let kept = onDisk;
  let lastId: string | null = null;
  /** Files that aren't the ones we wrote. */
  const changed: Files = new Map();
  /** Directions edited beyond their timing, in a way the core can't keep. */
  const broken = new Set<Facing>();
  /** The same, in a way it carries over. */
  const reworked = new Set<Facing>();
  /** Directions deleted from the SpriteFrames. */
  const deleted = new Set<Facing>();
  let found = new Map<string, GodotClipOpenFile>();
  const failures = new Map<string, GodotClipError>();
  const refusals = new Map<string, string>();
  let seen = 0;
  const calls: string[] = [];
  const asked: GodotClipSetInput[] = [];
  const started: StartGodotClipSetInput[] = [];

  const answer = (name: string) => {
    calls.push(name);
    const refusal = refusals.get(name);
    if (refusal !== undefined) {
      throw new ORPCError(refusal);
    }
  };
  const known = (id: string) => {
    const delivery = deliveries.find(({ deliveryId }) => deliveryId === id);
    if (delivery === undefined) {
      throw new ORPCError("DELIVERY_UNAVAILABLE");
    }
    return delivery;
  };
  const put = (delivery: GodotClipSetDelivery) => {
    deliveries = deliveries.map((other) =>
      other.deliveryId === delivery.deliveryId ? delivery : other
    );
    return delivery;
  };
  const wasRetimed = (clip: GodotDirectionClip) => {
    const own = revisions.get(clip.revision.revisionId);
    return own !== undefined && timesOf(own) !== timesOf(clip);
  };
  const keepTiming = (next: GodotDirectionClip, was: GodotDirectionClip) => {
    const own = revisions.get(was.revision.revisionId) ?? was;
    return retime(
      next,
      next.frames.map((frame) => {
        const there = was.frames.find(({ id }) => id === frame.id);
        const wrote = own.frames.find(({ id }) => id === frame.id);
        return there === undefined || there.durationMs === wrote?.durationMs
          ? frame
          : { ...frame, durationMs: there.durationMs };
      })
    );
  };
  const animationOf = (facing: Facing) => `${action.toLowerCase()}_${facing}`;

  const stateOf = (
    facing: Facing,
    file: "edited" | "missing" | undefined
  ): GodotDirectionPlan["onDisk"] => {
    if (deleted.has(facing)) {
      return "missing";
    }
    if (!onDisk.has(facing)) {
      return null;
    }
    return broken.has(facing) || reworked.has(facing)
      ? "edited"
      : (file ?? "same");
  };

  const planOf = (
    facing: Facing,
    { facings, timing }: Pick<GodotClipSetInput, "facings" | "timing">
  ): GodotDirectionPlan => {
    const current = approved.get(facing);
    const was = onDisk.get(facing) ?? null;
    const animation = animationOf(facing);
    const file = changed.get(`${animation}.png`);
    let change: GodotDirectionPlan["change"] = { kind: "missing" };
    if (current !== undefined) {
      if (was === null) {
        change = { kind: "new", to: current.revision };
      } else if (was.revision.revisionId === current.revision.revisionId) {
        change = { kind: "same", revision: current.revision };
      } else {
        change = {
          kind: "changed",
          from: was.revision,
          to: current.revision,
        };
      }
    }
    const selected =
      current !== undefined &&
      (facings?.includes(facing) ??
        (!deleted.has(facing) &&
          (change.kind !== "same" || file === "missing")));
    const timingEdited = was !== null && wasRetimed(was);
    let after = deleted.has(facing) ? null : was;
    if (selected && current !== undefined) {
      after =
        timing === "godot" && was !== null && timingEdited
          ? keepTiming(current, was)
          : current;
    }
    return {
      facing,
      animation,
      change,
      selected,
      onDisk: stateOf(facing, file),
      timingEdited,
      losesEdit: broken.has(facing) || (selected && reworked.has(facing)),
      before: was,
      after,
    };
  };

  const resourceBefore = (plans: readonly GodotDirectionPlan[]) => {
    const state = changed.get(resourceName);
    if (onDisk.size === 0 || state === "missing") {
      return "nothing";
    }
    if (state === "edited") {
      return "edited";
    }
    return plans.every(
      ({ before, after }) => contentText(before) === contentText(after)
    )
      ? "same"
      : "delivered";
  };

  const view = (
    input: Pick<GodotClipSetInput, "facings" | "timing">
  ): GodotClipSetView => {
    const plans = ring.map((facing) => planOf(facing, input));
    const resource = resourceBefore(plans);
    const pictures = plans.flatMap((plan): GodotClipSetFile[] => {
      const { before, selected, facing } = plan;
      const after = plan.after ?? before;
      if (after === null) {
        return [];
      }
      const name = pictureName(after);
      const file = changed.get(name);
      const right =
        file === undefined &&
        before?.revision.revisionId === after.revision.revisionId;
      let state: GodotClipSetFile["before"] =
        right && selected ? "same" : "delivered";
      if (before === null || file === "missing") {
        state = "nothing";
      } else if (file === "edited") {
        state = "edited";
      }
      let change: GodotClipSetFile["change"] = "leftAlone";
      if (selected && !right) {
        change = state === "nothing" ? "new" : "changes";
      }
      return [
        {
          name,
          resPath: `${folder}/${name}`,
          facing,
          picture: pictureOf(after),
          before: state,
          change,
        },
      ];
    });
    const written = pictures.filter(({ change }) => change !== "leftAlone");
    const alone = pictures.filter(({ change }) => change === "leftAlone");
    let change: GodotClipSetFile["change"] = "changes";
    if (resource === "nothing") {
      change = "new";
    } else if (resource === "same") {
      change = "leftAlone";
    }
    const tres: GodotClipSetFile = {
      name: resourceName,
      resPath: `${folder}/${resourceName}`,
      facing: null,
      picture: null,
      before: resource,
      change,
    };
    const open = deliveries.find(({ status }) => status === "open");
    let disk: GodotClipSetView["disk"] = { kind: "new" };
    if (open !== undefined) {
      disk = {
        kind: "open",
        deliveryId: open.deliveryId,
        files: open.files.map(({ name, state, before }) => ({
          name,
          now:
            found.get(name) ??
            (state === "written" || before === "same" ? "after" : "before"),
        })),
      };
    } else if (lastId !== null) {
      disk = {
        kind: changed.size > 0 ? "edited" : "delivered",
        deliveryId: lastId,
      };
    }
    const [first = walks[0]] = plans.flatMap(({ after }) => after ?? []);
    if (first === undefined) {
      throw new Error("A set holds a clip");
    }
    return {
      characterAssetId,
      characterName: character,
      action,
      target: {
        resFolder: target.status === "ready" ? target.resFolder : "res://",
        nearestFilter: true,
      },
      folder: {
        name: character.toLowerCase(),
        resPath: folder,
        exists: folderExists || onDisk.size > 0,
      },
      files:
        change === "new"
          ? [tres, ...written, ...alone]
          : [...written, tres, ...alone],
      seen: `seen-${seen}-${plans
        .filter(({ selected }) => selected)
        .map(({ facing }) => facing)
        .join("-")}`,
      cell: first.cell,
      pivot: first.pivot,
      directions: plans,
      disk,
      deliveries,
      scenes,
    };
  };

  const start = (
    input: Omit<
      StartGodotClipSetInput,
      "projectId" | "characterAssetId" | "action"
    >
  ) => {
    const current = view(input);
    const { disk, directions } = current;
    const last = disk.kind === "new" ? null : disk.deliveryId;
    if (
      disk.kind === "open" ||
      last !== input.replaces ||
      current.seen !== input.seen ||
      input.facings.length === 0
    ) {
      throw new ORPCError("DELIVERY_CHANGED");
    }
    if (directions.some((plan) => plan.losesEdit && !plan.selected)) {
      throw new ORPCError("FILES_CHANGED");
    }
    const at = now().toISOString();
    const delivery: GodotClipSetDelivery = {
      deliveryId: deliveryIds[deliveries.length] ?? deliveryIds[0],
      status: "open",
      startedAt: at,
      updatedAt: at,
      characterAssetId,
      action,
      facings: input.facings,
      timing: input.timing,
      cell: current.cell,
      pivot: current.pivot,
      directions: directions.flatMap(({ after }) => after ?? []),
      replaces: last,
      resFolder: folder,
      files: current.files
        .filter(
          ({ facing }) => facing === null || input.facings.includes(facing)
        )
        .map(({ change, ...file }) => ({
          ...file,
          before: change === "leftAlone" ? "same" : file.before,
          state: "waiting",
        })),
      failure: null,
      check: null,
    };
    deliveries = [delivery, ...deliveries];
    kept = onDisk;
    found = new Map();
    return delivery;
  };

  const advance = (deliveryId: string) => {
    const delivery = known(deliveryId);
    const next = waiting(delivery);
    if (delivery.status !== "open" || next === undefined) {
      throw new ORPCError("DELIVERY_CHANGED");
    }
    const updatedAt = now().toISOString();
    const failure = failures.get(next.name) ?? null;
    if (failure !== null) {
      return put({ ...delivery, updatedAt, failure });
    }
    seen += 1;
    changed.delete(next.name);
    const last = next.facing === null;
    if (last) {
      onDisk = new Map(delivery.directions.map((clip) => [clip.facing, clip]));
      lastId = deliveryId;
      broken.clear();
      for (const facing of delivery.facings) {
        reworked.delete(facing);
        deleted.delete(facing);
      }
    }
    return put({
      ...delivery,
      updatedAt,
      failure,
      status: last ? "delivered" : "open",
      files: delivery.files.map((file) =>
        file === next ? { ...file, state: "written" } : file
      ),
    });
  };

  const giveBack = (deliveryId: string) => {
    const delivery = known(deliveryId);
    if (delivery.status !== "open") {
      throw new ORPCError("DELIVERY_CHANGED");
    }
    onDisk = kept;
    return put({
      ...delivery,
      status: "returned",
      updatedAt: now().toISOString(),
      failure: null,
      files: delivery.files.map((file) => {
        const finds = found.get(file.name);
        if (finds === "other" || finds === "missing") {
          changed.set(file.name, finds === "other" ? "edited" : "missing");
          return { ...file, state: "left" };
        }
        const written =
          file.before !== "same" &&
          (file.state === "written" ||
            finds === "after" ||
            finds === "misread");
        return { ...file, state: written ? "restored" : "untouched" };
      }),
    });
  };

  const check = (deliveryId: string, results: GodotClipCheckResults) =>
    put({
      ...known(deliveryId),
      check: {
        recordedAt: now().toISOString(),
        godotVersion: target.status === "ready" ? target.godotVersion : null,
        results,
      },
    });

  return {
    calls,
    asked,
    started,
    resourceName,
    deliveries: () => deliveries,
    revisionOf: (revisionId: string) => {
      const clip = revisions.get(revisionId);
      if (clip === undefined) {
        throw new ORPCError("CLIP_UNAVAILABLE");
      }
      return clip;
    },
    /** Approves a clip in the app. */
    approve: (clip: GodotDirectionClip) => {
      seen += 1;
      approved.set(clip.facing, clip);
      revisions.set(clip.revision.revisionId, clip);
    },
    /** Delivers as an earlier visit would have. `files` stops it after that
     * many. */
    deliver: (
      facings: readonly Facing[] | null = null,
      files = 9,
      timing: GodotClipSetInput["timing"] = "clip"
    ) => {
      const now_ = view({ facings: facings && [...facings], timing });
      const { deliveryId } = start({
        facings: now_.directions
          .filter(({ selected }) => selected)
          .map(({ facing }) => facing),
        timing,
        replaces: lastId,
        seen: now_.seen,
      });
      for (
        let step = 0;
        step < files && known(deliveryId).status === "open";
        step += 1
      ) {
        advance(deliveryId);
      }
      return deliveryId;
    },
    giveBack,
    check,
    /** Someone changed a file outside the app. */
    edit: (name: string, state: "edited" | "missing") => {
      seen += 1;
      changed.set(name, state);
    },
    /** Someone gave a direction other durations in Godot. */
    retime: (facing: Facing, durations: Readonly<Record<number, number>>) => {
      const clip = onDisk.get(facing);
      if (clip === undefined) {
        throw new Error("Only a delivered direction can be edited");
      }
      seen += 1;
      changed.set(resourceName, "edited");
      onDisk = new Map(onDisk).set(
        facing,
        retime(
          clip,
          clip.frames.map((frame) => ({
            ...frame,
            durationMs: durations[frame.id] ?? frame.durationMs,
          }))
        )
      );
    },
    /** Someone changed more than the timing of a direction. An edit that isn't
     * `kept` can't be carried over. */
    rework: (facing: Facing, { kept: keeps = false } = {}) => {
      seen += 1;
      changed.set(resourceName, "edited");
      (keeps ? reworked : broken).add(facing);
    },
    /** Someone deleted the animation of a direction. */
    remove: (facing: Facing) => {
      seen += 1;
      changed.set(resourceName, "edited");
      deleted.add(facing);
    },
    find: (files: Readonly<Record<string, GodotClipOpenFile>>) => {
      found = new Map(Object.entries(files));
    },
    failWrite: (name: string, failure?: GodotClipError) => {
      if (failure === undefined) {
        failures.delete(name);
      } else {
        failures.set(name, failure);
      }
    },
    refuse: (call: string, error?: string) => {
      if (error === undefined) {
        refusals.delete(call);
      } else {
        refusals.set(call, error);
      }
    },
    handlers: {
      godotTarget: () => target,
      godotClipSet: (input: GodotClipSetInput) => {
        answer("godotClipSet");
        asked.push(input);
        return view(input);
      },
      startGodotClipSet: (input: StartGodotClipSetInput) => {
        answer("startGodotClipSet");
        started.push(input);
        return start(input);
      },
      advanceGodotClipSet: ({ deliveryId }: GodotDeliveryInput) => {
        answer("advanceGodotClipSet");
        return advance(deliveryId);
      },
      returnGodotClipSet: ({ deliveryId }: GodotDeliveryInput) => {
        answer("returnGodotClipSet");
        return giveBack(deliveryId);
      },
      recordGodotClipSetCheck: ({
        deliveryId,
        results,
      }: RecordGodotCheckInput) => {
        answer("recordGodotClipSetCheck");
        return check(deliveryId, results);
      },
    },
  };
}
export type FakeGodotSet = ReturnType<typeof fakeGodotSet>;
export const straightWalks = straight.map((facing) => walkOf(facing));
