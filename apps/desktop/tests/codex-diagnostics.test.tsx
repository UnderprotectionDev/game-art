// @vitest-environment jsdom

import { codexDiagnosisSchema } from "@gameartcraft/contracts";
import type {
  CodexDiagnosis,
  CodexLoginStatus,
  contract,
} from "@gameartcraft/contracts";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ConnectionDiagnostics } from "../src/renderer/features/ai-connection/ui/connection-diagnostics";
import { useConnection } from "../src/renderer/features/ai-connection/ui/use-connection";

function renderDiagnostics(diagnosis: CodexDiagnosis) {
  const diagnose = vi
    .fn<() => Promise<CodexDiagnosis>>()
    .mockResolvedValue(diagnosis);
  const chooseExecutable = vi
    .fn<() => Promise<boolean>>()
    .mockResolvedValue(true);
  const startLogin = vi
    .fn<() => Promise<CodexLoginStatus>>()
    .mockResolvedValue("pending");
  const loginStatus = vi
    .fn<() => Promise<CodexLoginStatus>>()
    .mockResolvedValue("idle");
  const cancelLogin = vi
    .fn<() => Promise<CodexLoginStatus>>()
    .mockResolvedValue("cancelled");
  const queryClient = new QueryClient();
  const client: Pick<ContractRouterClient<typeof contract>, "codex"> = {
    codex: {
      enabled: async () => await Promise.resolve(true),
      setEnabled: async ({ enabled }) => await Promise.resolve(enabled),
      diagnose,
      startLogin,
      loginStatus,
      cancelLogin,
      currentDiagnosis: async () => {
        const last: unknown = await diagnose.mock.results.at(-1)?.value;
        return last === undefined ? null : codexDiagnosisSchema.parse(last);
      },
    },
  };
  const { codex } = createTanstackQueryUtils(client);
  function Surface() {
    const state = useConnection(codex, chooseExecutable);
    return (
      <ConnectionDiagnostics
        state={state}
        backLabel="Projects"
        onBack={() => {}}
      />
    );
  }
  render(
    <QueryClientProvider client={queryClient}>
      <Surface />
    </QueryClientProvider>
  );
  return { diagnose, chooseExecutable, startLogin, loginStatus, cancelLogin };
}

