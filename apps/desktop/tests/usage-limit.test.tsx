// @vitest-environment jsdom
import type {
  CodexDiagnosis,
  contract,
  UsageLimit,
} from "@gameartcraft/contracts";
import { jobSchema } from "@gameartcraft/contracts";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import examples from "../../../packages/contracts/tests/fixtures/jobs.json";
import { JobQueue } from "../src/renderer/features/jobs/ui/job-queue";

const emptyEditing = createTanstackQueryUtils({
  inspectPixelGrid:
    vi.fn<
      ContractRouterClient<typeof contract>["editing"]["inspectPixelGrid"]
    >(),
  previewGridTarget:
    vi.fn<
      ContractRouterClient<typeof contract>["editing"]["previewGridTarget"]
    >(),
  previewPixelGrid: vi
    .fn<ContractRouterClient<typeof contract>["editing"]["previewPixelGrid"]>()
    .mockRejectedValue(new Error("Preview unavailable in usage-limit fixture")),
});

const emptyStyles = createTanstackQueryUtils<
  Pick<
    ContractRouterClient<typeof contract>["styles"],
    "getStyleProfile" | "listPalettes"
  >
>({
  getStyleProfile: async () => await Promise.resolve(null),
  listPalettes: async () =>
    await Promise.resolve({ palettes: [], damaged: [] }),
});

const verifiedDiagnosis: CodexDiagnosis = {
  diagnosticId: "11111111-1111-4111-8111-111111111111",
  canSignIn: false,
  capabilityCheckFailed: false,
  status: "chatgptSession",
  executable: "/fixture/codex",
  version: "0.174.0",
  imageGenerationCapability: true,
  imageToolStatus: "verified",
};

describe("Generation usage limit", () => {
  afterEach(cleanup);

  it.each([1_900_000_000, null])(
    "pauses generation, shows only reported reset %s, and requires explicit continuation",
    async (resetsAt) => {
      const job = jobSchema.parse(examples.job);
      let status: UsageLimit = { state: "blocked", resetsAt };
      const recheck = vi.fn<
        ContractRouterClient<typeof contract>["jobs"]["recheckUsageLimit"]
      >(async (): Promise<UsageLimit> => {
        status = { state: "awaitingContinuation" };
        return await Promise.resolve(status);
      });
      const resume = vi.fn<
        ContractRouterClient<typeof contract>["jobs"]["continueAfterLimit"]
      >(async (): Promise<UsageLimit> => {
        status = { state: "available" };
        return await Promise.resolve(status);
      });
      const start =
        vi.fn<ContractRouterClient<typeof contract>["jobs"]["start"]>();
      const client: Pick<ContractRouterClient<typeof contract>, "jobs"> = {
        jobs: {
          cancel:
            vi.fn<ContractRouterClient<typeof contract>["jobs"]["cancel"]>(),
          start,
          retry:
            vi.fn<ContractRouterClient<typeof contract>["jobs"]["retry"]>(),
          referencePreview: async () =>
            await Promise.resolve("data:image/png;base64,fixture"),
          preview: async () =>
            await Promise.resolve("data:image/png;base64,AAAA"),
          clipPreview:
            vi.fn<
              ContractRouterClient<typeof contract>["jobs"]["clipPreview"]
            >(),
          editClipReview:
            vi.fn<
              ContractRouterClient<typeof contract>["jobs"]["editClipReview"]
            >(),
          list: async () => await Promise.resolve([job]),
          journal: async () =>
            await Promise.resolve({ state: "available", damagedJobIds: [] }),
          setJournalAside:
            vi.fn<
              ContractRouterClient<typeof contract>["jobs"]["setJournalAside"]
            >(),
          usageLimit: async () => await Promise.resolve(status),
          recheckUsageLimit: recheck,
          continueAfterLimit: resume,
        },
      };
      render(
        <QueryClientProvider client={new QueryClient()}>
          <JobQueue
            view="generate"
            jobs={createTanstackQueryUtils(client).jobs}
            styles={emptyStyles}
            editing={emptyEditing}
            projectId="77777777-7777-4777-8777-777777777777"
            diagnosis={verifiedDiagnosis}
          />
        </QueryClientProvider>
      );
      await screen.findByText(
        "ChatGPT usage limit reached. New submissions are paused."
      );
      expect(screen.queryAllByText(/Reported reset:/u)).toHaveLength(
        resetsAt === null ? 0 : 1
      );
      expect(document.querySelector("time")?.dateTime).toBe(
        resetsAt === null ? undefined : "2030-03-17T17:46:40.000Z"
      );
      const generate = screen.getByRole("button", {
        name: "Generate 4 candidates",
      });
      fireEvent.click(await screen.findByRole("button", { name: "Source" }));
      await screen.findByRole("img", { name: "Source candidate" });
      fireEvent.click(
        screen.getByRole("button", { name: "Recheck usage limit" })
      );
      const continueButton = await screen.findByRole("button", {
        name: "Continue generation",
      });
      // What continuing sends is said before it is pressed.
      screen.getByText(
        "Usage limit reopened. No candidate is waiting, so continuing sends nothing."
      );
      expect(generate).toHaveProperty("disabled", true);
      expect([resume.mock.calls.length, start.mock.calls.length]).toStrictEqual(
        [0, 0]
      );
      fireEvent.click(continueButton);
      await screen.findByRole("textbox", { name: "Prompt" });
      await vi.waitFor(() => {
        expect(screen.getByRole("textbox", { name: "Prompt" })).toHaveProperty(
          "disabled",
          false
        );
      });
      expect(resume).toHaveBeenCalledOnce();
    }
  );
});
