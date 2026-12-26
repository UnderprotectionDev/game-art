import {
  godotDeliveryErrors,
  godotDeliveryErrorSchema,
  godotTargetErrors,
} from "@gameartcraft/contracts";
import type { GodotTarget, WritePngInput } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Spinner } from "@gameartcraft/ui/components/spinner";
import { formatPath } from "@gameartcraft/ui/lib/data-format";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { shortId } from "../../editor/ui/workspace/editor-env";
import { fileName, folderName } from "./export-data";
import type { ExportQueries } from "./export-data";
import { errorCode } from "./export-flow";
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
    godotError(plan.error, "Could not prepare the Godot path. Try again.");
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
    handleDeliver: () => {
      choose.reset();
      deliver.mutate(input);
    },
    handleRetry: () => {
      choose.reset();
      deliver.reset();
      void target.refetch();
      void plan.refetch();
    },
  };
}

/** The Project's fixed Godot folder and the delivery of one approved Revision. */
export function GodotDeliverySection({
  exports,
  input,
  revision,
  chooseGodotRoot,
  disabled,
  onDelivered,
}: {
  exports: GodotQueries;
  input: WritePngInput;
  revision: string;
  chooseGodotRoot: () => Promise<string | null>;
  disabled: boolean;
  onDelivered: (exportId: string) => void;
}) {
  const godot = useGodotDelivery(exports, input, chooseGodotRoot, onDelivered);
  const { ready, plan, root } = godot;
  const delivered = plan?.state.kind === "delivered" ? plan.state : undefined;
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
          {delivered && (
            <p>
              Already delivered as {shortId("E", delivered.exportId)}. This file
              stays unchanged.
            </p>
          )}
          <Button
            aria-busy={godot.delivering}
            disabled={
              disabled ||
              godot.busy ||
              plan === undefined ||
              delivered !== undefined
            }
            onClick={godot.handleDeliver}
          >
            {godot.delivering ? (
              <>
                <Spinner aria-hidden="true" />
                Delivering…
              </>
            ) : (
              `Deliver ${revision} to Godot`
            )}
          </Button>
          <p>
            Godot imports new files when its editor has focus. GameArtCraft
            verifies the written PNG, not the import.
          </p>
        </>
      )}
    </section>
  );
}
