import type { CodexDiagnosis } from "@gameartcraft/contracts";
import { Badge } from "@gameartcraft/ui/components/badge";
import { Button } from "@gameartcraft/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@gameartcraft/ui/components/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@gameartcraft/ui/components/collapsible";
import { Spinner } from "@gameartcraft/ui/components/spinner";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronDownIcon } from "lucide-react";

import type { CoreQueryUtils } from "../../../ipc/client";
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

// Tool status is meaningful only for a ChatGPT session whose capability check succeeded.
function checkedImageToolStatus(checked: CodexDiagnosis | undefined) {
  return checked?.status === "chatgptSession" && !checked.capabilityCheckFailed
    ? checked.imageToolStatus
    : undefined;
}

function imageToolLabel(checked: CodexDiagnosis | undefined) {
  if (checked?.status !== "chatgptSession") {
    return "Not checked for a ChatGPT session.";
  }
  const status = checkedImageToolStatus(checked);
  return status === undefined
    ? "Not checked. Recheck the connection before generation."
    : imageToolMessages[status];
}

function needsExecutable(status: CodexDiagnosis["status"] | undefined) {
  return (
    status === "missingExecutable" ||
    status === "launchFailed" ||
    status === "incompatibleProtocol"
  );
}

function SessionBadge({
  checking,
  checked,
}: {
  checking: boolean;
  checked: CodexDiagnosis | undefined;
}) {
  if (checking) {
    return (
      <Badge variant="processing">
        <Spinner aria-hidden="true" /> Checking
      </Badge>
    );
  }
  if (checked?.status === "chatgptSession") {
    return <Badge variant="success">Signed in</Badge>;
  }
  return <Badge variant="warning">Needs attention</Badge>;
}

