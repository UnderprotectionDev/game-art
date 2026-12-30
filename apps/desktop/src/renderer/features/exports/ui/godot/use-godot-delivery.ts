import { godotTargetErrorSchema } from "@gameartcraft/contracts";
import type { GodotDeliveryInput } from "@gameartcraft/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { QueryKey, UseQueryResult } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useEffect } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { errorCode } from "../export-flow";
import type { CheckResults, Delivery, DeliveryKind } from "./delivery-kind";

const localRead = { networkMode: "always", retry: false } as const;

/** How every delivery looks at the files at its paths. */
export const lookAtFiles = {
  ...localRead,
  gcTime: 0,
  // The effect below looks again; Query only notices a hidden window.
  refetchOnWindowFocus: false,
} as const;

/** The one look at the saved target that every Godot surface shares. */
export function godotTargetQuery(
  exports: Pick<CoreQueryUtils["exports"], "godotTarget">,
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

export function godotErrorMessage(
  errors: DeliveryKind["errors"],
  error: unknown
) {
  const code = errorCode(error);
  return typeof code === "string" && Object.hasOwn(errors, code)
    ? errors[code].message
    : "Something went wrong. Try again.";
}

/** Whether another look at the saved Godot project can help. */
export const isTargetError = (error: unknown) =>
  godotTargetErrorSchema.safeParse(errorCode(error)).success;

type Task =
  | { kind: "start"; begin: () => Promise<Delivery> }
  | { kind: "finish"; delivery: Delivery }
  | { kind: "return"; deliveryId: string };

interface Run {
  /** The core call that runs now, or ran last. */
  call: "start" | "advance" | "return";
  /** The delivery on its way, once it is recorded. */
  delivery?: Delivery;
  /** Go back after the running step. */
  stopping: boolean;
  /** The screen is gone. The next step isn't started. */
  left: boolean;
}

/** The core's procedures for one kind of delivery. */
interface DeliveryCalls {
  advance: (input: GodotDeliveryInput) => Promise<Delivery>;
  giveBack: (input: GodotDeliveryInput) => Promise<Delivery>;
  /** Left out where the user has nothing to record. */
  recordCheck?: (
    input: GodotDeliveryInput & { results: CheckResults }
  ) => Promise<unknown>;
  showDelivery: (input: GodotDeliveryInput) => Promise<boolean>;
}

/** The delivery this screen moves on. A delivery that nobody moves on stays
 * `open` in the core. */
export function useGodotDelivery(
  projectId: string,
  /** What is at the paths, and the key that looks again. */
  look: Pick<UseQueryResult, "error" | "isError" | "dataUpdatedAt">,
  lookKey: QueryKey,
  { advance, giveBack, recordCheck, showDelivery }: DeliveryCalls
) {
  const queries = useQueryClient();
  const run = useCreateStore<Run>({
    call: "start",
    stopping: false,
    left: false,
  });
  useEffect(() => {
    run.setState((state) => ({ ...state, left: false }));
    return () => {
      run.setState((state) => ({ ...state, left: true }));
    };
  }, [run]);
  const put = (delivery: Delivery) => {
    run.setState((state) => ({ ...state, delivery }));
    return delivery;
  };
  const refresh = async () => {
    await queries.invalidateQueries({ queryKey: lookKey });
  };
  const step = async (kind: "advance" | "return", deliveryId: string) => {
    run.setState((state) => ({ ...state, call: kind }));
    const call = kind === "advance" ? advance : giveBack;
    return put(await call({ projectId, deliveryId }));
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
        call: "start",
        stopping: false,
        delivery: task.kind === "finish" ? task.delivery : undefined,
      }));
      let delivery =
        task.kind === "start"
          ? put(await task.begin())
          : await step("advance", task.delivery.deliveryId);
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
    // Only the core's own look tells what is on the disk now.
    onSettled: refresh,
  });
  const { isPending } = deliver;
  useEffect(() => {
    const lookAgain = () => {
      if (!isPending) {
        void queries.invalidateQueries({ queryKey: lookKey });
      }
    };
    window.addEventListener("focus", lookAgain);
    return () => {
      window.removeEventListener("focus", lookAgain);
    };
  }, [isPending, lookKey, queries]);
  const check = useMutation({
    networkMode: "always",
    mutationFn: async (checked: {
      deliveryId: string;
      results: CheckResults;
    }) => {
      await recordCheck?.({ projectId, ...checked });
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
  const { call, stopping, delivery: running } = useSelector(run);
  const begin = (task: Task) => {
    show.reset();
    check.reset();
    deliver.mutate(task);
  };
  return {
    look,
    /** The files moved on and the look after it failed, so `look` is old. */
    outdated:
      !isPending && look.isError && look.dataUpdatedAt < deliver.submittedAt,
    deliver,
    call,
    check,
    show,
    stopping,
    /** This screen moves a delivery on right now. */
    writing: isPending && deliver.variables.kind !== "return",
    running,
    start: (record: () => Promise<Delivery>) => {
      begin({ kind: "start", begin: record });
    },
    finish: (delivery: Delivery) => {
      begin({ kind: "finish", delivery });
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
