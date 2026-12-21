import {
  approvalErrorSchema,
  approvalErrors,
  trimUnicodeWhitespace,
  assetNameSchema,
  ASSET_NAME_MAX_LENGTH,
} from "@gameartcraft/contracts";
import type {
  Approval,
  ApprovalInput,
  Candidate,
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
import { Check } from "lucide-react";
import { useContext, useRef, useState } from "react";
import type { ContextType, ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { shortId } from "../../editor/ui/workspace/editor-env";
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
  SavedApproval,
} from "./approval-panel";
import { ApprovalOnCanvas, ApprovalPlacement } from "./approval-placement";
import { AssetNameField } from "./asset-name-field";
import type { PreparedSelection } from "./prepared-selection";

export interface ApprovalContext {
  location?: string;
  target?: Pick<Candidate, "width" | "height">;
  blocked?: ApprovalBlock;
  onPrepare?: () => Promise<boolean>;
  otherCandidates?: number;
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
  renderSavedActions?: (saved: SavedApproval) => ReactNode;
  renderParentExport?: (parent: SavedApproval) => ReactNode;
}

function approvalRequest(
  projectId: string,
  candidate: Candidate,
  selection?: PreparedSelection,
  correctionParent?: CorrectionParent,
  name?: string
): ApprovalInput {
  const input: ApprovalInput = {
    projectId,
    resultId: candidate.resultId,
    expectedSha256: candidate.sha256,
    operationId: crypto.randomUUID(),
    prepared: null,
    ...(name === undefined ? {} : { name }),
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
    code === "NAME_REQUIRED"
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
        title: "Review the Candidate at Target Size",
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
    case "ALREADY_APPROVED":
    case "CORRECTION_PARENT_INVALID":
    case "PROJECT_REQUIRED": {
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
  onApprove,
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
  onApprove: (separate?: boolean) => void;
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
        type="button"
        disabled={disabled}
        data-saving={pending || undefined}
        onClick={() => {
          onApprove();
        }}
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
            onApprove(true);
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
          tone={block.stale === true ? "warning" : "error"}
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
}: CandidateApprovalProps) {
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
      if (prepared === true) {
        approve.reset();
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
  const submit = (separate = false, name?: string) => {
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
        separate || correctionParent === undefined ? name : undefined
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
    previewAvailable: blocked === undefined && code !== "ARTIFACT_UNAVAILABLE",
    block,
    saved,
    preparing: prepare.isPending,
    handlePrepare: mayPrepare ? prepare.mutate : undefined,
    handleApprove: submit,
    submitting,
    pending: approve.isPending,
    revision: approve.data?.revision,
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
  nameField,
}: {
  props: CandidateApprovalProps;
  state: ApprovalState;
  nameField: ReactNode;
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
      {saved === undefined && nameField}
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
  nameField,
  assetName,
  onCanvas,
}: {
  props: CandidateApprovalProps;
  state: ApprovalState;
  label: string;
  nameField: ReactNode;
  assetName?: string;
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
      />
      <ApprovalResultNotes props={props} state={state} nameField={nameField} />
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
  if (state.block !== undefined) {
    return correction
      ? "Approval needs a verified PNG."
      : "Approval needs a verified PNG. Your name is kept.";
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

function ApprovalFooter({
  props,
  state,
  label,
  action,
  onApprove,
}: {
  props: CandidateApprovalProps;
  state: ApprovalState;
  label: string;
  action: string;
  onApprove: (separate?: boolean) => void;
}) {
  const { saved, block, pending } = state;
  if (saved) {
    return (
      <footer className="approval-footer">
        {props.renderSavedActions?.(saved) ?? (
          <DialogClose render={<Button type="button" variant="secondary" />}>
            Close
          </DialogClose>
        )}
      </footer>
    );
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
          block?.stale === true ? "Update preview" : "Prepare again"
        }
        failed={state.failure === null ? null : failed}
        allowSeparate={props.allowSeparate !== false && correction}
        onPrepare={state.handlePrepare}
        onApprove={onApprove}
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
    return "ghost";
  }
  return open ? "quiet" : (props.triggerVariant ?? "secondary");
}

export function CandidateApproval(props: CandidateApprovalProps) {
  const outlet = useContext(ApprovalPlacement);
  const onCanvas = useContext(ApprovalOnCanvas);
  const [panelOpen, setPanelOpen] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const { action, description } = approvalIntent(props);
  const label = shortId("C", props.candidate.resultId);
  const state = useApproval(props);
  const { saved } = state;
  const named = props.correctionParent === undefined;
  const form = useForm({
    defaultValues: { name: "" },
    onSubmitMeta: { separate: false },
    validators: {
      onSubmit: ({ value }) => {
        const error =
          trimUnicodeWhitespace(value.name) === ""
            ? "Enter an Asset name."
            : `Use at most ${ASSET_NAME_MAX_LENGTH} characters without control characters.`;
        return assetNameSchema.safeParse(value.name).success
          ? undefined
          : error;
      },
    },
    onSubmitInvalid: () => {
      nameInput.current?.focus();
    },
    onSubmit: ({ value, meta }) => {
      state.handleApprove(meta.separate, trimUnicodeWhitespace(value.name));
    },
  });
  const name = useSelector(form.store, (current) => current.values.name);
  const nameError = useSelector(
    form.store,
    (current) => current.errorMap.onSubmit
  );
  const project = useQuery(
    props.projects.current.queryOptions({ networkMode: "always", retry: false })
  );
  const records = project.data?.generationRecords ?? [];
  const trimmed = trimUnicodeWhitespace(name);
  const duplicate = records.find(
    (entry) =>
      entry.assetName !== undefined &&
      trimUnicodeWhitespace(entry.assetName).toLowerCase() ===
        trimmed.toLowerCase() &&
      entry.approvedRevision !== undefined
  )?.approvedRevision?.assetId;
  const nameField =
    named || props.allowSeparate !== false ? (
      <AssetNameField
        value={name}
        inputRef={nameInput}
        disabled={state.pending}
        error={assetNameSchema.safeParse(name).success ? undefined : nameError}
        duplicateOf={
          trimmed !== "" && duplicate !== undefined
            ? shortId("A", duplicate)
            : undefined
        }
        onChange={(next) => {
          form.setFieldValue("name", next);
        }}
      />
    ) : null;
  const approveNamed = (separate = false) => {
    if (named || separate) {
      void form.handleSubmit({ separate });
      return;
    }
    state.handleApprove(separate, trimmed);
  };
  let savedName: string | undefined;
  if (saved !== undefined) {
    savedName = named
      ? trimmed
      : records.find(
          (entry) =>
            entry.approvedRevision?.assetId === saved.assetId &&
            entry.assetName !== undefined
        )?.assetName;
  }
  return (
    <Dialog
      modal={outlet === undefined}
      disablePointerDismissal={outlet !== undefined}
      onOpenChange={(open, event) => {
        if (!open && state.submitting.current) {
          event.cancel();
          return;
        }
        setPanelOpen(open);
      }}
      onOpenChangeComplete={(open) => {
        if (!open && outlet !== undefined) {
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
        {saved ? (
          <>
            <Check aria-hidden="true" />
            Approved
          </>
        ) : (
          (props.triggerLabel ?? "Review approval")
        )}
      </DialogTrigger>
      <DialogContent
        inlineContainer={outlet}
        className="approval-panel"
        data-correction={props.correctionParent !== undefined || undefined}
        showCloseButton={false}
        initialFocus={heading}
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
        <ApprovalBody
          props={props}
          state={state}
          label={label}
          nameField={nameField}
          assetName={savedName}
          onCanvas={onCanvas}
        />
        <ApprovalFooter
          props={props}
          state={state}
          label={label}
          action={action}
          onApprove={approveNamed}
        />
      </DialogContent>
    </Dialog>
  );
}

export function RecordedCandidateApproval({
  jobs,
  records,
  ...props
}: Parameters<typeof CandidateApproval>[0] & {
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
  // A later Revision replaced the source of this still unapproved AI Edit.
  const superseded =
    parent?.activeRevision === false &&
    !generationRecords.some(
      (entry) => entry.approvedCandidateResultId === candidate.resultId
    );
  const previous = useQuery(
    jobs.referencePreview.queryOptions({
      input: editSource
        ? { projectId, revisionId: editSource.revisionId }
        : skipToken,
      networkMode: "always",
      retry: false,
    })
  );
  if (record.isError && props.blocked === undefined) {
    return (
      <p role="alert">Could not verify the Candidate record for approval.</p>
    );
  }
  if (previous.isError) {
    return <p role="alert">The Source Revision is unavailable for approval.</p>;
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
    (!record.isSuccess && props.blocked === undefined) ||
    (editSource !== undefined && !previous.isSuccess)
  ) {
    return <output>Checking approval inputs…</output>;
  }
  return (
    <CandidateApproval
      {...props}
      onPrepare={
        props.onPrepare &&
        (async () => {
          const prepared = await props.onPrepare?.();
          if (prepared === true && !record.isSuccess) {
            const refreshed = await record.refetch();
            return refreshed.isSuccess;
          }
          return prepared === true;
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
}
