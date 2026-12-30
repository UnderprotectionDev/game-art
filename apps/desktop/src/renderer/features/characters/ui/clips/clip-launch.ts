import type { Facing } from "@gameartcraft/contracts";

/** What the Animations section asks Generate to open with. Nothing is sent
 * yet. Camera, palette and the pictures are read again there. */
export interface ClipLaunch {
  characterAssetId: string;
  /** Left out for a new action, which the user picks in Generate. */
  action?: string;
  facings: readonly Facing[];
  /** The reason of a rejected clip, offered as the note to change. */
  note?: string;
}
