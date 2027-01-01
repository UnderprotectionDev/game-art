// @vitest-environment jsdom
import { jobSchema } from "@gameartcraft/contracts";
import type {
  CodexDiagnosis,
  contract,
  JournalStatus,
  UsageLimit,
} from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import examples from "../../../packages/contracts/tests/fixtures/jobs.json";
import { JobQueue } from "../src/renderer/features/jobs/ui/job-queue";

type Client = ContractRouterClient<typeof contract>;
type JobsClient = Client["jobs"];

const projectId = "77777777-7777-4777-8777-777777777777";
const diagnosis: CodexDiagnosis = {
  diagnosticId: "11111111-1111-4111-8111-111111111111",
  canSignIn: false,
  capabilityCheckFailed: false,
  status: "chatgptSession",
  executable: "/fixture/codex",
  version: "0.174.0",
  imageGenerationCapability: true,
  imageToolStatus: "verified",
};
const styles = createTanstackQueryUtils<
  Pick<Client["styles"], "getStyleProfile" | "listPalettes">
>({
  getStyleProfile: async () => await Promise.resolve(null),
  listPalettes: async () =>
    await Promise.resolve({ palettes: [], damaged: [] }),
});
const editing = createTanstackQueryUtils({
  inspectPixelGrid: vi.fn<Client["editing"]["inspectPixelGrid"]>(),
  previewGridTarget: vi.fn<Client["editing"]["previewGridTarget"]>(),
  previewPixelGrid: vi.fn<Client["editing"]["previewPixelGrid"]>(),
});

const damagedTitle = "Generation is off: the job journal is damaged";
const safeLine =
  "Your project files are safe. Import, editing, approval and export still work.";
const generateHint =
  "Generation is off: the job journal can't be read. Draft kept.";

/** A core whose jobs, usage limit and generation all read one journal. */
function journalCore(initial: JournalStatus) {
  const core: { status: JournalStatus; usage: UsageLimit } = {
    status: initial,
    usage: { state: "available" },
  };
  const read = async <Value,>(value: Value) => {
    if (core.status.state === "unavailable") {
      throw new ORPCError("JOURNAL_UNAVAILABLE");
    }
    return await Promise.resolve(value);
  };
  const setJournalAside = vi.fn<JobsClient["setJournalAside"]>(async () => {
    core.status = { state: "available", damagedJobIds: [] };
    return await Promise.resolve(examples.journalSetAside);
  });
  const start = vi.fn<JobsClient["start"]>();
  const jobs: JobsClient = {
    cancel: vi.fn<JobsClient["cancel"]>(),
    start,
    retry: vi.fn<JobsClient["retry"]>(),
    preview: async () => await Promise.resolve("data:image/png;base64,AAAA"),
    clipPreview: vi.fn<JobsClient["clipPreview"]>(),
    editClipReview: vi.fn<JobsClient["editClipReview"]>(),
    referencePreview: async () =>
      await Promise.resolve("data:image/png;base64,AAAA"),
    recheckUsageLimit: vi.fn<JobsClient["recheckUsageLimit"]>(),
    continueAfterLimit: vi.fn<JobsClient["continueAfterLimit"]>(),
    usageLimit: async () => await read(core.usage),
    list: async () => await read([jobSchema.parse(examples.job)]),
    journal: async () => await Promise.resolve(core.status),
    setJournalAside,
  };
  return { core, jobs, setJournalAside, start };
}

function renderQueue(jobs: JobsClient, view: "generate" | "jobs") {
  const client = new QueryClient();
  const utils = createTanstackQueryUtils({ jobs });
  const queue = (current: "generate" | "jobs") => (
    <QueryClientProvider client={client}>
      <JobQueue
        view={current}
        jobs={utils.jobs}
        styles={styles}
        editing={editing}
        projectId={projectId}
        diagnosis={diagnosis}
      />
    </QueryClientProvider>
  );
  const { rerender } = render(queue(view));
  return {
    client,
    utils,
    show: (next: "generate" | "jobs") => {
      rerender(queue(next));
    },
  };
}

async function notice(title: string) {
  const heading = await screen.findByText(title);
  const region = heading.closest("output");
  if (region === null) {
    throw new Error(`"${title}" is not in a live region`);
  }
  return region;
}

