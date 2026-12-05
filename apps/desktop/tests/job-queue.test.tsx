// @vitest-environment jsdom
import type { contract } from "@gameartcraft/contracts";
import { jobSchema } from "@gameartcraft/contracts";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import examples from "../../../packages/contracts/tests/fixtures/jobs.json";
import { JobQueue } from "../src/renderer/features/jobs/ui/job-queue";

describe("Job Queue", () => {
  afterEach(cleanup);

  it.each([false, true])(
    "shows verified candidate and independent pending terminal without claiming success (persistence failure: %s)",
    async (failed) => {
      const job = jobSchema.parse({
        ...examples.job,
        persistenceFailure: failed
          ? {
              error: "ARTIFACT_UNAVAILABLE",
              slotId: examples.retryInput.slotId,
              attemptId: examples.retryInput.attemptId,
            }
          : null,
      });
      const client: Pick<ContractRouterClient<typeof contract>, "jobs"> = {
        jobs: {
          cancel:
            vi.fn<ContractRouterClient<typeof contract>["jobs"]["cancel"]>(),
          usageLimit: async () => await Promise.resolve({ state: "available" }),
          recheckUsageLimit:
            vi.fn<
              ContractRouterClient<typeof contract>["jobs"]["recheckUsageLimit"]
            >(),
          continueAfterLimit:
            vi.fn<
              ContractRouterClient<
                typeof contract
              >["jobs"]["continueAfterLimit"]
            >(),
          start:
            vi.fn<ContractRouterClient<typeof contract>["jobs"]["start"]>(),
          retry:
            vi.fn<ContractRouterClient<typeof contract>["jobs"]["retry"]>(),
          preview: vi
            .fn<ContractRouterClient<typeof contract>["jobs"]["preview"]>()
            .mockResolvedValue("data:image/png;base64,AAAA"),
          list: async () => await Promise.resolve([job]),
        },
      };
      render(
        <QueryClientProvider client={new QueryClient()}>
          <JobQueue
            jobs={createTanstackQueryUtils(client).jobs}
            projectId="77777777-7777-4777-8777-777777777777"
            canGenerate={false}
          />
        </QueryClientProvider>
      );
      await expect(
        screen.findByText("Verified candidate / waiting for turn")
      ).resolves.toBeTruthy();
      await expect(
        screen.findByText("1/1 candidates ready · 0/1 successful")
      ).resolves.toBeTruthy();
      const alert = screen.queryByRole("alert");
      expect({
        jobVisible: screen.queryByText(job.id) !== null,
        slotCorrelated:
          alert?.textContent.includes(examples.retryInput.slotId) ?? false,
        attemptCorrelated:
          alert?.textContent.includes(examples.retryInput.attemptId) ?? false,
        canCancel:
          screen.queryByRole("button", { name: "Cancel job" }) !== null,
        canRetry:
          screen.queryByRole("button", { name: /Retry slot/u }) !== null,
      }).toStrictEqual({
        jobVisible: true,
        slotCorrelated: failed,
        attemptCorrelated: failed,
        canCancel: true,
        canRetry: false,
      });
      expect(
        screen.getByRole("button", { name: "Generate candidates" })
      ).toHaveProperty("disabled", true);
    }
  );

  it("requests a new attempt only for the eligible slot and keeps the earlier candidate visible", async () => {
    const original = jobSchema.parse(examples.job);
    const [slot] = original.slots;
    if (slot === undefined || slot.attempts[0] === undefined) {
      throw new Error("Fixture must contain one slot and attempt");
    }
    const oldAttempt = { ...slot.attempts[0], terminal: "failed" as const };
    const failed = jobSchema.parse({
      ...original,
      slots: [
        {
          ...slot,
          status: "candidateTurnIncomplete",
          retryEligible: true,
          attempts: [oldAttempt],
        },
      ],
    });
    const pending = jobSchema.parse({
      ...failed,
      slots: [
        {
          ...slot,
          status: "running",
          retryEligible: false,
          attempts: [
            oldAttempt,
            {
              ...oldAttempt,
              id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
              terminal: null,
              candidate: null,
            },
          ],
        },
      ],
    });
    const retry = vi
      .fn<ContractRouterClient<typeof contract>["jobs"]["retry"]>()
      .mockResolvedValue(pending);
    const list = vi
      .fn<ContractRouterClient<typeof contract>["jobs"]["list"]>()
      .mockResolvedValueOnce([failed])
      .mockResolvedValue([pending]);
    const client: Pick<ContractRouterClient<typeof contract>, "jobs"> = {
      jobs: {
        cancel:
          vi.fn<ContractRouterClient<typeof contract>["jobs"]["cancel"]>(),
        usageLimit: async () => await Promise.resolve({ state: "available" }),
        recheckUsageLimit:
          vi.fn<
            ContractRouterClient<typeof contract>["jobs"]["recheckUsageLimit"]
          >(),
        continueAfterLimit:
          vi.fn<
            ContractRouterClient<typeof contract>["jobs"]["continueAfterLimit"]
          >(),
        start: vi.fn<ContractRouterClient<typeof contract>["jobs"]["start"]>(),
        retry,
        preview: vi
          .fn<ContractRouterClient<typeof contract>["jobs"]["preview"]>()
          .mockResolvedValue("data:image/png;base64,AAAA"),
        list,
      },
    };
    render(
      <QueryClientProvider client={new QueryClient()}>
        <JobQueue
          jobs={createTanstackQueryUtils(client).jobs}
          projectId={examples.retryInput.projectId}
          canGenerate
        />
      </QueryClientProvider>
    );
    const retryButton = await screen.findByRole("button", {
      name: "Retry slot 1",
    });
    await waitFor(() => {
      expect(retryButton).toHaveProperty("disabled", false);
    });
    fireEvent.click(retryButton);
    await waitFor(() => {
      expect(retry).toHaveBeenCalledExactlyOnceWith(
        examples.retryInput,
        expect.anything()
      );
    });
    await expect(
      screen.findByText("Running", { exact: true })
    ).resolves.toBeTruthy();
    expect(screen.queryByRole("button", { name: "Retry slot 1" })).toBeNull();
    expect(
      screen.getByText(/Attempt 44444444-4444-4444-8444-444444444444/u)
    ).toBeTruthy();
    expect(screen.getByText(/Candidate available for review/u)).toBeTruthy();
  });

  it("requests cancellation for the current job without hiding its verified result", async () => {
    const job = jobSchema.parse(examples.job);
    const requested = { ...job, cancelRequested: true };
    const cancel = vi
      .fn<ContractRouterClient<typeof contract>["jobs"]["cancel"]>()
      .mockResolvedValue(requested);
    const client: Pick<ContractRouterClient<typeof contract>, "jobs"> = {
      jobs: {
        cancel,
        usageLimit: async () => await Promise.resolve({ state: "available" }),
        recheckUsageLimit:
          vi.fn<
            ContractRouterClient<typeof contract>["jobs"]["recheckUsageLimit"]
          >(),
        continueAfterLimit:
          vi.fn<
            ContractRouterClient<typeof contract>["jobs"]["continueAfterLimit"]
          >(),
        retry: vi.fn<ContractRouterClient<typeof contract>["jobs"]["retry"]>(),
        start: vi.fn<ContractRouterClient<typeof contract>["jobs"]["start"]>(),
        preview: vi
          .fn<ContractRouterClient<typeof contract>["jobs"]["preview"]>()
          .mockResolvedValue("data:image/png;base64,AAAA"),
        list: vi
          .fn<ContractRouterClient<typeof contract>["jobs"]["list"]>()
          .mockResolvedValueOnce([job])
          .mockResolvedValue([requested]),
      },
    };
    render(
      <QueryClientProvider client={new QueryClient()}>
        <JobQueue
          jobs={createTanstackQueryUtils(client).jobs}
          projectId={examples.cancel.projectId}
          canGenerate={false}
        />
      </QueryClientProvider>
    );
    const button = await screen.findByRole("button", { name: "Cancel job" });
    button.focus();
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    await screen.findByRole("button", { name: "Cancellation requested…" });
    expect(cancel).toHaveBeenCalledWith(examples.cancel, expect.anything());
    expect(
      screen.getByText("Verified candidate / waiting for turn")
    ).toBeTruthy();
  });

  it.each([
    ["succeeded", "completed", true, false, "Succeeded"],
    [
      "candidateTurnIncomplete",
      "failed",
      true,
      false,
      "Candidate available / turn incomplete",
    ],
    ["failed", "completed", false, false, "Turn completed / PNG unavailable"],
    ["failed", "completed", false, true, "Turn completed / invalid PNG"],
    ["failed", "failed", false, false, "Failed"],
    ["unknown", "unknown", false, false, "Unknown outcome"],
  ] as const)(
    "shows %s independently of the artifact (%s)",
    async (status, terminal, hasCandidate, artifactInvalid, label) => {
      const original = jobSchema.parse(examples.job);
      const [slot] = original.slots;
      if (slot === undefined || slot.attempts[0] === undefined) {
        throw new Error("Fixture must contain one slot and attempt");
      }
      const job = jobSchema.parse({
        ...original,
        slots: [
          {
            ...slot,
            status,
            retryEligible: status !== "succeeded",
            attempts: [
              {
                ...slot.attempts[0],
                terminal,
                candidate: hasCandidate ? slot.attempts[0].candidate : null,
                artifactInvalid,
              },
            ],
          },
        ],
        verifiedCount: hasCandidate ? 1 : 0,
        succeededCount: status === "succeeded" ? 1 : 0,
      });
      const client: Pick<ContractRouterClient<typeof contract>, "jobs"> = {
        jobs: {
          cancel:
            vi.fn<ContractRouterClient<typeof contract>["jobs"]["cancel"]>(),
          usageLimit: async () => await Promise.resolve({ state: "available" }),
          recheckUsageLimit:
            vi.fn<
              ContractRouterClient<typeof contract>["jobs"]["recheckUsageLimit"]
            >(),
          continueAfterLimit:
            vi.fn<
              ContractRouterClient<
                typeof contract
              >["jobs"]["continueAfterLimit"]
            >(),
          start:
            vi.fn<ContractRouterClient<typeof contract>["jobs"]["start"]>(),
          retry:
            vi.fn<ContractRouterClient<typeof contract>["jobs"]["retry"]>(),
          preview: vi
            .fn<ContractRouterClient<typeof contract>["jobs"]["preview"]>()
            .mockResolvedValue("data:image/png;base64,AAAA"),
          list: async () => await Promise.resolve([job]),
        },
      };
      render(
        <QueryClientProvider client={new QueryClient()}>
          <JobQueue
            jobs={createTanstackQueryUtils(client).jobs}
            projectId="77777777-7777-4777-8777-777777777777"
            canGenerate={false}
          />
        </QueryClientProvider>
      );
      await expect(
        screen.findByText(label, { exact: true })
      ).resolves.toBeTruthy();
      await expect(
        screen.findByText(
          `${job.verifiedCount}/1 candidates ready · ${job.succeededCount}/1 successful`
        )
      ).resolves.toBeTruthy();
      expect(
        screen.queryAllByText(/Candidate available for review/u)
      ).toHaveLength(hasCandidate ? 1 : 0);
    }
  );
});
