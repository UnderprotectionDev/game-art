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
import { useMutation, useQueryClient } from "@tanstack/react-query";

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
  correctionParent?: CorrectionParent,
  variantReferenceRevisionId?: string
) {
  if (correctionParent) {
    return {
      action: "Approve new Revision",
      description:
        "Save this correction as the active Revision of the same Asset, or keep it as a separate Asset such as a color variant. The previous Revision and Source remain unchanged.",
    };
  }
  return variantReferenceRevisionId === undefined
    ? {
        action: "Approve new Asset",
        description:
          "Save this Candidate as a new Asset and its first Revision. The original Source and other Candidates remain unchanged.",
      }
    : {
        action: "Approve separate Asset",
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
  const { action, description } = approvalCopy(
    correctionParent,
    variantReferenceRevisionId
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
                correctionParent &&
                approvalRequest(projectId, candidate, selection)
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
