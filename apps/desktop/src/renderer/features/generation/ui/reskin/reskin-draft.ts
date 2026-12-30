import type { ClipOptions } from "@gameartcraft/contracts";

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
