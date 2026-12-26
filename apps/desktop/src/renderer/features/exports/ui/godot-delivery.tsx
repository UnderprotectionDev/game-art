import {
  godotDeliveryErrors,
  godotDeliveryErrorSchema,
  godotTargetErrors,
} from "@gameartcraft/contracts";
import type {
  DeliverToGodotInput,
  GodotDeliveryPlan,
  GodotTarget,
  WritePngInput,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Spinner } from "@gameartcraft/ui/components/spinner";
import { formatPath } from "@gameartcraft/ui/lib/data-format";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { RevisionEntry } from "../../candidates/ui/import-session";
import { shortId } from "../../editor/ui/workspace/editor-env";
import {
  fileName,
  folderName,
  revisionLabel,
  useExportRevision,
} from "./export-data";
import type { ExportQueries } from "./export-data";
import { errorCode } from "./export-flow";
import { ExportArt } from "./export-preview";
import type { ExportFrame } from "./export-preview";
import { PathStatus, SavePath } from "./export-rail";

type GodotQueries = ExportQueries["exports"];
type ReadyTarget = Extract<GodotTarget, { status: "ready" }>;

function godotError(error: unknown, fallback: string) {
  if (error === null) {
    return null;
  }
  const code = godotDeliveryErrorSchema.safeParse(errorCode(error));
  return code.success ? godotDeliveryErrors[code.data].message : fallback;
}

function versionLabel({ godotVersion, tested }: ReadyTarget) {
  if (godotVersion === null) {
    return "Godot 4 · version not stated in project.godot";
  }
  return `Godot ${godotVersion} · ${tested ? "tested version" : "not a tested version"}`;
}

const localRead = {
  networkMode: "always",
  retry: false,
  refetchOnMount: "always",
} as const;

function targetOptions(exports: GodotQueries, projectId: string) {
  return exports.godotTarget.queryOptions({
    input: { projectId },
    ...localRead,
  });
}

/** The `res://` path of a written file, when it is in the fixed folder. */
export function useGodotResPath(
  exports: GodotQueries,
  projectId: string,
  path: string | undefined
) {
  const { data: target } = useQuery({
    ...targetOptions(exports, projectId),
    enabled: path !== undefined,
  });
  return path !== undefined &&
    target?.status === "ready" &&
    folderName(path).slice(0, -1) === target.deliveryFolder
    ? `${target.resFolder}/${fileName(path)}`
    : undefined;
}

function useGodotDelivery(
  exports: GodotQueries,
  input: WritePngInput,
  chooseGodotRoot: () => Promise<string | null>,
  onDelivered: (exportId: string) => void
) {
  const { projectId } = input;
  const queryClient = useQueryClient();
  const target = useQuery(targetOptions(exports, projectId));
  const plan = useQuery(
    exports.planGodotDelivery.queryOptions({
      input,
      ...localRead,
      enabled: target.data?.status === "ready",
    })
  );
  const choose = useMutation({
    networkMode: "always",
    gcTime: 0,
    mutationFn: async () =>
      (await chooseGodotRoot()) === null
        ? null
        : await exports.saveGodotTarget.call({ projectId }),
    onSuccess: async (saved) => {
      if (saved === null) {
        return;
      }
      queryClient.setQueryData(
        exports.godotTarget.queryKey({ input: { projectId } }),
        saved
      );
      await queryClient.invalidateQueries({
        queryKey: exports.planGodotDelivery.key(),
      });
    },
  });
  const deliver = useMutation({
    ...exports.deliverToGodot.mutationOptions(),
    networkMode: "always",
    gcTime: 0,
    onSettled: async () => {
      await Promise.all(
        [exports.godotTarget, exports.planGodotDelivery, exports.list].map(
          async (query) => {
            await queryClient.invalidateQueries({ queryKey: query.key() });
          }
        )
      );
    },
    onSuccess: async ({ receipt }) => {
      await queryClient.invalidateQueries({ queryKey: exports.list.key() });
      onDelivered(receipt.exportId);
    },
  });
  const ready = target.data?.status === "ready" ? target.data : undefined;
  const unavailable =
    target.data?.status === "unavailable"
      ? godotTargetErrors[target.data.reason].message
      : null;
  const error =
    godotError(
      choose.error,
      "Could not choose the Godot project. Try again."
    ) ??
    godotError(deliver.error, "Could not deliver the PNG. Try again.") ??
    godotError(target.error, "Could not read the Godot project. Try again.") ??
    unavailable ??
    godotError(plan.error, "Could not prepare the Godot path. Try again.") ??
    (plan.data?.state.kind === "changed"
      ? godotDeliveryErrors.FILE_CHANGED.message
      : null);
  return {
    loading: target.isPending,
    root: target.data?.status === "unset" ? undefined : target.data?.root,
    ready,
    plan: ready && plan.data,
    error,
    busy: choose.isPending || deliver.isPending,
    delivering: deliver.isPending,
    handleChoose: () => {
      deliver.reset();
      choose.mutate();
    },
    handleDeliver: (
      replaces: Pick<DeliverToGodotInput, "replacesExportId">
    ) => {
      choose.reset();
      deliver.mutate({ ...input, ...replaces });
    },
    handleRetry: () => {
      choose.reset();
      deliver.reset();
      void target.refetch();
      void plan.refetch();
    },
  };
}

