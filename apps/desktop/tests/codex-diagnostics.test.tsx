// @vitest-environment jsdom

import type { CodexDiagnosis } from "@gameartcraft/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ConnectionDiagnostics } from "../src/renderer/features/ai-connection/ui/connection-diagnostics";

function renderDiagnostics(diagnosis: CodexDiagnosis) {
  const diagnose = vi
    .fn<() => Promise<CodexDiagnosis>>()
    .mockResolvedValue(diagnosis);
  const chooseExecutable = vi
    .fn<() => Promise<boolean>>()
    .mockResolvedValue(true);
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <ConnectionDiagnostics
        client={{ codex: { diagnose } }}
        connectionId={1}
        chooseExecutable={chooseExecutable}
      />
    </QueryClientProvider>
  );
  return { diagnose, chooseExecutable };
}

describe("AI Connection diagnostics", () => {
  afterEach(cleanup);

  it("explains a missing CLI, allows selecting a binary and checks again", async () => {
    const { diagnose, chooseExecutable } = renderDiagnostics({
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
      status: "chatgptSession",
      executable: "/fixture/codex",
      version: "0.174.0",
      imageGenerationCapability: true,
      imageToolStatus: "unknown",
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Choose Codex executable" })
    );
    await expect(
      screen.findByText(/ChatGPT session detected/u)
    ).resolves.toBeTruthy();
    expect(chooseExecutable).toHaveBeenCalledOnce();
    expect(screen.getByText("0.174.0")).toBeTruthy();
    expect(
      screen.getByText(/Image tool availability is not verified/u)
    ).toBeTruthy();
  });

  it("warns that general capability does not verify the first generation", async () => {
    renderDiagnostics({
      status: "chatgptSession",
      executable: "/fixture/codex",
      version: "0.174.0",
      imageGenerationCapability: true,
      imageToolStatus: "unknown",
    });
    await expect(
      screen.findByText(/verified with your first generation/u)
    ).resolves.toBeTruthy();
    expect(screen.getByText("Supported")).toBeTruthy();
    expect(screen.queryByText(/Image tool verified in a turn/u)).toBeNull();
  });

  it.each([
    [false, "Unsupported"],
    [true, "Supported"],
  ] as const)(
    "shows unavailable image tool even with capability %s",
    async (capability, label) => {
      renderDiagnostics({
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
