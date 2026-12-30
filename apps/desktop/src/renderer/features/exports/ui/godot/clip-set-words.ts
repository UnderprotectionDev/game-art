import type {
  Facing,
  GodotClipCheckPoint,
  GodotClipSetView,
  GodotDirectionClip,
  GodotDirectionPlan,
} from "@gameartcraft/contracts";

import { joinLabels } from "../../../animations/store/join-labels";
import { plural } from "../../../characters/ui/clips/clip-direction";
import { straightFacings } from "../../../characters/ui/views/view-words";
import { shortId } from "../../../editor/ui/workspace/editor-env";
import { checkRows } from "./clip-words";
import type {
  ClipSetContent,
  Content,
  ContentWords,
  NextFile,
} from "./delivery-kind";
import { count, revisionName } from "./delivery-words";

export function clipSetOf(content: Content): ClipSetContent {
  if (!("facings" in content)) {
    throw new Error("A direction delivery holds a clip set");
  }
  return content;
}

/** "walk" or "walks", as a sentence speaks of the action's clips. */
export function actionWord(action: string, many: number) {
  const word = action.toLowerCase();
  return many === 1 ? word : plural(word);
}

/** "8 walks" */
export const actionCount = (action: string, many: number) =>
  `${many} ${actionWord(action, many)}`;

/** The clips a delivery renews. */
export const renewed = ({ directions, facings }: ClipSetContent) =>
  directions.filter(({ facing }) => facings.includes(facing));

const capitalized = (word: string) =>
  `${word.charAt(0).toUpperCase()}${word.slice(1)}`;

/** "Warden Walks" or "Warden Walk NW" */
export function clipSetName(set: ClipSetContent) {
  const { character, action, facings } = set;
  const many = facings.length === 0 ? set.directions.length : facings.length;
  const [facing] = facings;
  return facings.length === 1
    ? `${character} ${action} ${facing.toUpperCase()}`
    : `${character} ${capitalized(actionWord(action, many))}`;
}

/** "A-15/R2" */
export const clipSource = (
  clip: Pick<GodotDirectionClip, "assetId" | "revision">
) => `${shortId("A", clip.assetId)}/${revisionName(clip)}`;

/** "8 approved clips" or "A-15/R2" */
export function clipSetSource(set: ClipSetContent) {
  const clips = renewed(set);
  return clips.length === 1
    ? clipSource(clips[0])
    : count(clips.length || set.directions.length, "approved clip");
}

export const animationNames = (
  clips: readonly Pick<GodotDirectionClip, "animation">[]
) => joinLabels(clips.map(({ animation }) => animation));

/** Drawings in the picture. A repeated one is in it once. */
export const posesOf = ({ frames }: Pick<GodotDirectionClip, "frames">) =>
  frames.filter(({ repeats }) => repeats === null).length;

const pictureSize = (clip: GodotDirectionClip) =>
  `${clip.cell.width * posesOf(clip)} × ${clip.cell.height}`;

/** "7 cells", or "4 poses" when the animation plays one of them again. */
export const cellsText = (clip: GodotDirectionClip) =>
  posesOf(clip) === clip.frames.length
    ? count(clip.frames.length, "cell")
    : count(posesOf(clip), "pose");

const pictureText = (clip: GodotDirectionClip) =>
  `${pictureSize(clip)} · ${cellsText(clip)}`;

export const framesText = ({ animation, frames }: GodotDirectionClip) =>
  `${animation} ${count(frames.length, "frame")}`;

/** The value all share, if they do. */
export function shared<Item, Value extends string | number>(
  items: readonly Item[],
  valueOf: (item: Item) => Value
): Value | undefined {
  const [first, ...others] = new Set(items.map(valueOf));
  return others.length === 0 ? first : undefined;
}

const range = (values: readonly number[]) =>
  `${Math.min(...values)} to ${Math.max(...values)}`;

/** "7 each · 720 ms", or both ranges when the clips differ. */
export function rhythmText(clips: readonly GodotDirectionClip[]) {
  const frames = shared(clips, (clip) => clip.frames.length);
  const length = shared(clips, (clip) => clip.lengthMs);
  return [
    frames === undefined
      ? range(clips.map((clip) => clip.frames.length))
      : `${frames}${clips.length === 1 ? "" : " each"}`,
    `${length ?? range(clips.map((clip) => clip.lengthMs))} ms`,
  ].join(" · ");
}

/** How far the highest frame stands above the ground line. */
export const liftOf = ({ frames }: Pick<GodotDirectionClip, "frames">) =>
  Math.max(0, ...frames.map(({ rootOffset }) => rootOffset));

/** The clip a set shows first: the side view, as long as there is one. */
export const firstShown = (clips: readonly GodotDirectionClip[]) =>
  clips.find(({ facing }) => facing === "e") ?? clips[0];

