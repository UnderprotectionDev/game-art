import type { CodexLoginStatus, contract } from "@gameartcraft/contracts";
import type { ContractRouterClient } from "@orpc/contract";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

export function useCodexLogin(
  codex: ContractRouterClient<typeof contract>["codex"],
  connectionId: number,
  recheck: () => Promise<unknown>
) {
  const queryClient = useQueryClient();
  const key = ["codex-login", connectionId];
  const login = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) =>
      await codex.loginStatus(undefined, { signal }),
    retry: false,
    refetchInterval: (query) => (query.state.data === "pending" ? 250 : false),
  });
  const updateStatus = (status: CodexLoginStatus) => {
    queryClient.setQueryData(key, status);
  };
  const start = useMutation({
    mutationFn: async () => await codex.startLogin(),
    onSuccess: updateStatus,
    onError: async () => {
      await login.refetch();
    },
  });
  const cancel = useMutation({
    mutationFn: async () => await codex.cancelLogin(),
    onSuccess: updateStatus,
  });
  const status = login.data;
  useEffect(() => {
    if (
      status === "completed" ||
      status === "cancelled" ||
      status === "failed"
    ) {
      void recheck();
    }
  }, [status, recheck]);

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
