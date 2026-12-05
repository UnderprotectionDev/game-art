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
    });
    await expect(
      screen.findByText(/Codex executable not found/u)
    ).resolves.toBeTruthy();
    diagnose.mockResolvedValue({
      status: "chatgptSession",
      executable: "/fixture/codex",
      version: "0.174.0",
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
      });
      await expect(screen.findByText(explanation)).resolves.toBeTruthy();
      expect(screen.getByRole("button", { name: "Recheck" })).toBeTruthy();
    }
  );
});
