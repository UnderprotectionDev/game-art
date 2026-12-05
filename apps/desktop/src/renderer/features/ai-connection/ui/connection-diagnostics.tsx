import type { CodexDiagnosis, contract } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import type { ContractRouterClient } from "@orpc/contract";
import { useMutation, useQuery } from "@tanstack/react-query";

import { useCodexLogin } from "./use-codex-login";

const messages: Record<CodexDiagnosis["status"], string> = {
  missingExecutable:
    "Codex executable not found. Install Codex or choose the installed executable, then recheck.",
  incompatibleProtocol:
    "Codex protocol is incompatible. Install or update to a supported Codex release, then recheck.",
  launchFailed:
    "Codex could not start. Check the executable and its permissions, or choose another installation.",
  initializeFailed:
    "Codex App-server could not initialize. Check your Codex setup and recheck.",
  processExited:
    "Codex App-server closed unexpectedly. Recheck the connection.",
  noSession:
    "No ChatGPT session. Sign in to Codex with your ChatGPT account, then recheck.",
  apiKeySession:
    "Codex is signed in with an API key. Sign in to Codex with your ChatGPT account instead, then recheck.",
  unsupportedAccount:
    "Codex is using an unsupported account or provider. Select the ChatGPT account in Codex, then recheck.",
  sessionExpired:
    "ChatGPT session expired or was rejected. Sign in again in Codex, then recheck.",
  accountCheckFailed:
    "Could not verify the Codex account. Check your network and Codex setup, then recheck.",
  chatgptSession: "ChatGPT session detected.",
};

const imageToolMessages: Record<CodexDiagnosis["imageToolStatus"], string> = {
  unknown:
    "Image tool availability is not verified. It will be verified with your first generation.",
  unavailable:
    "Image tool unavailable. Generation and AI Edit are unavailable. Recheck the connection.",
  verified:
    "Image tool verified in a turn. Availability is not guaranteed in every turn.",
};

function capabilityLabel(checked: CodexDiagnosis | undefined) {
  if (checked?.capabilityCheckFailed === true) {
    return "Could not check general image capability. Recheck the connection.";
  }
  const capability = checked?.imageGenerationCapability;
  if (capability === true) {
    return "Supported";
  }
  if (capability === false) {
    return "Unsupported";
  }
  return "Not checked";
}

function imageToolLabel(checked: CodexDiagnosis | undefined) {
  if (checked?.status !== "chatgptSession") {
    return "Not checked for a ChatGPT session.";
  }
  if (checked.capabilityCheckFailed) {
    return "Not checked. Recheck the connection before generation.";
  }
  return imageToolMessages[checked.imageToolStatus];
}

interface ConnectionDiagnosticsProps {
  client: Pick<ContractRouterClient<typeof contract>, "codex">;
  connectionId: number;
  chooseExecutable: () => Promise<boolean>;
}

function SignInActions({
  login,
  canSignIn,
  checking,
}: {
  login: ReturnType<typeof useCodexLogin>;
  canSignIn: boolean;
  checking: boolean;
}) {
  if (login.pending) {
    return (
      <Button
        disabled={login.start.isPending || login.cancel.isPending}
        onClick={() => {
          login.cancel.mutate();
        }}
        variant="secondary"
      >
        Cancel sign-in
      </Button>
    );
  }
  if (canSignIn) {
    return (
      <Button
        disabled={checking || login.status === undefined}
        onClick={() => {
          login.start.mutate();
        }}
      >
        Sign in with ChatGPT
      </Button>
    );
  }
  return null;
}

export function ConnectionDiagnostics({
  client,
  connectionId,
  chooseExecutable,
}: ConnectionDiagnosticsProps) {
  const diagnosis = useQuery({
    queryKey: ["codex-diagnosis", connectionId],
    queryFn: async ({ signal }) =>
      await client.codex.diagnose(undefined, { signal }),
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
  });
  const selection = useMutation({
    mutationFn: chooseExecutable,
    onSuccess: async (selected) => {
      if (selected) {
        await diagnosis.refetch();
      }
    },
  });
  const login = useCodexLogin(client.codex, connectionId, diagnosis.refetch);
  const checking = diagnosis.isFetching || selection.isPending || login.pending;
  const result = diagnosis.data;
  const checked = !checking && !diagnosis.isError ? result : undefined;
  const canSignIn = checked?.canSignIn === true;

  let message = "Checking Codex…";
  if (diagnosis.isError) {
    message = "Core diagnostic unavailable. Recheck the connection.";
  } else if (login.pending) {
    message = "ChatGPT sign-in pending.";
  } else if (checked !== undefined) {
    message = messages[checked.status];
  }

  return (
    <section aria-labelledby="ai-connection-heading" className="space-y-3">
      <h2 id="ai-connection-heading" className="text-xl font-semibold">
        AI Connection
      </h2>
      <div className="rounded-card bg-workbench-surface-quiet shadow-panel space-y-3 p-4">
        <output className="block" title={checked?.diagnosticId}>
          {message}
        </output>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
          <dt>Codex executable</dt>
          <dd
            className="truncate font-mono"
            title={result?.executable ?? undefined}
          >
            {result?.executable ?? "—"}
          </dd>
          <dt>CLI version</dt>
          <dd className="font-mono">{result?.version ?? "—"}</dd>
          <dt>General image capability</dt>
          <dd>{capabilityLabel(checked)}</dd>
          <dt>Image tool</dt>
          <dd>{imageToolLabel(checked)}</dd>
        </dl>
        {selection.isError && (
          <p role="alert">Could not open the file chooser. Try again.</p>
        )}
        {login.message !== undefined && (
          <output className="block">{login.message}</output>
        )}
        <div className="flex flex-wrap gap-2">
          <SignInActions
            login={login}
            canSignIn={canSignIn}
            checking={checking}
          />
          <Button
            disabled={checking}
            onClick={() => {
              selection.mutate();
            }}
            variant="secondary"
          >
            Choose Codex executable
          </Button>
          <Button
            disabled={checking}
            onClick={() => {
              void diagnosis.refetch();
              void login.refreshStatus();
            }}
          >
            Recheck
          </Button>
        </div>
      </div>
    </section>
  );
}
