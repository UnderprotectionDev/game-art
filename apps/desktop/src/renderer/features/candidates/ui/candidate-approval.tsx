import {
  ASSET_NAME_MAX_LENGTH,
  approvalErrorSchema,
  approvalErrors,
  trimUnicodeWhitespace,
} from "@gameartcraft/contracts";
import type {
  Approval,
  ApprovalInput,
  Candidate,
  LibraryRecord,
  Project,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTrigger,
} from "@gameartcraft/ui/components/dialog";
import { Spinner } from "@gameartcraft/ui/components/spinner";
import { ORPCError } from "@orpc/client";
import { useForm, useSelector } from "@tanstack/react-form";
import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Check, ChevronRight } from "lucide-react";
import { useContext, useEffect, useEffectEvent, useRef, useState } from "react";
import type { ContextType, KeyboardEvent, ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { focusIsLost } from "../../../shortcuts";
import { shortId } from "../../editor/ui/workspace/editor-env";
import { nameProblem } from "../../library/ui/asset-name";
import { tagsWithDraft } from "../../library/ui/asset-tag-input";
import type { TagDraft } from "../../library/ui/asset-tag-input";
import { ReferenceGate } from "../../references/ui/components/reference-gate";
import { sentWithPurpose } from "../../references/ui/components/reference-review";
import { referenceDisplayName } from "../../styles/ui/profile-reference";
import {
  ApprovalHeading,
  ApprovalNotice,
  ApprovalOutcome,
  ApprovalPreflight,
  gridUncertain,
} from "./approval-panel";
import type {
  ApprovalBlock,
  CorrectionParent,
  PrepareResult,
  SavedApproval,
} from "./approval-panel";
import { ApprovalOnCanvas, ApprovalPlacement } from "./approval-placement";
import { AssetNameField } from "./asset-name-field";
import { AssetTagsField } from "./asset-tags-field";
import { readableFileName, sizeBlock } from "./candidate-size";
import { previewUnreadable } from "./import-session";
import type { PreparedSelection } from "./prepared-selection";

export interface ApprovalContext {
  location?: string;
  target?: Pick<Candidate, "width" | "height">;
  blocked?: ApprovalBlock;
  onPrepare?: () => Promise<PrepareResult>;
  otherCandidates?: number;
  /** Prefills the name of a new Asset or variant. */
  defaultName?: string;
  /** Opens the panel on mount, once; `onOpened` takes the request back. */
  openRequested?: boolean;
  onOpened?: () => void;
  /** Moves on to another unapproved Candidate after a save. */
  onNextCandidate?: () => void;
  /** The questions about the Reference images stand beside this control. */
  questionsBeside?: boolean;
}

interface CandidateApprovalProps extends ApprovalContext {
  assets: Pick<CoreQueryUtils["assets"], "approve">;
  projects: Pick<CoreQueryUtils["projects"], "current">;
  catalog?: Pick<CoreQueryUtils["library"], "list">;
  projectId: string;
  candidate: Candidate;
  selection?: PreparedSelection;
  png?: string;
  incompleteTurn?: boolean;
  correctionParent?: CorrectionParent;
  allowSeparate?: boolean;
  variantReferenceRevisionId?: string;
  triggerLabel?: string;
  triggerVariant?: "default" | "secondary";
  triggerClassName?: string;
  approvedRevision?: SavedApproval;
  /** `secondary` is set when another action already leads the footer. */
  renderSavedActions?: (saved: SavedApproval, secondary: boolean) => ReactNode;
  renderParentExport?: (parent: SavedApproval) => ReactNode;
}

function approvalRequest(
  projectId: string,
  candidate: Candidate,
  selection?: PreparedSelection,
  correctionParent?: CorrectionParent,
  name?: string,
  tags: string[] = []
): ApprovalInput {
  const input: ApprovalInput = {
    projectId,
    resultId: candidate.resultId,
    expectedSha256: candidate.sha256,
    operationId: crypto.randomUUID(),
    prepared: null,
    ...(name === undefined ? {} : { name }),
    ...(tags.length === 0 ? {} : { tags }),
    ...(correctionParent
      ? { correctionParent: correctionParent.identity }
      : {}),
  };
  if (selection) {
    const {
      inputPng: _inputPng,
      targetPng: _targetPng,
      ...metadata
    } = selection.preview;
    input.prepared = { request: selection.request, metadata };
  }
  return input;
}

function errorCode(error: unknown) {
  const code = approvalErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return code.data;
}

function errorBlock(code: ReturnType<typeof errorCode>): ApprovalBlock | null {
  if (
    code === undefined ||
    code === "WRITE_FAILED" ||
    code === "NAME_REQUIRED" ||
    code === "TAGS_INVALID"
  ) {
    return null;
  }
  switch (code) {
    case "ARTIFACT_UNAVAILABLE": {
      return {
        title: "Can’t approve — PNG not found",
        detail: approvalErrors[code].message,
        canPrepare: true,
      };
    }
    case "PREPARATION_REQUIRED": {
      return {
        kind: "size",
        title: "Prepare the sprite size first",
        detail: approvalErrors[code].message,
        canPrepare: true,
      };
    }
    case "STALE_PREVIEW": {
      return {
        title: "Preview is out of date",
        detail:
          "Grid settings changed after this preview was made. Update it, check it, then approve.",
        stale: true,
        canPrepare: true,
      };
    }
    case "REFERENCE_CHECK_REQUIRED": {
      return {
        kind: "answers",
        title: "Approval blocked",
        detail: approvalErrors[code].message,
      };
    }
    case "ALREADY_APPROVED":
    case "UI_KIT_PIECE_APPROVED":
    case "CORRECTION_PARENT_INVALID":
    case "PROJECT_REQUIRED":
    case "TILESET_CHECK_REQUIRED": {
      return {
        title: "Approval blocked",
        detail: approvalErrors[code].message,
      };
    }
    default: {
      return null;
    }
  }
}

const approvalIntents = {
  correction: {
    action: "Approve new Revision",
    description:
      "Save the prepared Candidate as the active Revision of the same Asset.",
  },
  variant: {
    action: "Approve separate Asset",
    description:
      "Save this independent Variant as its own Asset and first Revision.",
  },
  new: {
    action: "Approve new Asset",
    description:
      "Save the prepared Candidate as a new Asset and its first Revision.",
  },
};

function approvalIntent(props: CandidateApprovalProps) {
  if (props.correctionParent !== undefined) {
    return approvalIntents.correction;
  }
  return props.variantReferenceRevisionId === undefined
    ? approvalIntents.new
    : approvalIntents.variant;
}

function primaryLabel(action: string, pending: boolean, failed: boolean) {
  if (pending) {
    return "Saving…";
  }
  return failed ? "Retry save" : action;
}

function ApprovalActions({
  action,
  disabled,
  pending,
  preparing,
  allowSeparate,
  failed,
  blocked,
  prepareLabel,
  onApproveSeparate,
  onPrepare,
}: {
  action: string;
  disabled: boolean;
  pending: boolean;
  preparing: boolean;
  allowSeparate: boolean;
  failed: "primary" | "separate" | null;
  blocked: boolean;
  prepareLabel: string;
  onApproveSeparate: () => void;
  onPrepare?: () => void;
}) {
  return (
    <div className="approval-buttons">
      {blocked && onPrepare && (
        <Button
          type="button"
          disabled={preparing}
          onClick={() => {
            onPrepare();
          }}
        >
          {preparing ? "Preparing…" : prepareLabel}
        </Button>
      )}
      <Button
        type="submit"
        disabled={disabled}
        data-saving={pending || undefined}
      >
        {pending && <Spinner aria-hidden="true" />}
        {primaryLabel(action, pending, failed === "primary")}
      </Button>
      {allowSeparate && !blocked && (
        <Button
          type="button"
          variant="secondary"
          disabled={disabled}
          onClick={() => {
            onApproveSeparate();
          }}
        >
          {failed === "separate" ? "Retry save" : "Approve separate Asset"}
        </Button>
      )}
      <DialogClose
        render={<Button type="button" variant="secondary" disabled={pending} />}
      >
        Cancel
      </DialogClose>
    </div>
  );
}

function LogId({ id }: { id: string }) {
  const short = `${id.slice(0, 4)}-${id.slice(4, 8)}`;
  return (
    <span className="approval-log">
      <span>Log ID · {short}</span>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={`Copy log ID ${id}`}
        onClick={() => {
          void navigator.clipboard?.writeText(id);
        }}
      >
        Copy
      </Button>
    </span>
  );
}

function ApprovalNotices({
  block,
  failure,
  logId,
  incompleteTurn,
  uncertain,
  saved,
}: {
  block?: ApprovalBlock;
  failure: string | null;
  logId?: string;
  incompleteTurn: boolean;
  uncertain: boolean;
  saved: boolean;
}) {
  return (
    <>
      {block && (
        <ApprovalNotice
          title={block.title}
          tone={
            block.stale === true || block.kind === "size" ? "warning" : "error"
          }
        >
          {block.detail}
        </ApprovalNotice>
      )}
      {failure !== null && (
        <ApprovalNotice
          title="Couldn’t save approval"
          tone="error"
          footer={logId === undefined ? undefined : <LogId id={logId} />}
        >
          {failure}
        </ApprovalNotice>
      )}
      {incompleteTurn && (
        <ApprovalNotice
          title={saved ? "Job is still incomplete" : "Generation interrupted"}
          tone="warning"
        >
          {saved
            ? "Approving didn’t change the Job. Its other Candidates stay unapproved."
            : "The PNG is verified and its preview is ready. You can approve it; the Attempt stays incomplete."}
        </ApprovalNotice>
      )}
      {uncertain && !saved && !block && (
        <ApprovalNotice title="Grid confidence is low" tone="warning">
          PNG verified. Inspect edges and alignment at 1:1. Approve only if this
          result is right.
        </ApprovalNotice>
      )}
    </>
  );
}

function saveIdentity(data: Approval | undefined, previous?: SavedApproval) {
  if (data === undefined) {
    return previous;
  }
  return {
    assetId: data.assetId,
    revisionId: data.revisionId,
    sourceId: data.revision.sourceId,
    sha256: data.revision.sha256,
  };
}

function approvalFailure(
  failed: boolean,
  code: ReturnType<typeof errorCode>,
  block: ApprovalBlock | undefined
) {
  if (!failed || block !== undefined) {
    return null;
  }
  return code === undefined
    ? "Approval could not be confirmed. Retry."
    : approvalErrors[code].message;
}

function useApproval({
  assets,
  projects,
  catalog,
  projectId,
  candidate,
  selection,
  png,
  approvedRevision,
  correctionParent,
  blocked,
  onPrepare,
  onPrepared,
}: CandidateApprovalProps & { onPrepared: () => void }) {
  const submitting = useRef(false);
  const queries = useQueryClient();
  const approve = useMutation(
    assets.approve.mutationOptions({
      networkMode: "always",
      retry: false,
      onSuccess: async () => {
        await Promise.all([
          queries.invalidateQueries({ queryKey: projects.current.queryKey() }),
          catalog &&
            queries.invalidateQueries({
              queryKey: catalog.list.queryKey({ input: { projectId } }),
            }),
        ]);
      },
    })
  );
  const prepare = useMutation({
    networkMode: "always",
    retry: false,
    mutationFn: async () => await onPrepare?.(),
    onSuccess: (prepared) => {
      if (prepared !== undefined && prepared !== false) {
        approve.reset();
      }
      if (prepared === "elsewhere") {
        onPrepared();
      }
    },
  });
  const image = selection?.preview.targetPng ?? png;
  const code = errorCode(approve.error);
  const block = blocked ?? errorBlock(code) ?? undefined;
  const saved = approve.isPending
    ? undefined
    : saveIdentity(approve.data, approvedRevision);
  const mayPrepare =
    onPrepare !== undefined &&
    (blocked !== undefined || block?.canPrepare === true);
  const submit = (separate: boolean, name: string, tags: string[]) => {
    if (submitting.current || block !== undefined || image === undefined) {
      return;
    }
    submitting.current = true;
    approve.mutate(
      approvalRequest(
        projectId,
        candidate,
        selection,
        separate ? undefined : correctionParent,
        separate || correctionParent === undefined ? name : undefined,
        tags
      ),
      {
        onSettled: () => {
          submitting.current = false;
        },
      }
    );
  };
  return {
    image,
    previewAvailable:
      (blocked === undefined || blocked.kind === "size") &&
      code !== "ARTIFACT_UNAVAILABLE",
    block,
    saved,
    preparing: prepare.isPending,
    handlePrepare: mayPrepare ? prepare.mutate : undefined,
    handleApprove: submit,
    submitting,
    pending: approve.isPending,
    revision: approve.data?.revision,
    settledAttempt:
      approve.isSuccess || approve.isError
        ? approve.variables.operationId
        : undefined,
    failure: approvalFailure(approve.isError, code, block),
    logId: approve.isError ? approve.variables.operationId : undefined,
    failedInput: approve.isError ? approve.variables : undefined,
  };
}

type ApprovalState = ReturnType<typeof useApproval>;

function savedNote(
  correction: boolean,
  variant: boolean,
  otherCandidates: boolean
) {
  if (correction) {
    return {
      title: "Previous Revision preserved",
      detail:
        "The previous Revision stays read-only and its export is unchanged. Export the new Revision separately when ready.",
    };
  }
  if (variant) {
    return {
      title: "Reference preserved",
      detail:
        "This is a separate Asset. The source Asset stays active and linked as the reference.",
    };
  }
  return otherCandidates
    ? {
        title: "Other Candidates unchanged",
        detail:
          "Other Candidates stay unapproved. Select one to approve it as its own Asset.",
      }
    : null;
}

function visibleNote(
  props: CandidateApprovalProps,
  preserved: ReturnType<typeof savedNote>
) {
  const plain =
    props.correctionParent === undefined &&
    props.variantReferenceRevisionId === undefined;
  return plain && props.incompleteTurn === true ? null : preserved;
}

function ApprovalResultNotes({
  props,
  state,
  fields,
}: {
  props: CandidateApprovalProps;
  state: ApprovalState;
  fields: ReactNode;
}) {
  const { saved, block } = state;
  const { correctionParent, variantReferenceRevisionId, selection } = props;
  const preview = selection?.preview;
  const otherCandidates = (props.otherCandidates ?? 0) > 0;
  const preserved = savedNote(
    correctionParent !== undefined,
    variantReferenceRevisionId !== undefined,
    otherCandidates
  );
  const note = visibleNote(props, preserved);
  if (saved && props.incompleteTurn !== true && note === null) {
    return null;
  }
  return (
    <section
      className="approval-section approval-outcome-section"
      aria-label={
        saved ? (note?.title ?? "Approval notes") : "Approval outcome"
      }
    >
      <ApprovalNotices
        block={saved ? undefined : block}
        failure={state.failure}
        logId={state.logId}
        incompleteTurn={props.incompleteTurn === true}
        uncertain={preview !== undefined && gridUncertain(preview)}
        saved={saved !== undefined}
      />
      {saved === undefined && (
        <ApprovalOutcome
          correction={correctionParent}
          variant={variantReferenceRevisionId !== undefined}
          footer={
            correctionParent &&
            props.renderParentExport?.(correctionParent.identity)
          }
        />
      )}
      {saved === undefined && fields}
      {saved && note && (
        <div>
          <strong>{note.title}</strong>
          <p>{note.detail}</p>
        </div>
      )}
    </section>
  );
}

function ApprovalBody({
  props,
  state,
  label,
  fields,
  assetName,
  tags,
  onCanvas,
}: {
  props: CandidateApprovalProps;
  state: ApprovalState;
  label: string;
  fields: ReactNode;
  assetName?: string;
  tags: string[];
  onCanvas: ContextType<typeof ApprovalOnCanvas>;
}) {
  const { candidate, selection, correctionParent, variantReferenceRevisionId } =
    props;
  // The canvas already shows a new Asset's result; a correction keeps its
  // previous-vs-proposed comparison.
  const canvasPreview =
    onCanvas?.png !== undefined &&
    !onCanvas.unapplied &&
    onCanvas.png === state.image &&
    correctionParent === undefined;
  const { saved, block } = state;
  const preview = selection?.preview;
  const target = preview?.settings.targetSize ?? props.target ?? candidate;
  const size = saved ? (state.revision ?? target) : target;
  return (
    <div className="approval-body">
      {onCanvas?.unapplied === true && saved === undefined && (
        <ApprovalNotice
          tone="warning"
          title={`Saved Candidate ${label} · ${size.width} × ${size.height} px`}
        >
          Apply the After preview to approve its pixels.
        </ApprovalNotice>
      )}
      <ApprovalPreflight
        candidate={candidate}
        image={{ png: state.previewAvailable ? state.image : undefined, size }}
        label={label}
        selection={selection}
        correction={correctionParent}
        reference={variantReferenceRevisionId}
        blocked={block}
        saved={saved}
        staleReceipt={
          saved !== undefined &&
          saved.sha256 !== (preview?.targetSha256 ?? candidate.sha256)
        }
        contextOnly={canvasPreview && block === undefined}
        assetName={assetName}
        tags={tags}
      />
      <ApprovalResultNotes props={props} state={state} fields={fields} />
    </div>
  );
}

function approvalFootnote(
  props: CandidateApprovalProps,
  state: ApprovalState,
  label: string
) {
  const correction = props.correctionParent !== undefined;
  if (state.block?.stale === true) {
    return "Approval unlocks after the preview is updated.";
  }
  if (state.block?.kind === "size") {
    return "Approval unlocks at the right size. The original stays in the project.";
  }
  if (state.block?.kind === "answers") {
    return "Approval unlocks when every answer is Yes.";
  }
  if (state.block !== undefined) {
    return correction
      ? "Approval needs a readable PNG."
      : "Approval needs a readable PNG. Your name is kept.";
  }
  if (state.pending) {
    return `Saving ${label} to the project. Approval is confirmed only after the save finishes.`;
  }
  if (state.failure !== null) {
    return correction
      ? "Nothing was saved. The Asset stays the same."
      : `Nothing changed in the Library. Only ${label} will be approved when the save succeeds.`;
  }
  if (correction) {
    return "The Asset stays the same. Nothing is exported.";
  }
  let context = "Other Candidates stay unchanged.";
  if (props.variantReferenceRevisionId !== undefined) {
    context = "It keeps a reference link to the source Asset.";
  } else if (props.incompleteTurn === true) {
    context = "The Job stays incomplete.";
  }
  return `Only ${label} is approved. ${context} No PNG is exported.`;
}

/** After a save, Enter goes on to the next step, but not the Enter that saved
 * if it is still held down. */
function focusFirstAction(footer: HTMLElement | null) {
  const action = footer?.querySelector("button");
  action?.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.repeat) {
      event.preventDefault();
    }
  });
  action?.focus({ preventScroll: true });
}

