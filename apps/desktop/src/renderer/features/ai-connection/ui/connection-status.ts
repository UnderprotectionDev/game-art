import type { CodexDiagnosis, UsageLimit } from "@gameartcraft/contracts";

import { generationAvailability } from "../../generation/ui/generation-availability";
import type { ConnectionState } from "./use-connection";

export type ConnectionTone =
  | "success"
  | "warning"
  | "blocked"
  | "processing"
  | "info"
  | "neutral";

export interface ConnectionStatus {
  label: string;
  tone: ConnectionTone;
  /** Shorter wording where the hero already carries the detail. */
  sidebarLabel?: string;
}

type StatusDescriptor = ConnectionStatus & { message: string } & (
    | { account: string; appServerError?: never }
    | { account?: never; appServerError: string }
  );

// Everything the surface says about a diagnosis status, in one place.
export const diagnosisStatuses: Record<
  CodexDiagnosis["status"],
  StatusDescriptor
> = {
  missingExecutable: {
    label: "Not found",
    tone: "blocked",
    appServerError: "Needs Codex",
    message:
      "Codex executable not found. Apps opened from Finder or the Dock may not see your shell PATH. Local editing still works.",
  },
  incompatibleProtocol: {
    label: "Protocol incompatible",
    tone: "blocked",
    appServerError: "Incompatible protocol",
    message:
      "Codex protocol is incompatible. Update to a supported Codex release, then recheck. No jobs are sent.",
  },
  launchFailed: {
    label: "Launch failed",
    tone: "blocked",
    appServerError: "Could not start",
    message:
      "Codex could not start. Check the executable and its permissions, or choose another installation.",
  },
  initializeFailed: {
    label: "Initialize failed",
    tone: "blocked",
    appServerError: "Initialize failed",
    message:
      "Codex App-server could not initialize. Check your Codex setup and recheck.",
  },
  processExited: {
    label: "App-server error",
    tone: "blocked",
    appServerError: "Process closed",
    message:
      "Codex App-server closed unexpectedly. Recheck the connection. No jobs are restarted automatically.",
  },
  noSession: {
    label: "Not signed in",
    tone: "warning",
    account: "Not signed in",
    message:
      "No ChatGPT session. Sign-in happens in Codex, not in this app. Local editing still works.",
  },
  apiKeySession: {
    label: "API key sign-in",
    tone: "warning",
    account: "Signed in with an API key",
    message:
      "Codex is signed in with an API key. Image jobs need a ChatGPT plan, so nothing is sent. Sign in with ChatGPT.",
  },
  unsupportedAccount: {
    label: "Wrong account type",
    tone: "warning",
    account: "Unsupported account",
    message:
      "Codex is using an unsupported account or provider. Select the ChatGPT account in Codex, then recheck.",
  },
  sessionExpired: {
    label: "Sign-in expired",
    tone: "warning",
    account: "Session expired",
    message:
      "Your ChatGPT session expired or was rejected. New jobs are paused. Sign in again to continue.",
  },
  accountCheckFailed: {
    label: "Account check failed",
    tone: "warning",
    account: "Could not verify account",
    message:
      "Could not verify the Codex account. Check your network and Codex setup, then recheck.",
  },
  chatgptSession: {
    label: "Connected",
    tone: "success",
    account: "Signed in with ChatGPT",
    message: "ChatGPT session detected.",
  },
};

export function connectionStatus(
  state: ConnectionState,
  usage?: UsageLimit
): ConnectionStatus {
  if (state.enabled === false) {
    return { label: "Disabled", tone: "neutral" };
  }
  if (!state.online) {
    return { label: "Offline", tone: "warning" };
  }
  if (state.login.start.isPending) {
    return { label: "Starting sign-in", tone: "processing" };
  }
  if (state.login.pending) {
    return { label: "Waiting for sign-in", tone: "processing" };
  }
  if (state.checking) {
    return { label: "Checking", tone: "processing" };
  }
  if (state.failed) {
    return { label: "Diagnostic unavailable", tone: "blocked" };
  }
  const { checked } = state;
  if (!checked) {
    return { label: "Not checked", tone: "neutral" };
  }
  if (checked.status !== "chatgptSession") {
    if (state.login.status === "cancelled" && checked.status === "noSession") {
      return { label: "Sign-in cancelled", tone: "warning" };
    }
    return diagnosisStatuses[checked.status];
  }
  const availability = generationAvailability(checked);
  if (availability === "unavailable") {
    return { label: "Image tool unavailable", tone: "blocked" };
  }
  if (availability === "notVerified") {
    return { label: "Capability check needed", tone: "warning" };
  }
  if (usage?.state === "blocked") {
    return { label: "Usage limit reached", tone: "warning" };
  }
  if (usage?.state === "awaitingContinuation") {
    return { label: "Continue required", tone: "warning" };
  }
  if (availability === "firstGeneration") {
    return {
      label: "Verify on first job",
      sidebarLabel: "Signed in",
      tone: "info",
    };
  }
  return diagnosisStatuses.chatgptSession;
}

export function formatPlan(plan: string) {
  return plan
    .replaceAll("_", " ")
    .replaceAll(/\b\w/gu, (letter) => letter.toUpperCase());
}
