import { approvalErrorSchema, approvalErrors } from "@gameartcraft/contracts";
import type {
  ApprovalInput,
  Candidate,
  Project,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@gameartcraft/ui/components/dialog";
import { PreviewWell } from "@gameartcraft/ui/components/preview-well";
import { ORPCError } from "@orpc/client";
import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../ipc/client";
import type { PreparedSelection } from "./prepared-selection";

function ApprovalStatus({
  pending,
  error,
  saved,
  expectedHash,
}: {
  pending: boolean;
  error: unknown;
  saved?: { assetId: string; revisionId: string; sha256: string };
  expectedHash: string;
}) {
  const code = approvalErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return (
    <>
      {pending && <output>Saving approved Revision…</output>}
      {error !== null && (
        <p role="alert">
          {code.success
            ? approvalErrors[code.data].message
            : "Approval could not be confirmed. Retry."}
        </p>
      )}
      {saved !== undefined && (
        <div className="space-y-1">
          <output>Approved</output>
          {saved.sha256 !== expectedHash && (
            <p>The approved Revision uses a different prepared result.</p>
          )}
          <p className="font-mono break-all">Asset {saved.assetId}</p>
          <p className="font-mono break-all">Revision {saved.revisionId}</p>
        </div>
      )}
    </>
  );
}

interface CorrectionParent {
  identity: NonNullable<
    Project["generationRecords"][number]["approvedRevision"]
  >;
  png: string;
}

function ApprovalPreview({
  image,
  correctionParent,
}: {
  image?: string;
  correctionParent?: CorrectionParent;
}) {
  return (
    <div className={correctionParent ? "grid gap-3 sm:grid-cols-2" : undefined}>
      {correctionParent && (
        <div className="space-y-1">
          <p>Previous approved Revision</p>
          <PreviewWell
            src={correctionParent.png}
            alt="Previous approved Revision"
          />
          <p className="font-mono break-all">
            Asset {correctionParent.identity.assetId}
          </p>
          <p className="font-mono break-all">
            Parent Revision {correctionParent.identity.revisionId}
          </p>
        </div>
      )}
      {image !== undefined && (
        <PreviewWell src={image} alt="Candidate to approve" />
      )}
    </div>
  );
}

function approvalRequest(
  projectId: string,
  candidate: Candidate,
  selection?: PreparedSelection,
  correctionParent?: CorrectionParent
): ApprovalInput {
  const preview = selection?.preview;
  const input: ApprovalInput = {
    projectId,
    resultId: candidate.resultId,
    expectedSha256: candidate.sha256,
    prepared: null,
    ...(correctionParent
      ? { correctionParent: correctionParent.identity }
      : {}),
  };
  if (selection && preview) {
    const { inputPng: _inputPng, targetPng: _targetPng, ...metadata } = preview;
    input.prepared = { request: selection.request, metadata };
  }
  return input;
}

function approvalCopy(
  correctionParent: CorrectionParent | undefined,
  variantReferenceRevisionId: string | undefined,
  allowSeparate: boolean
) {
  if (correctionParent) {
    return {
      action: "Approve new Revision",
      separateAllowed: allowSeparate,
      description: allowSeparate
        ? "Save this correction as the active Revision of the same Asset, or keep it as a separate Asset such as a color variant. The previous Revision and Source remain unchanged."
        : "Make this AI Edit the active Revision of the same Asset. Existing exports stay bound to their original Revision.",
    };
  }
  return variantReferenceRevisionId === undefined
    ? {
        action: "Approve new Asset",
        separateAllowed: false,
        description:
          "Save this Candidate as a new Asset and its first Revision. The original Source and other Candidates remain unchanged.",
      }
    : {
        action: "Approve separate Asset",
        separateAllowed: false,
        description:
          "Save this independent Variant as its own Asset and first Revision, not a new Revision of the reference Asset. The reference remains unchanged.",
      };
}

function ApprovalActions({
  action,
  input,
  separate,
  failed,
  disabled,
  onApprove,
}: {
  action: string;
  input: ApprovalInput;
  separate?: ApprovalInput;
  failed?: ApprovalInput;
  disabled: boolean;
  onApprove: (request: ApprovalInput) => void;
}) {
  const failedSeparate =
    separate !== undefined &&
    failed !== undefined &&
    failed.correctionParent === undefined;
  return (
    <>
      {separate && (
        <Button
          type="button"
          variant="secondary"
          disabled={disabled}
          onClick={() => {
            onApprove(separate);
          }}
        >
          {failedSeparate ? "Retry approval" : "Approve separate Asset"}
        </Button>
      )}
      <Button
        type="button"
        disabled={disabled}
        onClick={() => {
          onApprove(input);
        }}
      >
        {failed && !failedSeparate ? "Retry approval" : action}
      </Button>
    </>
  );
}

function ApprovalTriggerButton({
  saved,
  label,
  variant,
  className,
  disabled,
}: {
  saved: boolean;
  label: string;
  variant: "default" | "secondary";
  className?: string;
  disabled: boolean;
}) {
  return (
    <DialogTrigger
      render={
        <Button
          type="button"
          variant={saved ? "secondary" : variant}
          className={className}
          disabled={disabled}
        />
      }
    >
      {saved ? "Approved" : label}
    </DialogTrigger>
  );
}

export function CandidateApproval({
  assets,
  projects,
  catalog,
  projectId,
  candidate,
  selection,
  png,
  incompleteTurn = false,
  approvedRevision,
  correctionParent,
  allowSeparate = true,
  variantReferenceRevisionId,
  triggerLabel = "Review approval",
  triggerVariant = "secondary",
  triggerClassName,
}: {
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
  approvedRevision?: Project["generationRecords"][number]["approvedRevision"];
}) {
  const queries = useQueryClient();
  const approve = useMutation(
    assets.approve.mutationOptions({
      networkMode: "always",
      retry: false,
      onSuccess: async () => {
        await queries.invalidateQueries({
          queryKey: projects.current.queryOptions().queryKey,
        });
        if (catalog) {
          await queries.invalidateQueries({
            queryKey: catalog.list.queryKey({ input: { projectId } }),
          });
        }
      },
    })
  );
  const preview = selection?.preview;
  const input = approvalRequest(
    projectId,
    candidate,
    selection,
    correctionParent
  );
  const saved = approve.data
    ? {
        assetId: approve.data.assetId,
        revisionId: approve.data.revisionId,
        sha256: approve.data.revision.sha256,
      }
    : approvedRevision;
  const target = preview?.settings.targetSize ?? candidate;
  const image = preview?.targetPng ?? png;
  const { action, description, separateAllowed } = approvalCopy(
    correctionParent,
    variantReferenceRevisionId,
    allowSeparate
  );
  return (
    <Dialog
      onOpenChange={(_open, event) => {
        if (approve.isPending) {
          event.cancel();
        }
      }}
    >
      <ApprovalTriggerButton
        saved={Boolean(saved)}
        label={triggerLabel}
        variant={triggerVariant}
        className={triggerClassName}
        disabled={image === undefined}
      />
      <DialogContent showCloseButton={!approve.isPending}>
        <DialogHeader>
          <DialogTitle>{action}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <ApprovalPreview image={image} correctionParent={correctionParent} />
        <p>
          {target.width} × {target.height} px
        </p>
        <p className="text-caption font-mono break-all">
          Candidate {candidate.resultId}
        </p>
        <p className="text-caption font-mono break-all">
          Source {candidate.sourceId}
        </p>
        {variantReferenceRevisionId !== undefined && (
          <p className="text-caption font-mono break-all">
            Reference Revision {variantReferenceRevisionId}
          </p>
        )}
        {incompleteTurn && (
          <output>
            Verified Candidate / turn not completed. Approval does not change
            the Generation Attempt outcome.
          </output>
        )}
        <ApprovalStatus
          pending={approve.isPending}
          error={approve.error}
          saved={saved}
          expectedHash={preview?.targetSha256 ?? candidate.sha256}
        />
        <DialogFooter>
          <DialogClose
            render={<Button variant="secondary" disabled={approve.isPending} />}
          >
            {saved ? "Close" : "Cancel"}
          </DialogClose>
          {!saved && (
            <ApprovalActions
              action={action}
              input={input}
              separate={
                separateAllowed
                  ? approvalRequest(projectId, candidate, selection)
                  : undefined
              }
              failed={approve.isError ? approve.variables : undefined}
              disabled={approve.isPending || image === undefined}
              onApprove={(request) => {
                approve.mutate(request);
              }}
            />
          )}
        </DialogFooter>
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
  // A later Revision replaced the source of this still unapproved AI Edit.
  const superseded =
    editSource !== undefined &&
    generationRecords.some(
      (entry) =>
        entry.approvedRevision?.revisionId === editSource.revisionId &&
        entry.activeRevision === false
    ) &&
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
  if (record.isError) {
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
  if (!record.isSuccess || (editSource !== undefined && !previous.isSuccess)) {
    return <output>Checking approval inputs…</output>;
  }
  return (
    <CandidateApproval
      {...props}
      correctionParent={
        editSource && previous.isSuccess
          ? { identity: editSource, png: previous.data }
          : undefined
      }
      allowSeparate={editSource === undefined}
    />
  );
}