/** "walk_n … walk_nw" */
function nameRange(clips: readonly GodotDirectionClip[]) {
  const [first] = clips;
  return clips.length < 3
    ? clips.map(({ animation }) => animation).join(", ")
    : `${first.animation} … ${clips.at(-1)?.animation}`;
}

/** The SpriteFrames, before there is one. */
function newResourceText({ directions }: ClipSetContent) {
  const cells = shared(directions, ({ frames }) => frames.length);
  const repeats = directions.some(
    (clip) => posesOf(clip) !== clip.frames.length
  );
  return `SpriteFrames · ${nameRange(directions)}${repeats && cells !== undefined ? ` · ${count(cells, "cell")}` : ""}`;
}

/** What each point of the check should look like. */
function setChecks(
  set: ClipSetContent
): readonly { point: GodotClipCheckPoint; name: string; expected: string }[] {
  const clips = renewed(set);
  if (clips.length === 0) {
    return [];
  }
  if (clips.length === 1) {
    return checkRows(clips[0]);
  }
  const frames = shared(clips, (clip) => clip.frames.length);
  const length = shared(clips, (clip) => clip.lengthMs);
  const each = `in each ${actionWord(set.action, 1)}`;
  return checkRows(clips[0]).map(({ point, name, expected }) => {
    if (point === "order") {
      return {
        point,
        name,
        expected:
          frames === undefined
            ? `As approved ${each}`
            : `${count(frames, "frame")} ${each}`,
      };
    }
    return {
      point,
      name,
      expected:
        point === "timing"
          ? `${length === undefined ? "As approved" : `${length} ms`} ${each}`
          : expected,
    };
  });
}

/** "7 other walk PNGs" */
export const othersName = (action: string, many: number) =>
  `${many} other ${actionWord(action, 1)} ${many === 1 ? "PNG" : "PNGs"}`;

/** The part of a set that has the directions `asked` renews. */
function partOf(set: ClipSetContent, { facings }: ClipSetContent) {
  const part = set.directions
    .map(({ facing }) => facing)
    .filter((facing) => facings.includes(facing));
  return part.length === 0 ? set : { ...set, facings: part };
}

export function clipSetWords(content: Content, asked?: Content): ContentWords {
  const set =
    asked === undefined
      ? clipSetOf(content)
      : partOf(clipSetOf(content), clipSetOf(asked));
  const clips = renewed(set);
  const [only] = clips;
  const clipOf = ({ facing }: NextFile) =>
    set.directions.find((clip) => clip.facing === facing);
  const resource =
    clips.length === 1
      ? framesText(only)
      : actionCount(set.action, clips.length);
  return {
    // A direction that the delivery adds isn't in the one before it.
    picture: (file) => {
      const clip = clipOf(file);
      return clip === undefined ? "Nothing" : pictureText(clip);
    },
    pictureRead: (file) => {
      const clip = clipOf(file);
      return clip === undefined
        ? "Nothing"
        : `${pictureSize(clip)} · same pixels as ${revisionName(clip)}`;
    },
    resource,
    resourceNew:
      clips.length < set.directions.length ? resource : newResourceText(set),
    resourceRead: `${count(set.directions.length, "name")} · all pictures found`,
    history:
      clips.length === 1
        ? only.animation
        : actionCount(set.action, clips.length),
    replaced: (before) => {
      const had = clipSetOf(before).directions.filter(({ facing }) =>
        set.facings.includes(facing)
      );
      if (had.length === 0) {
        return "SpriteFrames is";
      }
      return had.length === 1
        ? `${had[0].animation} is`
        : `${actionCount(set.action, had.length)} are`;
    },
    mismatch:
      clips.length === 1
        ? `${only.animation} would look wrong`
        : `the new ${actionWord(set.action, 2)} would look wrong`,
    checks: setChecks(set),
  };
}

/** Deleted from the SpriteFrames in Godot. It stays deleted until the user
 * picks it. */
export const isDeleted = ({ onDisk, after }: GodotDirectionPlan) =>
  onDisk === "missing" && after === null;

/** The approved Revision of a direction that isn't in the Godot project. One
 * that was deleted there isn't meant to be. */
export function newerRevision(plan: GodotDirectionPlan) {
  const { change } = plan;
  return !isDeleted(plan) &&
    (change.kind === "new" || change.kind === "changed")
    ? change.to
    : null;
}

/** The directions this game has. A set without any diagonal has four. */
export function expectedDirections({ directions }: GodotClipSetView) {
  const known = directions.filter(
    ({ change, onDisk }) => change.kind !== "missing" || onDisk !== null
  );
  const diagonal = known.some(({ facing }) => !isStraight(facing));
  return diagonal || known.length < straightFacings.length
    ? directions
    : directions.filter(({ facing }) => isStraight(facing));
}

const isStraight = (facing: Facing) => straightFacings.includes(facing);
