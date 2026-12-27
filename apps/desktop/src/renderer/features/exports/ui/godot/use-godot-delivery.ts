import {
  godotClipErrors,
  godotTargetErrorSchema,
} from "@gameartcraft/contracts";
import type {
  GodotClipDelivery,
  GodotClipError,
  GodotClipInput,
  GodotClipView,
  GodotDeliveryInput,
  RecordGodotCheckInput,
  StartGodotClipInput,
} from "@gameartcraft/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useEffect } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { errorCode } from "../export-flow";

const localRead = { networkMode: "always", retry: false } as const;

export function godotTargetQuery(
  exports: CoreQueryUtils["exports"],
  projectId: string
) {
  return exports.godotTarget.queryOptions({
    input: { projectId },
    ...localRead,
    refetchOnMount: "always",
    // A folder that goes missing must not close a delivery on screen.
    refetchOnWindowFocus: false,
  });
}

function knownCode(error: unknown): GodotClipError | undefined {
  const code = errorCode(error);
  return typeof code === "string" && Object.hasOwn(godotClipErrors, code)
    ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The line above checked the key.
      (code as GodotClipError)
    : undefined;
}

export function godotErrorMessage(error: unknown) {
  const code = knownCode(error);
  return code === undefined
    ? "Something went wrong. Try again."
    : godotClipErrors[code].message;
}

/** Whether another look at the saved Godot project can help. */
export const isTargetError = (error: unknown) =>
  godotTargetErrorSchema.safeParse(errorCode(error)).success;

/** The view with what one step returned, until the core is asked again. */
function withDelivery(
  view: GodotClipView,
  delivery: GodotClipDelivery
): GodotClipView {
  const { deliveryId, status, replaces } = delivery;
  const at = view.deliveries.findIndex(
    (known) => known.deliveryId === deliveryId
  );
  let disk: GodotClipView["disk"] = { kind: "new" };
  if (status !== "returned") {
    disk = { kind: status, deliveryId };
  } else if (replaces !== null) {
    disk = { kind: "delivered", deliveryId: replaces };
  }
  return {
    ...view,
    disk,
    deliveries:
      at === -1
        ? [delivery, ...view.deliveries]
        : view.deliveries.with(at, delivery),
  };
}

type Task =
  | { kind: "start"; input: StartGodotClipInput }
  | { kind: "finish" | "return"; deliveryId: string };

interface Run {
  /** The delivery on its way, once it is recorded. */
  deliveryId?: string;
  /** Go back after the running step. */
  stopping: boolean;
  /** The screen is gone. The next step isn't started. */
  left: boolean;
}

/** One clip's Godot path: what is there, and the delivery this screen moves
 * on. A delivery that nobody moves on stays `open` in the core. */
export function useGodotDelivery(
  exports: CoreQueryUtils["exports"],
  input: GodotClipInput,
  showDelivery: (input: GodotDeliveryInput) => Promise<boolean>
) {
  const { projectId } = input;
  const queries = useQueryClient();
  const options = exports.godotClip.queryOptions({
    input,
    ...localRead,
    gcTime: 0,
  });
  const view = useQuery(options);
  const run = useCreateStore<Run>({ stopping: false, left: false });
  useEffect(() => {
    run.setState((state) => ({ ...state, left: false }));
    return () => {
      run.setState((state) => ({ ...state, left: true }));
    };
  }, [run]);
  const put = (delivery: GodotClipDelivery) => {
    queries.setQueryData(options.queryKey, (known) =>
      known === undefined ? known : withDelivery(known, delivery)
    );
  };
  const refresh = async () => {
    await queries.invalidateQueries({ queryKey: exports.godotClip.key() });
  };
  const step = async (kind: "advance" | "return", deliveryId: string) => {
    const call =
      kind === "advance" ? exports.advanceGodotClip : exports.returnGodotClip;
    const delivery = await call.call({ projectId, deliveryId });
    put(delivery);
    return delivery;
  };
  const deliver = useMutation({
    networkMode: "always",
    mutationFn: async (task: Task) => {
      if (task.kind === "return") {
        await step("return", task.deliveryId);
        return;
      }
      run.setState((state) => ({
        ...state,
        stopping: false,
        deliveryId: task.kind === "finish" ? task.deliveryId : undefined,
      }));
      let delivery: GodotClipDelivery;
      if (task.kind === "start") {
        delivery = await exports.startGodotClip.call(task.input);
        put(delivery);
        const { deliveryId } = delivery;
        run.setState((state) => ({ ...state, deliveryId }));
      } else {
        delivery = await step("advance", task.deliveryId);
      }
      while (delivery.status === "open") {
        const { stopping, left } = run.get();
        if (stopping) {
          // oxlint-disable-next-line eslint/no-await-in-loop -- The last step.
          await step("return", delivery.deliveryId);
          return;
        }
        if (left || delivery.failure !== null) {
          return;
        }
        // oxlint-disable-next-line eslint/no-await-in-loop -- The files are written in order.
        delivery = await step("advance", delivery.deliveryId);
      }
    },
    onSettled: refresh,
  });
  const check = useMutation({
    networkMode: "always",
    mutationFn: async (checked: Omit<RecordGodotCheckInput, "projectId">) => {
      put(await exports.recordGodotCheck.call({ projectId, ...checked }));
    },
    onSettled: refresh,
  });
  const show = useMutation({
    networkMode: "always",
    mutationFn: async (deliveryId: string) => {
      if (!(await showDelivery({ projectId, deliveryId }))) {
        throw new Error("The file manager didn't open");
      }
    },
  });
  const { stopping, deliveryId } = useSelector(run);
  const begin = (task: Task) => {
    show.reset();
    check.reset();
    deliver.mutate(task);
  };
  return {
    view,
    deliver,
    check,
    show,
    stopping,
    /** This screen moves a delivery on right now. */
    writing: deliver.isPending && deliver.variables.kind !== "return",
    writingId: deliveryId,
    start: (
      replaces: string | null,
      timing: StartGodotClipInput["timing"] = "clip"
    ) => {
      begin({ kind: "start", input: { ...input, replaces, timing } });
    },
    finish: (id: string) => {
      begin({ kind: "finish", deliveryId: id });
    },
    goBack: (id: string) => {
      begin({ kind: "return", deliveryId: id });
    },
    stop: () => {
      run.setState((state) => ({ ...state, stopping: true }));
    },
  };
}
export type GodotDelivery = ReturnType<typeof useGodotDelivery>;
