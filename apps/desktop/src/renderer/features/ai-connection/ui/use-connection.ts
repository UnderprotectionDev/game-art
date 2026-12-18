import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { useCodexLogin } from "./use-codex-login";
import { useOnline } from "./use-online";

// One observer for the lifetime of the worker connection, not the page.
// Leaving diagnostics neither cancels login nor resets generation evidence.
export function useConnection(
  codex: CoreQueryUtils["codex"],
  chooseExecutable: () => Promise<boolean>,
  activeJobs?: boolean
) {
  const online = useOnline();
  const queryClient = useQueryClient();
  const enabledQuery = useQuery(
    codex.enabled.queryOptions({
      retry: false,
      networkMode: "always",
      staleTime: Number.POSITIVE_INFINITY,
    })
  );
  const enabled = enabledQuery.data;
  const diagnosis = useQuery(
    codex.diagnose.queryOptions({
      retry: false,
      networkMode: "always",
      staleTime: Number.POSITIVE_INFINITY,
      enabled: online && enabled === true,
      refetchOnReconnect: "always",
    })
  );
  const observed = useQuery(
    codex.currentDiagnosis.queryOptions({
      retry: false,
      networkMode: "always",
      refetchInterval: (query) => {
        const newDiagnosis =
          enabled === true &&
          query.state.status !== "error" &&
          query.state.dataUpdatedAt < diagnosis.dataUpdatedAt;
        return diagnosis.isFetching || newDiagnosis || activeJobs === true
          ? 500
          : 30_000;
      },
    })
  );
  const { refetch: refetchDiagnosis } = diagnosis;
  const { refetch: refetchObserved } = observed;
  const recheck = useCallback(async () => {
    if (enabled === true && online) {
      await refetchDiagnosis({ cancelRefetch: false });
      await refetchObserved();
    }
  }, [enabled, online, refetchDiagnosis, refetchObserved]);
  const toggle = useMutation(
    codex.setEnabled.mutationOptions({
      networkMode: "always",
      onSuccess: async (value) => {
        await queryClient.invalidateQueries({
          queryKey: codex.diagnose.queryOptions().queryKey,
          refetchType: "none",
        });
        queryClient.setQueryData(codex.enabled.queryKey(), value);
        if (value && online) {
          await refetchDiagnosis({ cancelRefetch: false });
        }
        await refetchObserved();
      },
      onError: async () => {
        await enabledQuery.refetch();
      },
    })
  );
  const login = useCodexLogin(codex, recheck);
  const selection = useMutation({
    mutationFn: chooseExecutable,
    onSuccess: async (selected) => {
      if (selected) {
        await recheck();
      }
    },
  });
  const waitingForObservation =
    enabled === true &&
    diagnosis.isSuccess &&
    !observed.isError &&
    observed.dataUpdatedAt < diagnosis.dataUpdatedAt;
  const checking =
    enabledQuery.isPending ||
    toggle.isPending ||
    (enabled === true &&
      (diagnosis.isFetching || selection.isPending || waitingForObservation));
  const failed =
    enabledQuery.isError ||
    (enabled === true && (diagnosis.isError || observed.isError));
  const result = observed.data ?? undefined;
  const checked =
    enabled === true && online && !checking && !login.pending && !failed
      ? result
      : undefined;
  return {
    enabled,
    toggle,
    online,
    checking,
    failed,
    version: [checked, result, diagnosis.data].find(Boolean)?.version,
    previous: diagnosis.data,
    checked,
    login,
    selection,
    recheck,
    refreshObservation: refetchObserved,
    checkedAt: diagnosis.dataUpdatedAt,
  };
}

export type ConnectionState = ReturnType<typeof useConnection>;
