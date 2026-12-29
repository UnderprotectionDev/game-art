import { motionClipOptions } from "@gameartcraft/contracts";
import type {
  ClipDirection,
  Facing,
  GenerationJob,
} from "@gameartcraft/contracts";

import { facingWords } from "../../characters/ui/views/view-words";

/** The direction a clip job was asked to draw. */
export function jobDirection({
  request,
}: Pick<GenerationJob, "request">): ClipDirection | undefined {
  const clip = motionClipOptions(request.motion);
  return clip?.view && { action: clip.name, view: clip.view };
}

/** One place among the directions of a character's action. */
export const directionKey = ({ action, view }: ClipDirection) =>
  [view.characterAssetId, view.facing, action].join(" ");

/** "walk", or "NPC wave" as it was typed. */
const actionWords = (action: string) =>
  /^\p{Lu}(?!\p{Lu})/u.test(action)
    ? action.charAt(0).toLowerCase() + action.slice(1)
    : action;

/** "north-west walk" */
export const clipWords = (facing: Facing, action: string) =>
  `${facingWords[facing].name.toLowerCase()} ${actionWords(action)}`;

/** "Knight walk" */
export const actionTitle = ({ action, view }: ClipDirection) =>
  `${view.characterName} ${actionWords(action)}`;

/** "Knight walk, north-west" */
export const clipTitle = (direction: ClipDirection) =>
  `${actionTitle(direction)}, ${facingWords[direction.view.facing].name.toLowerCase()}`;
