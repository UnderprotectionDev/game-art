import type {
  CharacterViews,
  Facing,
  StartJob,
  ViewPlan,
} from "@gameartcraft/contracts";
import { motionSettings, trimUnicodeWhitespace } from "@gameartcraft/contracts";

import { motionPresets } from "../../../animations/ui/motion-presets";
import { facingWords } from "../views/view-words";
import type { ClipStep } from "./clip-tiles";
import type { ClipSettings } from "./clips-data";

/** "Knight, north-west jump. Crouch, take off, …" before the user's note. The
 * core describes the walk itself, so that it fits every direction. */
export function clipPrompt(name: string, action: string, facing: Facing) {
  const direction = facingWords[facing].name.toLowerCase();
  const motion =
    action === "Walk"
      ? undefined
      : motionPresets.find(({ label }) => label === action)?.prompt;
  const title = `${name}, ${direction} ${action.toLocaleLowerCase("en")}`;
  return motion === undefined ? title : `${title}. ${motion}`;
}

/** The request that draws one direction of an action. */
export function clipRequest({
  projectId,
  character: { characterAssetId, name, palette, targetSize },
  viewRevisionId,
  plan,
  action,
  settings,
  facing,
  step,
  note,
}: {
  projectId: string;
  character: Pick<
    CharacterViews,
    "characterAssetId" | "name" | "palette" | "targetSize"
  >;
  /** The approved view of this direction. */
  viewRevisionId: string;
  plan: ViewPlan;
  action: string;
  settings: ClipSettings;
  facing: Facing;
  step?: ClipStep;
  note: string;
}): Omit<StartJob, "requestId"> {
  const title = clipPrompt(name, action, facing);
  const words = trimUnicodeWhitespace(note);
  const separator = title.endsWith(".") ? " " : ". ";
  return {
    projectId,
    prompt: words === "" ? title : `${title}${separator}${words}`,
    candidateCount: 1,
    settings: motionSettings(targetSize),
    referenceRevisionId: viewRevisionId,
    ...(palette === null ? {} : { paletteId: palette.id }),
    motion: {
      clip: {
        ...settings,
        name: action,
        view: { characterAssetId, characterName: name, facing, plan },
        ...(step && {
          step: {
            assetId: step.approved.assetId,
            revisionId: step.approved.revision.revisionId,
            frame: step.frame,
          },
        }),
      },
    },
  };
}
