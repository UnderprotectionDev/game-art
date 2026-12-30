import { ASSET_NAME_MAX_LENGTH } from "@gameartcraft/contracts";
import type { ClipOptions } from "@gameartcraft/contracts";

import { graphemes } from "../../../library/ui/asset-name";

type Reskin = NonNullable<ClipOptions["reskin"]>;
export type ReskinFrame = Reskin["frame"];
export type SingleReskinImage = Exclude<Reskin["send"], "both">;

export interface ReskinDraft {
  frame?: ReskinFrame;
  send?: SingleReskinImage;
}

export function reskinSubmission(
  draft: ReskinDraft | undefined,
  limit: number
): Reskin | undefined {
  const send = limit > 1 ? "both" : draft?.send;
  if (draft?.frame && send) {
    return { frame: draft.frame, send };
  }
  return undefined;
}

export function reskinOutputFrames(sourceCount: number): ClipOptions["frames"] {
  if (sourceCount <= 4) {
    return 4;
  }
  return sourceCount <= 6 ? 6 : 8;
}

export function reskinClipName(character: string, action: string) {
  const [first = "", ...rest] = graphemes(action);
  const name = `${character} ${first.toLocaleLowerCase()}${rest.join("")}`;
  let result = "";
  for (const part of graphemes(name)) {
    if (result.length + part.length > ASSET_NAME_MAX_LENGTH) {
      break;
    }
    result += part;
  }
  return result.trimEnd();
}