function ConnectionDetails({
  result,
  checking,
  offerExecutable,
  choose,
}: {
  result: CodexDiagnosis | undefined;
  checking: boolean;
  offerExecutable: boolean;
  choose: () => void;
}) {
  return (
    <Collapsible className="rounded-card bg-workbench-surface-quiet shadow-panel">
      <CollapsibleTrigger
        render={
          <Button
            variant="ghost"
            className="group w-full justify-between px-4"
          />
        }
      >
        Connection details
        <ChevronDownIcon
          aria-hidden="true"
          className="text-workbench-muted-text group-aria-expanded:rotate-180"
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-3 px-4 pb-4">
        <dl className="text-label grid gap-2">
          <div>
            <dt className="text-workbench-muted-text">Codex executable</dt>
            <dd
              className="font-mono break-all select-text"
              title={result?.executable ?? undefined}
            >
              {result?.executable ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-workbench-muted-text">CLI version</dt>
            <dd className="font-mono">{result?.version ?? "—"}</dd>
          </div>
          {result && (
            <div>
              <dt className="text-workbench-muted-text">Diagnostic ID</dt>
              <dd className="font-mono break-all select-text">
                {result.diagnosticId}
              </dd>
            </div>
          )}
        </dl>
        {!offerExecutable && (
          <Button
            variant="secondary"
            size="compact"
            disabled={checking}
            onClick={choose}
          >
            Choose Codex executable
          </Button>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}

const imageToolBadges = {
  unavailable: { variant: "blocked", label: "Unavailable" },
  unknown: { variant: "warning", label: "Not verified" },
  verified: { variant: "outline", label: "Verified in a turn" },
} as const;

function ImageCapabilityCard({
  checked,
}: {
  checked: CodexDiagnosis | undefined;
}) {
  const toolStatus = checkedImageToolStatus(checked);
  const toolBadge =
    toolStatus === undefined ? undefined : imageToolBadges[toolStatus];
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Image generation</h2>
        </CardTitle>
        <CardDescription>
          Provider capability and tool verification are separate.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="text-data space-y-3">
          <div className="border-workbench-divider flex flex-wrap items-start justify-between gap-2 border-b pb-3">
            <dt className="text-workbench-muted-text">
              General image capability
            </dt>
            <dd className="min-w-0">
              {checked?.capabilityCheckFailed === true ? (
                <span className="text-workbench-warning text-label">
                  {capabilityLabel(checked)}
                </span>
              ) : (
                <Badge
                  variant={
                    checked?.imageGenerationCapability === false
                      ? "warning"
                      : "outline"
                  }
                >
                  {capabilityLabel(checked)}
                </Badge>
              )}
            </dd>
          </div>
          <div className="space-y-1">
            <dt className="flex flex-wrap items-center gap-2">
              <span className="text-workbench-muted-text">Image tool</span>
              {toolBadge && (
                <Badge variant={toolBadge.variant}>{toolBadge.label}</Badge>
              )}
            </dt>
            <dd className="text-label leading-5">{imageToolLabel(checked)}</dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}

interface ConnectionDiagnosticsProps {
  codex: CoreQueryUtils["codex"];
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

function useObservedDiagnosis(
  codex: CoreQueryUtils["codex"],
  initial: CodexDiagnosis | undefined,
  updatedAt: number
) {
  const observed = useQuery(
    codex.currentDiagnosis.queryOptions({
      retry: false,
      refetchInterval: 500,
      networkMode: "always",
    })
  );
  // An observation newer than the explicit diagnostic can also invalidate it
  // (e.g. account changed). Never show evidence from a previous session.
  return observed.dataUpdatedAt >= updatedAt
    ? (observed.data ?? undefined)
    : initial;
}

export function ConnectionDiagnostics({
  codex,
  chooseExecutable,
}: ConnectionDiagnosticsProps) {
  const diagnosis = useQuery(
    codex.diagnose.queryOptions({
      retry: false,
      networkMode: "always",
      staleTime: Number.POSITIVE_INFINITY,
    })
  );
  const result = useObservedDiagnosis(
    codex,
    diagnosis.data,
    diagnosis.dataUpdatedAt
  );
  const selection = useMutation({
    mutationFn: chooseExecutable,
    onSuccess: async (selected) => {
      if (selected) {
        await diagnosis.refetch();
      }
    },
  });
  const login = useCodexLogin(codex, diagnosis.refetch);
  const checking = diagnosis.isFetching || selection.isPending || login.pending;
  const checked = !checking && !diagnosis.isError ? result : undefined;
  const canSignIn = checked?.canSignIn === true;

  let message = checking ? "Checking Codex…" : "Recheck the connection.";
  if (diagnosis.isError) {
    message = "Core diagnostic unavailable. Recheck the connection.";
  } else if (login.pending) {
    message = "ChatGPT sign-in pending.";
  } else if (checked !== undefined) {
    message = messages[checked.status];
  }

  const offerExecutable = needsExecutable(result?.status);
  const choose = () => {
    selection.mutate();
  };
  const recheck = () => {
    void diagnosis.refetch();
    void login.refreshStatus();
  };

  return (
    <section aria-labelledby="ai-connection-heading" className="space-y-3">
      <header className="space-y-1">
        <h1
          id="ai-connection-heading"
          className="text-subhead leading-6 font-semibold"
        >
          AI Connection
        </h1>
        <p className="text-caption text-workbench-muted-text">
          Connect your existing ChatGPT account through Codex.
        </p>
      </header>
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>
            <h2>Codex session</h2>
          </CardTitle>
          <SessionBadge checking={checking} checked={checked} />
        </CardHeader>
        <CardContent className="space-y-2">
          <output
            className="text-body block leading-6"
            title={checked?.diagnosticId}
          >
            {message}
          </output>
          {selection.isError && (
            <p role="alert" className="text-workbench-danger-soft text-label">
              Could not open the file chooser. Try again.
            </p>
          )}
          {login.message !== undefined && (
            <output className="text-label text-workbench-muted-text block">
              {login.message}
            </output>
          )}
        </CardContent>
        <CardFooter className="flex-wrap gap-2">
          <SignInActions
            login={login}
            canSignIn={canSignIn}
            checking={checking}
          />
          {offerExecutable && (
            <Button disabled={checking} onClick={choose}>
              Choose Codex executable
            </Button>
          )}
          <Button
            disabled={checking}
            onClick={recheck}
            size="compact"
            variant={
              canSignIn ||
              offerExecutable ||
              checked?.status === "chatgptSession"
                ? "secondary"
                : "default"
            }
          >
            Recheck
          </Button>
        </CardFooter>
      </Card>
      <ImageCapabilityCard checked={checked} />
      <ConnectionDetails
        result={result}
        checking={checking}
        offerExecutable={offerExecutable}
        choose={choose}
      />
    </section>
  );
}