/** The key that ran the previous step may still be held down. */
function ignoreHeldEnter(event: KeyboardEvent) {
  if (
    event.key === "Enter" &&
    (event.repeat || event.nativeEvent.isComposing)
  ) {
    event.preventDefault();
  }
}

function SavedFooter({
  props,
  saved,
}: {
  props: CandidateApprovalProps;
  saved: SavedApproval;
}) {
  const { onNextCandidate, renderSavedActions } = props;
  const actions = renderSavedActions?.(saved, onNextCandidate !== undefined);
  return (
    <footer
      // The actions wait for the project's records; focus them when they come.
      key={actions === null ? "waiting" : "ready"}
      ref={focusFirstAction}
      className="approval-footer"
    >
      {onNextCandidate && (
        <Button type="button" onClick={onNextCandidate}>
          Next Candidate
        </Button>
      )}
      {actions ?? (
        <DialogClose render={<Button type="button" variant="secondary" />}>
          Close
        </DialogClose>
      )}
    </footer>
  );
}

function ApprovalFooter({
  props,
  state,
  label,
  action,
  onApproveSeparate,
}: {
  props: CandidateApprovalProps;
  state: ApprovalState;
  label: string;
  action: string;
  onApproveSeparate: () => void;
}) {
  const { saved, block, pending } = state;
  if (saved) {
    return <SavedFooter props={props} saved={saved} />;
  }
  const correction = props.correctionParent !== undefined;
  const failed =
    state.failedInput &&
    correction &&
    state.failedInput.correctionParent === undefined
      ? "separate"
      : "primary";
  return (
    <footer className="approval-footer">
      <p>{approvalFootnote(props, state, label)}</p>
      {pending && (
        <output className="sr-only">Saving approved Revision…</output>
      )}
      <ApprovalActions
        action={action}
        disabled={pending || block !== undefined || state.image === undefined}
        pending={pending}
        preparing={state.preparing}
        blocked={block !== undefined}
        prepareLabel={
          block?.prepareLabel ??
          (block?.stale === true ? "Update preview" : "Prepare again")
        }
        failed={state.failure === null ? null : failed}
        allowSeparate={props.allowSeparate !== false && correction}
        onPrepare={state.handlePrepare}
        onApproveSeparate={onApproveSeparate}
      />
    </footer>
  );
}

