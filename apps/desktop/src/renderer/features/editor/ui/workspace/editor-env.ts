import type { ApplyPixelGridInput, Candidate } from "@gameartcraft/contracts";
import type { Store } from "@tanstack/react-store";
import { createContext, useContext } from "react";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import type { HdDelivery } from "../../../image-viewer/ui/hd-delivery-summary";
import type { EditorState } from "../../store/editor-store";

type EditorApprovalOrigin = "edit" | "variant";

interface EditorIdentity {
  /** Where the editor was opened from, e.g. "Jobs › J-104 Knight › S1". */
  breadcrumb: string;
  title: string;
  subtitle: string;
  /** Short identity of the input, e.g. "C-101" or "A-01 / R1". */
  inputLabel: string;
  kind: "candidate" | "revision";
}

/** Where an editor was opened from and how to leave it. */
export type EditorOrigin = Omit<EditorIdentity, "kind"> & {
  onBack: () => void;
};

/** Grid settings an editor starts from, e.g. the grid reviewed in Jobs. */
export type GridStart = Pick<
  ApplyPixelGridInput,
  "targetSize" | "manualGrid" | "fit" | "paletteId" | "guideRevisionId"
>;

export interface EditorEnv {
  editing: CoreQueryUtils["editing"];
  styles: Pick<CoreQueryUtils["styles"], "listPalettes">;
  /** Imported PNG results eligible for Palette Lock. */
  assets: Pick<CoreQueryUtils["assets"], "listImports">;
  /** Result previews; listing rebuilds the catalog for results saved since. */
  catalog: Pick<CoreQueryUtils["library"], "preview" | "list" | "record">;
  projectId: string;
  store: Store<EditorState>;
  input: Candidate;
  identity: EditorIdentity;
  hd: boolean;
  hdDelivery?: HdDelivery;
  hdResizeResultId?: string;
  hdSource?: Candidate;
  target?: { width: number; height: number };
  gridStart?: GridStart;
  online: boolean;
  approvedCandidateIds: ReadonlySet<string>;
  renderApproval: (
    result: Candidate,
    png: string,
    origin: EditorApprovalOrigin
  ) => ReactNode;
  onAiEdit?: () => void;
  onBack: () => void;
}

const Env = createContext<EditorEnv | null>(null);
export const EditorEnvProvider = Env.Provider;

export function useEditorEnv() {
  const env = useContext(Env);
  if (env === null) {
    throw new Error("Editor tools must render inside the image editor");
  }
  return env;
}

export function shortId(prefix: string, id: string) {
  return `${prefix}-${id.slice(0, 4).toUpperCase()}`;
}

export function dims(size: { width: number; height: number }, unit = "") {
  return `${size.width}×${size.height}${unit}`;
}
