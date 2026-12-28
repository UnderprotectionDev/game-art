import { createContext, useContext } from "react";

import type { Delivery, DeliveryKind, DeliveryView } from "./delivery-kind";
import type { GodotDelivery } from "./use-godot-delivery";

/** Where a delivery screen was opened, and the ways out of it. */
export interface DeliveryPlace {
  /** The first part of the trail, such as "Library". */
  from: string;
  onLeave: () => void;
  onBack: () => void;
}

/** What every delivery screen reads. */
interface DeliveryEnv {
  kind: DeliveryKind;
  place: DeliveryPlace;
  /** "Warden Walk" */
  name: string;
  /** "A-08" */
  asset: string;
  view: DeliveryView;
  godot: GodotDelivery;
  /** Looks at the saved Godot project again. */
  checkTarget: () => void;
  /** Delivers the asked Revision over what this view shows. */
  deliver: () => void;
  /** How many files that writes. */
  nextFiles: string;
  /** The user has to see or choose something before it. */
  undecided: boolean;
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
  { deliveries }: Pick<DeliveryView, "deliveries">,
  id: string
): Delivery {
  const delivery = deliveries.find(({ deliveryId }) => deliveryId === id);
  if (delivery === undefined) {
    throw new Error("The view names a delivery it doesn't list");
  }
  return delivery;
}

/** The delivery whose files another one replaced. */
export const replacedBy = (
  { deliveries }: DeliveryView,
  { replaces }: Delivery
) => deliveries.find(({ deliveryId }) => deliveryId === replaces);