/** Saved reads as a flat status; while the panel is open its own Approve is
 * the view's only primary action, so the trigger steps down. */
function triggerVariant(
  saved: boolean,
  open: boolean,
  props: CandidateApprovalProps
) {
  if (saved) {
    return "secondary";
  }
  return open ? "quiet" : (props.triggerVariant ?? "secondary");
}

function useApprovalForm(
  props: CandidateApprovalProps,
  handleApprove: ApprovalState["handleApprove"]
) {
  const nameInput = useRef<HTMLInputElement>(null);
  const tagInput = useRef<HTMLInputElement>(null);
  const named = props.correctionParent === undefined;
  const defaultValues: TagDraft & { name: string } = {
    name: (named ? props.defaultName : undefined) ?? "",
    tags: [],
    draft: "",
  };
  const form = useForm({
    defaultValues,
    onSubmitMeta: { separate: false },
    validators: {
      onSubmit: ({ value }) =>
        nameProblem(value.name) ??
        (tagsWithDraft(value) === undefined ? "Check the tag." : undefined),
    },
    onSubmitInvalid: ({ value }) => {
      const field = nameProblem(value.name) === null ? tagInput : nameInput;
      field.current?.focus();
    },
    onSubmit: ({ value, meta }) => {
      const tags = tagsWithDraft(value) ?? value.tags;
      // A pending draft joins the list, so a failed save keeps it visible.
      form.setFieldValue("tags", tags);
      form.setFieldValue("draft", "");
      handleApprove(meta.separate, trimUnicodeWhitespace(value.name), tags);
    },
  });
  const values = useSelector(form.store, (current) => current.values);
  const invalid = useSelector(
    form.store,
    (current) => current.errorMap.onSubmit !== undefined
  );
  return {
    values,
    name: trimUnicodeWhitespace(values.name),
    invalid,
    nameInput,
    tagInput,
    handleName: (name: string) => {
      form.setFieldValue("name", name);
    },
    handleTags: ({ tags, draft }: TagDraft) => {
      form.setFieldValue("tags", tags);
      form.setFieldValue("draft", draft);
    },
    submit: (separate: boolean) => {
      void form.handleSubmit({ separate });
    },
  };
}

