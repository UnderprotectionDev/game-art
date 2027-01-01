import type {
  ApplyPixelGridInput,
  ClipTarget,
  GenerationJob,
  Project,
} from "@gameartcraft/contracts";
import type { Store } from "@tanstack/react-store";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import type { ClipsQueryUtils } from "../../../animations/ui/clip-editor/use-clip-document";
import type { ApprovalContext } from "../../../candidates/ui/candidate-approval";
import type { PreparedSelection } from "../../../candidates/ui/prepared-selection";
import type { SectionId } from "../../../characters/ui/character-model";
import type { EditorOrigin } from "../../../editor/ui/workspace/editor-env";
import type { ChangeSetAside } from "../../../library/ui/set-aside";
import type { ReferenceReview } from "../../../references/ui/components/reference-review";
import type { KitTarget } from "../../../ui-kits/ui/kit-generate";
import type { Candidate } from "../job-view-model";

export type JobsQueryUtils = CoreQueryUtils["jobs"];
export type ReviewEditing = Pick<
  CoreQueryUtils["editing"],
  "previewGridTarget" | "previewPixelGrid" | "inspectPixelGrid"
>;

interface ReviewedSelection extends PreparedSelection {
  jobId: string;
  slotId: string;
  attemptId: string;
}

export type RenderCandidateTools = (
  candidate: Candidate,
  target: ApplyPixelGridInput["targetSize"] | undefined,
  origin: EditorOrigin,
  selection?: ReviewedSelection,
  variantReferenceRevisionId?: string,
  hd?: boolean,
  defaultName?: string
) => ReactNode;

export interface ApprovalTrigger {
  label: string;
  variant: "default" | "secondary";
  className?: string;
  context?: ApprovalContext;
}

export type RenderCandidateApproval = (
  candidate: Candidate,
  selection: PreparedSelection | undefined,
  incompleteTurn: boolean,
  png?: string,
  variantReferenceRevisionId?: string,
  trigger?: ApprovalTrigger
) => ReactNode;

/** What every Jobs surface reads; owned by JobQueue's queries and props. */
export type ReviewedRequests = Record<
  string,
  { request: ApplyPixelGridInput; hash: string }
>;
export interface JobsContext {
  /** The workspace stays mounted while another tab is selected. */
  active: boolean;
  /** Pictures and questions of jobs sent with Reference images. */
  referenceReview?: ReferenceReview;
  revisions: ReadonlyMap<string, Candidate>;
  generationRecords?: Project["generationRecords"];
  reviewed: Store<ReviewedRequests>;
  jobs: JobsQueryUtils;
  /** Cuts a tileset answer, so its mark shows the ground and not the sheet. */
  tilesets?: CoreQueryUtils["tilesets"];
  /** Opens, edits and saves generated effects. */
  vfx?: CoreQueryUtils["vfx"];
  editing: ReviewEditing;
  /** Prepares, approves and rejects direction views. */
  characters?: CoreQueryUtils["characters"];
  /** Opens a character's direction views. */
  openViews?: (characterAssetId: string) => void;
  /** Opens a character's card, on a section when one is named. */
  openCharacter?: (characterAssetId: string, section?: SectionId) => void;
  projectId: string;
  /** New AI requests are allowed: connection ready, job journal readable and
   * no usage limit. */
  canGenerate: boolean;
  /** The connection allows usage-limit recheck and continuation. */
  connected: boolean;
  paused: boolean;
  approved: ReadonlySet<string>;
  /** Reviewed and not wanted; still saved and still approvable. */
  setAside: ReadonlySet<string>;
  changeSetAside?: ChangeSetAside;
  /** Fills the Generate draft with a job's request; sends nothing. */
  reuseRequest?: (job: GenerationJob, reasons?: readonly string[]) => void;
  renderCandidateTools?: RenderCandidateTools;
  /** Opens the full-surface editor; set by the Jobs workspace. */
  openEditor?: (request: EditorRequest) => void;
  renderCandidateApproval?: RenderCandidateApproval;
  clips?: ClipsQueryUtils;
  /** Opens the UI kit in Library. */
  openKit?: (kitId: string) => void;
  /** Opens Generate for one missing button state; sends nothing. */
  generateKitPiece?: (target: KitTarget) => void;
  /** Opens a clip in the clip editor. */
  openClip?: (target: ClipTarget) => void;
  /** Opens a clip with its approval already asked for. */
  approveClip?: (target: ClipTarget) => void;
  /** Opens an approved clip as its sprite sheet. */
  openClipSheet?: (target: ClipTarget) => void;
  /** Opens an approved clip at its delivery to Godot. */
  openClipGodot?: (target: ClipTarget) => void;
  /** Opens up to three clips side by side, the first one being reviewed. */
  compareClips?: (targets: readonly ClipTarget[]) => void;
}

export interface EditorRequest {
  jobId: string;
  slotId: string;
  candidate: Candidate;
  selection?: PreparedSelection;
}