describe("Job journal notice", () => {
  afterEach(cleanup);

  it.each<{
    reason: Extract<JournalStatus, { state: "unavailable" }>["reason"];
    title: string;
    next: string;
    action: boolean;
  }>([
    { reason: "damaged", title: damagedTitle, next: safeLine, action: true },
    {
      reason: "newerVersion",
      title: "Generation is off: a newer GameArtCraft wrote the job journal",
      next: "Update GameArtCraft to generate again.",
      action: false,
    },
    {
      reason: "inaccessible",
      title: "Generation is off: the job journal can't be opened",
      next: "Check free disk space and folder permissions. GameArtCraft tries again on its own.",
      action: false,
    },
  ])(
    "explains a $reason journal in Generate and Jobs without blaming the connection or usage",
    async ({ reason, title, next, action }) => {
      const { jobs } = journalCore({ state: "unavailable", reason });
      const { show } = renderQueue(jobs, "generate");
      const region = await notice(title);
      expect(
        [next, safeLine].filter((line) => !region.textContent.includes(line))
      ).toStrictEqual([]);
      expect(
        within(region).queryAllByRole("button", {
          name: "Set journal aside…",
        })
      ).toHaveLength(action ? 1 : 0);
      fireEvent.change(screen.getByRole("textbox", { name: "Prompt" }), {
        target: { value: "Knight" },
      });
      expect(
        screen.getByRole("button", { name: "Generate 4 candidates" })
      ).toHaveProperty("disabled", true);
      expect(screen.getByText(generateHint)).toBeDefined();

      show("jobs");
      await notice(title);
      expect(
        screen.queryAllByText(
          /usage limit|Could not check submission status|Submission paused|Generation job journal unavailable|Loading jobs|No usage limit reported|Your next asset starts here/iu
        )
      ).toStrictEqual([]);
    }
  );

  it("sets the journal aside only after confirmation, names the kept file and turns generation back on", async () => {
    const { jobs, setJournalAside, start } = journalCore({
      state: "unavailable",
      reason: "damaged",
    });
    const { show } = renderQueue(jobs, "generate");
    await notice(damagedTitle);
    fireEvent.click(screen.getByRole("button", { name: "Set journal aside…" }));
    const dialog = await screen.findByRole("alertdialog", {
      name: "Set the damaged journal aside?",
    });
    expect(dialog.textContent).toContain(
      "Some requests may have an unknown result. They may have reached ChatGPT and used your limit."
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep it" }));
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).toBeNull();
    });
    expect(setJournalAside).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Set journal aside…" }));
    fireEvent.click(await screen.findByRole("button", { name: "Set aside" }));
    await screen.findByText(
      `The old journal is kept as ${examples.journalSetAside.keptFile} in the app data folder.`
    );
    expect(setJournalAside.mock.calls.map(([input]) => input)).toStrictEqual([
      { projectId },
    ]);
    expect(screen.queryByText(damagedTitle)).toBeNull();
    fireEvent.change(screen.getByRole("textbox", { name: "Prompt" }), {
      target: { value: "Knight" },
    });
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Generate 4 candidates" })
      ).toHaveProperty("disabled", false);
    });
    expect(start).not.toHaveBeenCalled();
    show("jobs");
    // The kept file's name outlives the view it was set aside from.
    screen.getByText(/^The old journal is kept as/u);
  });

  it("keeps the recovery action and explains a failed attempt", async () => {
    const { jobs, setJournalAside } = journalCore({
      state: "unavailable",
      reason: "damaged",
    });
    const attempt = Promise.withResolvers<never>();
    setJournalAside.mockImplementation(async () => await attempt.promise);
    renderQueue(jobs, "jobs");
    await notice(damagedTitle);
    fireEvent.click(screen.getByRole("button", { name: "Set journal aside…" }));
    fireEvent.click(await screen.findByRole("button", { name: "Set aside" }));
    const pending = await screen.findByRole("button", {
      name: "Setting aside…",
    });
    expect(pending.getAttribute("aria-disabled")).toBe("true");
    attempt.reject(new ORPCError("JOURNAL_UNAVAILABLE"));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Could not set the journal aside.");
    await expect(
      screen.findByRole("button", { name: "Set journal aside…" })
    ).resolves.toBeDefined();
  });

  it("lists damaged jobs while healthy jobs and generation keep working", async () => {
    const id = "22222222-2222-4222-8222-222222222222";
    const { jobs } = journalCore({ state: "available", damagedJobIds: [id] });
    const { show } = renderQueue(jobs, "jobs");
    const region = await notice("1 job couldn't be read");
    expect(region.textContent).toContain(
      "It's hidden and left unchanged. Other jobs work."
    );
    expect(screen.queryByText(id)).toBeNull();
    fireEvent.click(
      within(region).getByRole("button", { name: "Show job IDs" })
    );
    await expect(screen.findByText(id)).resolves.toBeDefined();
    const rail = screen.getByRole("navigation", { name: "Generation jobs" });
    await within(rail).findAllByRole("button", { name: /J-2222/u });
    show("generate");
    expect(screen.queryByText(generateHint)).toBeNull();
  });

  it("hides an earlier usage limit once the journal that reported it breaks, and recovers by itself", async () => {
    const { core, jobs } = journalCore({
      state: "available",
      damagedJobIds: [],
    });
    core.usage = { state: "blocked", resetsAt: null };
    const { client, utils } = renderQueue(jobs, "generate");
    const limit = "ChatGPT usage limit reached. New submissions are paused.";
    await screen.findByText(limit);

    // Only the usage poll sees the failure; the notice must follow it.
    core.status = { state: "unavailable", reason: "inaccessible" };
    await client.invalidateQueries({
      queryKey: utils.jobs.usageLimit.queryKey(),
    });
    await notice("Generation is off: the job journal can't be opened");
    expect(screen.queryByText(limit)).toBeNull();

    // Only the journal poll sees the recovery; jobs and usage must follow it.
    core.status = { state: "available", damagedJobIds: [] };
    core.usage = { state: "available" };
    await client.invalidateQueries({
      queryKey: utils.jobs.journal.queryKey({ input: { projectId } }),
    });
    await waitFor(() => {
      expect(
        screen.queryByText("Could not check submission status.")
      ).toBeNull();
      expect(screen.queryByText(generateHint)).toBeNull();
    });
    expect(screen.queryByText(limit)).toBeNull();
  });
});
