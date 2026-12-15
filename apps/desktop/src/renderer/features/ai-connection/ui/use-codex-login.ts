import type { CodexLoginStatus } from "@gameartcraft/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";

export function useCodexLogin(
  codex: CoreQueryUtils["codex"],
  recheck: () => Promise<unknown>
) {
  const queryClient = useQueryClient();
  const login = useQuery(
    codex.loginStatus.queryOptions({
      retry: false,
      networkMode: "always",
      refetchInterval: (query) =>
        query.state.data === "pending" ? 250 : false,
    })
  );
  const updateStatus = (status: CodexLoginStatus) => {
    queryClient.setQueryData(codex.loginStatus.queryKey(), status);
  };
  const start = useMutation(
    codex.startLogin.mutationOptions({
      networkMode: "always",
      onSuccess: updateStatus,
      onError: async () => {
        await login.refetch();
      },
    })
  );
  const cancel = useMutation(
    codex.cancelLogin.mutationOptions({
      networkMode: "always",
      onSuccess: updateStatus,
    })
  );
  const status = login.data;
  useEffect(() => {
    const terminal =
      status === "completed" || status === "cancelled" || status === "failed";
    if (terminal && !start.isPending && !cancel.isPending) {
      void recheck();
    }
  }, [status, recheck, start.isPending, cancel.isPending]);

  const pending = status === "pending" || start.isPending || cancel.isPending;
  let message: string | undefined;
  if (start.isError) {
    message = "Could not start browser sign-in. Recheck and try again.";
  } else if (cancel.isError || login.isError) {
    message = "Could not verify the sign-in status. Recheck the connection.";
  } else if (start.isPending) {
    message = "Starting ChatGPT sign-in…";
  } else if (pending) {
    message =
      "Complete sign-in in your browser, or cancel to continue working locally.";
  } else if (status === "cancelled") {
    message = "Sign-in cancelled. You can try again.";
  } else if (status === "failed") {
    message =
      "Sign-in did not complete with a verified ChatGPT account. Recheck and try again.";
  }
  return {
    status,
    pending,
    message,
    start,
    cancel,
    refreshStatus: login.refetch,
  };
}