function ApprovalFields({
  form,
  named,
  disabled,
  records,
}: {
  form: ReturnType<typeof useApprovalForm>;
  named: boolean;
  disabled: boolean;
  records: Project["generationRecords"];
}) {
  const { values, name } = form;
  const duplicate = records.find(
    (entry) =>
      entry.assetName !== undefined &&
      trimUnicodeWhitespace(entry.assetName).toLowerCase() ===
        name.toLowerCase() &&
      entry.approvedRevision !== undefined
  )?.approvedRevision?.assetId;
  return (
    <>
      <AssetNameField
        value={values.name}
        inputRef={form.nameInput}
        disabled={disabled}
        error={
          form.invalid ? (nameProblem(values.name) ?? undefined) : undefined
        }
        duplicateOf={
          name !== "" && duplicate !== undefined
            ? shortId("A", duplicate)
            : undefined
        }
        onChange={form.handleName}
        onKeyDown={(event) => {
          ignoreHeldEnter(event);
          // A correction's submit saves the new Revision, not this name.
          if (event.key === "Enter" && !named) {
            event.preventDefault();
          }
        }}
      />
      {named && (
        <AssetTagsField
          value={values}
          inputRef={form.tagInput}
          disabled={disabled}
          onChange={form.handleTags}
        />
      )}
    </>
  );
}

