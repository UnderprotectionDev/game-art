import type { Facing, ViewPlan } from "@gameartcraft/contracts";

/** What the Views section asks Generate to open with. Nothing is sent yet. */
export interface ViewLaunch {
  characterAssetId: string;
  facings: readonly Facing[];
  /** Camera and equipment chosen in Views; every direction shares them. */
  plan: ViewPlan;
  /** The reason of a rejected view, offered as the note to change. */
  note?: string;
}
