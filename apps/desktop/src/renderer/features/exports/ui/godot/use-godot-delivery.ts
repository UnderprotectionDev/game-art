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

type Task =
  | { kind: "start"; input: StartGodotClipInput }
  | { kind: "finish"; delivery: GodotClipDelivery }
  | { kind: "return"; deliveryId: string };

interface Run {
  /** The core call that runs now, or ran last. */
  call: "start" | "advance" | "return";
  /** The delivery on its way, once it is recorded. */
  delivery?: GodotClipDelivery;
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
    // The effect below looks again; Query only notices a hidden window.
    refetchOnWindowFocus: false,
  });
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
  const put = (delivery: GodotClipDelivery) => {
    run.setState((state) => ({ ...state, delivery }));
    return delivery;
  };
  const refresh = async () => {
    await queries.invalidateQueries({ queryKey: exports.godotClip.key() });
  };
  const step = async (kind: "advance" | "return", deliveryId: string) => {
    run.setState((state) => ({ ...state, call: kind }));
    const call =
      kind === "advance" ? exports.advanceGodotClip : exports.returnGodotClip;
    return put(await call.call({ projectId, deliveryId }));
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
          ? put(await exports.startGodotClip.call(task.input))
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
  const view = useQuery(options);
  const { isPending } = deliver;
  useEffect(() => {
    const lookAgain = () => {
      if (!isPending) {
        void queries.invalidateQueries({ queryKey: exports.godotClip.key() });
      }
    };
    window.addEventListener("focus", lookAgain);
    return () => {
      window.removeEventListener("focus", lookAgain);
    };
  }, [exports, isPending, queries]);
  const check = useMutation({
    networkMode: "always",
    mutationFn: async (checked: Omit<RecordGodotCheckInput, "projectId">) => {
      await exports.recordGodotCheck.call({ projectId, ...checked });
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
    view,
    /** The files moved on and the look after it failed, so `view` is old. */
    outdated:
      !isPending && view.isError && view.dataUpdatedAt < deliver.submittedAt,
    deliver,
    call,
    check,
    show,
    stopping,
    /** This screen moves a delivery on right now. */
    writing: isPending && deliver.variables.kind !== "return",
    running,
    /** Delivers over what the user sees in this view. */
    start: (
      { disk, seen }: Pick<GodotClipView, "disk" | "seen">,
      timing: StartGodotClipInput["timing"] = "clip"
    ) => {
      const replaces = disk.kind === "new" ? null : disk.deliveryId;
      begin({ kind: "start", input: { ...input, replaces, seen, timing } });
    },
    finish: (delivery: GodotClipDelivery) => {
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