/** Saving disables the focused control; return to a useful place after it. */
function useSettledFocus(attempt: string | undefined, focus: () => void) {
  const restore = useEffectEvent(focus);
  useEffect(() => {
    if (attempt !== undefined && document.activeElement === document.body) {
      restore();
    }
  }, [attempt]);
}

/** Consume each open request once, including requests made after mount. */
function usePanelOpen({ openRequested = false, onOpened }: ApprovalContext) {
  const [panelOpen, setPanelOpen] = useState(openRequested);
  const [lastRequest, setLastRequest] = useState(openRequested);
  if (lastRequest !== openRequested) {
    setLastRequest(openRequested);
    if (openRequested) {
      setPanelOpen(true);
    }
  }
  useEffect(() => {
    if (openRequested) {
      onOpened?.();
    }
  }, [openRequested, onOpened]);
  return [panelOpen, setPanelOpen] as const;
}

function TriggerContent({ saved, label }: { saved: boolean; label?: string }) {
  if (!saved) {
    return label ?? "Review approval";
  }
  return (
    <>
      <Check aria-hidden="true" />
      Approved
      <ChevronRight aria-hidden="true" />
    </>
  );
}

export function CandidateApproval(props: CandidateApprovalProps) {
  const outlet = useContext(ApprovalPlacement);
  const onCanvas = useContext(ApprovalOnCanvas);
  const [panelOpen, setPanelOpen] = usePanelOpen(props);
  const heading = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const closedFrom = useRef<Element>(null);
  const { action, description } = approvalIntent(props);
  const label = shortId("C", props.candidate.resultId);
  const state = useApproval({
    ...props,
    onPrepared: () => {
      setPanelOpen(false);
    },
  });
  const { saved } = state;
  const named = props.correctionParent === undefined;
  const form = useApprovalForm(props, state.handleApprove);
  useSettledFocus(state.settledAttempt, () => {
    const target = saved === undefined && named ? form.nameInput : heading;
    target.current?.focus({ preventScroll: true });
  });
  const project = useQuery(
    props.projects.current.queryOptions({ networkMode: "always", retry: false })
  );
  const records = project.data?.generationRecords ?? [];
  // The records name a saved Asset; until they refresh, the form does.
  const recordedName = records.find(
    (entry) =>
      entry.approvedRevision?.assetId === saved?.assetId &&
      entry.assetName !== undefined
  )?.assetName;
  const savedName =
    recordedName ?? (named && state.revision ? form.name : undefined);
  return (
    <Dialog
      open={panelOpen}
      modal={outlet === undefined}
      disablePointerDismissal={outlet !== undefined}
      onOpenChange={(open, event) => {
        if (!open && state.submitting.current) {
          event.cancel();
          return;
        }
        closedFrom.current = open ? null : document.activeElement;
        setPanelOpen(open);
      }}
      onOpenChangeComplete={(open) => {
        // Closing leads back to the control that opened the panel, unless the
        // user is already on another one.
        const stayed = document.activeElement === closedFrom.current;
        if (!open && outlet !== undefined && (stayed || focusIsLost())) {
          trigger.current?.focus({ preventScroll: true });
        }
      }}
    >
      <DialogTrigger
        render={
          <Button
            ref={trigger}
            type="button"
            variant={triggerVariant(saved !== undefined, panelOpen, props)}
            className={
              saved
                ? `${props.triggerClassName ?? ""} approval-trigger-saved`.trim()
                : props.triggerClassName
            }
            disabled={
              state.image === undefined && state.block === undefined && !saved
            }
          />
        }
      >
        <TriggerContent
          saved={saved !== undefined}
          label={props.triggerLabel}
        />
      </DialogTrigger>
      <DialogContent
        inlineContainer={outlet}
        className="approval-panel"
        data-correction={props.correctionParent !== undefined || undefined}
        showCloseButton={false}
        initialFocus={() => {
          const name = named ? form.nameInput.current : null;
          if (name === null) {
            return heading.current;
          }
          // The dialog focuses without scrolling, which hides it in short windows.
          name.focus();
          name.select();
          // Returning it would focus it again a frame later, over a quick Tab.
          return false;
        }}
      >
        <ApprovalHeading
          action={action}
          label={label}
          location={props.location}
          focus={heading}
          saved={saved !== undefined}
          pending={state.pending}
        />
        <DialogDescription className="sr-only">{description}</DialogDescription>
        <form
          className="approval-form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            // The panel can render inside another surface's React form.
            event.stopPropagation();
            if (named) {
              form.submit(false);
            } else {
              state.handleApprove(false, form.name, []);
            }
          }}
        >
          <ApprovalBody
            props={props}
            state={state}
            label={label}
            fields={
              // Nothing to name until the size is settled.
              state.block?.kind !== "size" &&
              (named || props.allowSeparate !== false) && (
                <ApprovalFields
                  form={form}
                  named={named}
                  disabled={state.pending}
                  records={records}
                />
              )
            }
            assetName={saved && savedName}
            tags={form.values.tags}
            onCanvas={onCanvas}
          />
          <ApprovalFooter
            props={props}
            state={state}
            label={label}
            action={action}
            onApproveSeparate={() => {
              form.submit(true);
            }}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