/** What the plan allows for the selected Revision. */
function deliveryAction(
  plan: GodotDeliveryPlan | undefined,
  revisionId: string
) {
  const state = plan?.state;
  if (state?.kind === "changed") {
    return { verb: "Redeliver", blocked: true };
  }
  if (state?.kind !== "delivered") {
    return { verb: "Deliver", blocked: plan === undefined };
  }
  return state.revisionId === revisionId
    ? { verb: "Deliver", blocked: true, current: state }
    : { verb: "Redeliver", blocked: false, replaces: state };
}

/** The delivery at the path beside the Revision that would replace it. */
function RedeliveryComparison({
  orpc,
  projectId,
  revisions,
  delivered,
  revision,
  frame,
  file,
}: {
  orpc: ExportQueries;
  projectId: string;
  revisions: RevisionEntry[];
  delivered: { exportId: string; revisionId: string };
  revision: string;
  frame: ExportFrame;
  file: string;
}) {
  const entry = revisions.find(
    ({ approvedRevision }) =>
      approvedRevision.revisionId === delivered.revisionId
  );
  const { prepared, preview } = useExportRevision(orpc, projectId, entry);
  const exportId = shortId("E", delivered.exportId);
  const previous = revisionLabel(revisions, delivered.revisionId);
  return (
    <>
      <fieldset className="export-godot-compare" aria-label="Redelivery">
        <figure>
          <div>
            {entry && (
              <ExportArt
                frame={{
                  src: preview.data,
                  size: entry.revisionResult,
                  label: previous,
                  identity: delivered.exportId,
                  hd: prepared.data?.hd ?? false,
                }}
              />
            )}
          </div>
          <figcaption>
            <span>In Godot now</span>
            <strong>
              {previous} · {exportId}
            </strong>
          </figcaption>
        </figure>
        <figure>
          <div>
            <ExportArt frame={frame} />
          </div>
          <figcaption>
            <span>Redeliver</span>
            <strong>{revision} · not written</strong>
          </figcaption>
        </figure>
      </fieldset>
      <p>
        Only {file} is replaced. Its path, .import settings and the scenes that
        use it stay the same. Receipt {exportId} is kept.
      </p>
    </>
  );
}

/** The Project's fixed Godot folder and the delivery of one approved Revision. */
export function GodotDeliverySection({
  orpc,
  input,
  revision,
  revisions,
  frame,
  chooseGodotRoot,
  disabled,
  onDelivered,
}: {
  orpc: ExportQueries;
  input: WritePngInput;
  revision: string;
  revisions: RevisionEntry[];
  frame: ExportFrame;
  chooseGodotRoot: () => Promise<string | null>;
  disabled: boolean;
  onDelivered: (exportId: string) => void;
}) {
  const godot = useGodotDelivery(
    orpc.exports,
    input,
    chooseGodotRoot,
    onDelivered
  );
  const { ready, plan, root } = godot;
  const { verb, blocked, current, replaces } = deliveryAction(
    plan,
    input.revisionId
  );
  return (
    <section className="export-godot" aria-label="Godot project">
      <header>
        <h2>Godot project</h2>
        {root !== undefined && (
          <Button
            variant="secondary"
            size="sm"
            disabled={godot.busy}
            onClick={godot.handleChoose}
          >
            Change…
          </Button>
        )}
      </header>
      {godot.error !== null && (
        <div className="export-godot-error">
          <p role="alert">{godot.error}</p>
          <Button
            variant="secondary"
            size="sm"
            disabled={godot.busy}
            onClick={godot.handleRetry}
          >
            Check again
          </Button>
        </div>
      )}
      {root === undefined ? (
        <>
          <p>
            Choose the folder that contains project.godot once. Every delivery
            goes to res://gameartcraft in that project.
          </p>
          <Button
            variant="secondary"
            disabled={godot.loading || godot.busy}
            onClick={godot.handleChoose}
          >
            Choose Godot project…
          </Button>
        </>
      ) : (
        <p title={root}>{formatPath(root, 64)}</p>
      )}
      {ready && (
        <>
          <PathStatus tone={ready.tested ? "success" : "warning"}>
            {versionLabel(ready)}
          </PathStatus>
          <SavePath path={plan?.resPath} fallback={ready.resFolder} />
          {plan && replaces && (
            <RedeliveryComparison
              orpc={orpc}
              projectId={input.projectId}
              revisions={revisions}
              delivered={replaces}
              revision={revision}
              frame={frame}
              file={fileName(plan.path)}
            />
          )}
          {current && (
            <p>
              Already delivered as {shortId("E", current.exportId)}. This file
              stays unchanged.
            </p>
          )}
          <Button
            aria-busy={godot.delivering}
            disabled={disabled || godot.busy || blocked}
            onClick={() => {
              godot.handleDeliver({ replacesExportId: replaces?.exportId });
            }}
          >
            {godot.delivering ? (
              <>
                <Spinner aria-hidden="true" />
                Delivering…
              </>
            ) : (
              `${verb} ${revision} to Godot`
            )}
          </Button>
          <p>
            Godot imports written files when its editor has focus. GameArtCraft
            verifies the written PNG, not the import.
          </p>
        </>
      )}
    </section>
  );
}