describe("AI Connection diagnostics", () => {
  afterEach(cleanup);

  it("explains a missing CLI, allows selecting a binary and checks again", async () => {
    const { diagnose, chooseExecutable } = renderDiagnostics({
      diagnosticId: "11111111-1111-4111-8111-111111111111",
      canSignIn: false,
      capabilityCheckFailed: false,
      status: "missingExecutable",
      executable: null,
      version: null,
      imageGenerationCapability: null,
      imageToolStatus: "unknown",
    });
    await expect(
      screen.findByText(/Codex executable not found/u)
    ).resolves.toBeTruthy();
    diagnose.mockResolvedValue({
      diagnosticId: "11111111-1111-4111-8111-111111111111",
      canSignIn: false,
      capabilityCheckFailed: false,
      status: "chatgptSession",
      executable: "/fixture/codex",
      version: "0.174.0",
      imageGenerationCapability: true,
      imageToolStatus: "unknown",
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Choose Codex executable…" })
    );
    await expect(
      screen.findByText(/ChatGPT session detected/u)
    ).resolves.toBeTruthy();
    expect(chooseExecutable).toHaveBeenCalledOnce();
    expect(screen.getAllByText("0.174.0")).toHaveLength(3);
    expect(
      screen.getByText(/Image tool availability is not verified/u)
    ).toBeTruthy();
  });

  it("shows technical details without another modal", async () => {
    renderDiagnostics({
      diagnosticId: "11111111-1111-4111-8111-111111111111",
      canSignIn: false,
      capabilityCheckFailed: false,
      status: "chatgptSession",
      executable: "/fixture/codex",
      version: "0.174.0",
      imageGenerationCapability: true,
      imageToolStatus: "unknown",
    });
    await screen.findByText(/ChatGPT session detected/u);
    expect(
      screen.getByRole("heading", { name: "Connection details" })
    ).toBeTruthy();
    expect(screen.getAllByText("/fixture/codex")).toHaveLength(2);
    expect(
      screen.getByRole("button", {
        name: "Choose Codex executable",
      })
    ).toBeTruthy();
  });

  it("reports only the quota windows returned by Codex", async () => {
    renderDiagnostics({
      diagnosticId: "11111111-1111-4111-8111-111111111111",
      canSignIn: false,
      capabilityCheckFailed: false,
      status: "chatgptSession",
      executable: "/fixture/codex",
      version: "0.172.0",
      imageGenerationCapability: true,
      imageToolStatus: "unknown",
      usage: {
        primary: {
          usedPercent: 40,
          windowDurationMins: 10_080,
          resetsAt: null,
        },
        secondary: null,
      },
    });
    await screen.findByRole("meter", { name: "Weekly limit" });
    expect(screen.getAllByText("Weekly limit")).toHaveLength(1);
    expect(screen.getAllByRole("meter")).toHaveLength(1);
    expect(screen.queryByText("5-hour limit")).toBeNull();
    expect(screen.queryByText("Secondary limit")).toBeNull();
  });

  it("starts native browser sign-in only on request and rechecks before claiming success", async () => {
    const { diagnose, startLogin, loginStatus } = renderDiagnostics({
      diagnosticId: "11111111-1111-4111-8111-111111111111",
      canSignIn: true,
      capabilityCheckFailed: false,
      status: "noSession",
      executable: "/fixture/codex",
      version: "0.174.0",
      imageGenerationCapability: true,
      imageToolStatus: "unknown",
    });
    const signIn = await screen.findByRole("button", {
      name: "Sign in with ChatGPT",
    });
    expect(startLogin).not.toHaveBeenCalled();
    loginStatus.mockResolvedValue("pending");
    fireEvent.click(signIn);
    await screen.findByText(/Complete sign-in in your browser/u);
    expect(screen.queryByText(/ChatGPT session detected/u)).toBeNull();
    diagnose.mockResolvedValue({
      diagnosticId: "11111111-1111-4111-8111-111111111111",
      canSignIn: false,
      capabilityCheckFailed: false,
      status: "chatgptSession",
      executable: "/fixture/codex",
      version: "0.174.0",
      imageGenerationCapability: true,
      imageToolStatus: "unknown",
    });
    loginStatus.mockResolvedValue("completed");
    await screen.findByText(/ChatGPT session detected/u);
  });

  it("offers ChatGPT recovery for an API key session and allows cancel", async () => {
    const { loginStatus, cancelLogin } = renderDiagnostics({
      diagnosticId: "11111111-1111-4111-8111-111111111111",
      canSignIn: true,
      capabilityCheckFailed: false,
      status: "apiKeySession",
      executable: "/fixture/codex",
      version: "0.174.0",
      imageGenerationCapability: true,
      imageToolStatus: "unknown",
    });
    await screen.findByText(/signed in with an API key/u);
    const signIn = await screen.findByRole("button", {
      name: "Sign in with ChatGPT",
    });
    loginStatus.mockResolvedValue("pending");
    fireEvent.click(signIn);
    await screen.findByText(/Complete sign-in in your browser/u);
    loginStatus.mockResolvedValue("cancelled");
    fireEvent.click(screen.getByRole("button", { name: "Cancel sign-in" }));
    await screen.findByText(/Sign-in cancelled/u);
    expect(cancelLogin).toHaveBeenCalledOnce();
    await screen.findByText(/signed in with an API key/u);
  });

  it("preserves account recovery and reports capability errors independently", async () => {
    renderDiagnostics({
      diagnosticId: "11111111-1111-4111-8111-111111111111",
      canSignIn: true,
      capabilityCheckFailed: true,
      status: "noSession",
      executable: "/fixture/codex",
      version: "0.174.0",
      imageGenerationCapability: null,
      imageToolStatus: "unknown",
    });
    await screen.findByText(/No ChatGPT session/u);
    await screen.findByRole("button", { name: "Sign in with ChatGPT" });
    await expect(
      screen.findByText(/Could not check general image capability/u)
    ).resolves.toBeTruthy();
  });

  it("does not suggest generation when the capability check failed", async () => {
    renderDiagnostics({
      diagnosticId: "11111111-1111-4111-8111-111111111111",
      canSignIn: false,
      capabilityCheckFailed: true,
      status: "chatgptSession",
      executable: "/fixture/codex",
      version: "0.174.0",
      imageGenerationCapability: null,
      imageToolStatus: "unknown",
    });
    await screen.findByText(/ChatGPT session detected/u);
    await screen.findAllByText(/Could not check general image capability/u);
    expect(
      screen.queryByText(/verified with your first generation/u)
    ).toBeNull();
  });

  it("warns that general capability does not verify the first generation", async () => {
    renderDiagnostics({
      diagnosticId: "11111111-1111-4111-8111-111111111111",
      canSignIn: false,
      capabilityCheckFailed: false,
      status: "chatgptSession",
      executable: "/fixture/codex",
      version: "0.174.0",
      imageGenerationCapability: true,
      imageToolStatus: "unknown",
    });
    await expect(
      screen.findByText(/verified with your first generation/u)
    ).resolves.toBeTruthy();
    expect(screen.getByText("First job")).toBeTruthy();
    expect(screen.queryByText(/Image tool verified in a turn/u)).toBeNull();
  });

  it.each([
    [false, "Unsupported"],
    [true, "Supported"],
  ] as const)(
    "shows unavailable image tool even with capability %s",
    async (capability, label) => {
      renderDiagnostics({
        diagnosticId: "11111111-1111-4111-8111-111111111111",
        canSignIn: false,
        capabilityCheckFailed: false,
        status: "chatgptSession",
        executable: "/fixture/codex",
        version: "0.174.0",
        imageGenerationCapability: capability,
        imageToolStatus: "unavailable",
      });
      await expect(
        screen.findByText(/Generation and AI Edit are unavailable/u)
      ).resolves.toBeTruthy();
      expect(screen.getByText(label)).toBeTruthy();
      expect(screen.getByRole("button", { name: "Recheck" })).toBeTruthy();
      expect(screen.queryByText(/first generation/u)).toBeNull();
    }
  );

  it("reflects prior turn evidence but does not promise availability in every turn", async () => {
    renderDiagnostics({
      diagnosticId: "11111111-1111-4111-8111-111111111111",
      canSignIn: false,
      capabilityCheckFailed: false,
      status: "chatgptSession",
      executable: "/fixture/codex",
      version: "0.174.0",
      imageGenerationCapability: true,
      imageToolStatus: "verified",
    });
    await expect(
      screen.findByText(/Availability is not guaranteed in every turn/u)
    ).resolves.toBeTruthy();
    expect(screen.queryByText(/first generation/u)).toBeNull();
  });

  it("never offers first-generation verification to an API-key session", async () => {
    renderDiagnostics({
      diagnosticId: "11111111-1111-4111-8111-111111111111",
      canSignIn: true,
      capabilityCheckFailed: false,
      status: "apiKeySession",
      executable: "/fixture/codex",
      version: "0.174.0",
      imageGenerationCapability: true,
      imageToolStatus: "unknown",
    });
    await expect(
      screen.findByText(/signed in with an API key/u)
    ).resolves.toBeTruthy();
    expect(screen.getByText(/Not checked for a ChatGPT session/u)).toBeTruthy();
    expect(screen.queryByText(/first generation/u)).toBeNull();
  });

  it.each([
    ["incompatibleProtocol", /protocol is incompatible/u],
    ["launchFailed", /could not start/u],
    ["initializeFailed", /could not initialize/u],
    ["processExited", /closed unexpectedly/u],
    ["apiKeySession", /signed in with an API key/u],
    ["noSession", /No ChatGPT session/u],
    ["sessionExpired", /session expired or was rejected/u],
    ["accountCheckFailed", /Could not verify the Codex account/u],
    ["unsupportedAccount", /unsupported account or provider/u],
  ] as const)(
    "gives an actionable explanation for %s",
    async (status, explanation) => {
      renderDiagnostics({
        diagnosticId: "11111111-1111-4111-8111-111111111111",
        canSignIn: ["noSession", "apiKeySession", "sessionExpired"].includes(
          status
        ),
        capabilityCheckFailed: false,
        status,
        executable: "/fixture/codex",
        version: "0.174.0",
        imageGenerationCapability: null,
        imageToolStatus: "unknown",
      });
      await expect(screen.findByText(explanation)).resolves.toBeTruthy();
      expect(screen.getByRole("button", { name: "Recheck" })).toBeTruthy();
    }
  );
});