function UnreadableInput({
  query,
  children,
}: {
  query: { isFetching: boolean; refetch: () => Promise<unknown> };
  children: string;
}) {
  return (
    <div role="alert">
      <p>{children}</p>
      <Button
        size="compact"
        variant="secondary"
        disabled={query.isFetching}
        focusableWhenDisabled
        onClick={() => {
          void query.refetch();
        }}
      >
        Retry
      </Button>
    </div>
  );
}

/** The size step a saved Candidate's record still asks for. */
function recordedBlock(
  {
    candidate,
    approvedRevision,
    selection,
  }: Pick<
    CandidateApprovalProps,
    "candidate" | "approvedRevision" | "selection"
  >,
  record: LibraryRecord | undefined
) {
  const pending = record?.pendingPreparation;
  // A prepared preview already has its sprite size; HD is resized separately.
  const settled =
    approvedRevision !== undefined ||
    (selection !== undefined && pending?.hd !== true);
  return pending === undefined || settled
    ? undefined
    : sizeBlock(candidate, pending);
}

/** A readable Asset name from the file an unapproved import came from. */
function importedName(record: LibraryRecord | undefined) {
  const steps = record?.steps ?? [];
  const name = steps.at(-1)?.fileName;
  // Edits of a saved Asset are named by the user, not after its old file.
  return name === undefined || steps.some((step) => step.revision !== null)
    ? undefined
    : readableFileName(name).slice(0, ASSET_NAME_MAX_LENGTH);
}

