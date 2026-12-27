import type {
  GodotClipDelivery,
  GodotClipView,
  Project,
} from "@gameartcraft/contracts";
import { useQuery } from "@tanstack/react-query";
import { createContext, useContext } from "react";

import type { GodotPlace } from "../../../animations/ui/clip-editor/clip-editor-env";
import { spriteSheetQuery } from "../../../animations/ui/clip-editor/use-clip-document";
import type { ClipsQueryUtils } from "../../../animations/ui/clip-editor/use-clip-document";
import type { GodotDelivery } from "./use-godot-delivery";

/** What every delivery screen of one clip reads. */
interface DeliveryEnv {
  clips: ClipsQueryUtils;
  project: Project;
  place: GodotPlace;
  /** "Warden Walk" */
  clipName: string;
  view: GodotClipView;
  godot: GodotDelivery;
  /** Looks at the saved Godot project again. */
  checkTarget: () => void;
}

const Env = createContext<DeliveryEnv | null>(null);
export const DeliveryProvider = Env.Provider;

export function useDelivery() {
  const env = useContext(Env);
  if (env === null) {
    throw new Error("Delivery parts must render inside a Godot delivery");
  }
  return env;
}

/** The delivery with this ID. The core lists every one it refers to. */
export function deliveryOf(
  { deliveries }: GodotClipView,
  id: string
): GodotClipDelivery {
  const delivery = deliveries.find(({ deliveryId }) => deliveryId === id);
  if (delivery === undefined) {
    throw new Error("The view names a delivery it doesn't list");
  }
  return delivery;
}

/** The delivery whose files another one replaced. */
export const replacedBy = (
  { deliveries }: GodotClipView,
  { replaces }: GodotClipDelivery
) => deliveries.find(({ deliveryId }) => deliveryId === replaces);

/** The sprite sheet of any delivered Revision. */
export function useSheetPicture(revisionId: string) {
  const { clips, project, view } = useDelivery();
  return useQuery(
    spriteSheetQuery(clips, {
      projectId: project.id,
      assetId: view.assetId,
      revisionId,
    })
  );
}
