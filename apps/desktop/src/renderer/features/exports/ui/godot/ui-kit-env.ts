import type {
  GodotUiKitFileInput,
  GodotUiKitView,
  UiKitPiece,
} from "@gameartcraft/contracts";
import { useQuery } from "@tanstack/react-query";
import { createContext, useContext } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import type { KitPlace } from "../../../ui-kits/ui/kit-library";

/** What only the delivery of a UI kit has. */
interface UiKitEnv {
  orpc: Pick<CoreQueryUtils, "exports" | "assets" | "uiKits" | "jobs">;
  projectId: string;
  place: KitPlace;
  view: GodotUiKitView;
  /** False when the file isn't the one the manifest lists. */
  openPicture: (input: GodotUiKitFileInput) => Promise<boolean>;
  /** Looks at the files again. */
  lookAgain: () => void;
  /** Shows what a delivery of these pieces writes, before it writes. */
  ask: (pieces: readonly UiKitPiece[]) => void;
  /** Shows one redelivery, or the manifest again. */
  show: (deliveryId: string | null) => void;
}

const Env = createContext<UiKitEnv | null>(null);
export const UiKitProvider = Env.Provider;

export function useUiKit() {
  const env = useContext(Env);
  if (env === null) {
    throw new Error("UI kit parts must render inside a UI kit delivery");
  }
  return env;
}

/** The picture of an approved Revision, as its delivery writes it. */
export function useApprovedPicture(revisionId: string) {
  const { orpc, projectId } = useUiKit();
  return useQuery(
    orpc.assets.approvedRevisionPreview.queryOptions({
      input: { projectId, revisionId },
      networkMode: "always",
      retry: false,
      staleTime: Number.POSITIVE_INFINITY,
    })
  );
}