/** A later Revision replaced the source of this still unapproved AI Edit. */
function isSuperseded(
  candidate: Candidate,
  parent: Project["generationRecords"][number] | undefined,
  records: Project["generationRecords"]
) {
  return (
    parent?.activeRevision === false &&
    !records.some(
      (entry) => entry.approvedCandidateResultId === candidate.resultId
    )
  );
}

/** A Candidate made from Reference images waits for the answers about them. */
function AnswersGate({
  references,
  record,
  children,
  ...props
}: Parameters<typeof CandidateApproval>[0] & {
  references: Pick<CoreQueryUtils["references"], "checks"> | undefined;
  record: LibraryRecord | undefined;
  children: ReactNode;
}): ReactNode {
  return references && sentWithPurpose(record) ? (
    <ReferenceGate
      references={references}
      projectId={props.projectId}
      resultId={props.candidate.resultId}
      approved={props.approvedRevision !== undefined}
      inJobs={props.questionsBeside === true}
      trigger={{
        label: props.triggerLabel ?? "Review approval",
        variant: props.triggerVariant,
        className: props.triggerClassName,
      }}
    >
      {children}
    </ReferenceGate>
  ) : (
    children
  );
}

export function RecordedCandidateApproval({
  jobs,
  records,
  references,
  ...props
}: Parameters<typeof CandidateApproval>[0] & {
  references?: Pick<CoreQueryUtils["references"], "checks">;
  jobs: Pick<CoreQueryUtils["jobs"], "referencePreview">;
  records: Pick<CoreQueryUtils["library"], "record">;
}) {
  const { projectId, candidate } = props;
  const record = useQuery(
    records.record.queryOptions({
      input: { projectId, resultId: candidate.resultId },
      networkMode: "always",
      retry: false,
    })
  );
  const editSource = record.data?.editSource;
  const project = useQuery(
    props.projects.current.queryOptions({ networkMode: "always", retry: false })
  );
  const generationRecords = project.data?.generationRecords ?? [];
  const parent = generationRecords.find(
    (entry) =>
      editSource !== undefined &&
      entry.approvedRevision?.revisionId === editSource.revisionId
  );
  const superseded = isSuperseded(candidate, parent, generationRecords);
  const previous = useQuery(
    jobs.referencePreview.queryOptions({
      input: editSource
        ? { projectId, revisionId: editSource.revisionId }
        : skipToken,
      networkMode: "always",
      retry: false,
    })
  );
  const needsRecord = props.blocked === undefined;
  if (record.isError && needsRecord) {
    return (
      <UnreadableInput query={record}>
        Could not read this Candidate’s record.
      </UnreadableInput>
    );
  }
  if (previewUnreadable(previous)) {
    return (
      <UnreadableInput query={previous}>
        The Source Revision is unavailable for approval.
      </UnreadableInput>
    );
  }
  if (superseded) {
    return (
      <p role="alert">
        The Source Revision has been superseded, so this Candidate cannot be
        approved. Run a new AI Edit from the active Revision.
      </p>
    );
  }
  if (
    (!record.isSuccess && needsRecord) ||
    (editSource !== undefined && !previous.isSuccess)
  ) {
    return <output>Checking approval inputs…</output>;
  }
  const approval = (
    <CandidateApproval
      {...props}
      blocked={props.blocked ?? recordedBlock(props, record.data)}
      defaultName={props.defaultName ?? importedName(record.data)}
      onPrepare={
        props.onPrepare &&
        (async () => {
          const prepared = await props.onPrepare?.();
          if (prepared === true && !record.isSuccess) {
            const refreshed = await record.refetch();
            return refreshed.isSuccess;
          }
          return prepared ?? false;
        })
      }
      correctionParent={
        editSource && previous.isSuccess
          ? {
              identity: editSource,
              png: previous.data,
              size: parent?.revisionResult,
              label: parent && referenceDisplayName(parent),
            }
          : undefined
      }
      allowSeparate={editSource === undefined}
    />
  );
  return (
    <AnswersGate {...props} references={references} record={record.data}>
      {approval}
    </AnswersGate>
  );
}
