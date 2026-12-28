// @vitest-environment jsdom
import { jobSchema, libraryRecordResultSchema } from "@gameartcraft/contracts";
import type { Gallery, contract } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import jobExamples from "../../../packages/contracts/tests/fixtures/jobs.json";
import examples from "../../../packages/contracts/tests/fixtures/library-record.json";
import { PngImport } from "../src/renderer/features/candidates/ui/png-import";
import { createLibraryStore } from "../src/renderer/features/library/ui/library-state";
import type { CoreQueryUtils } from "../src/renderer/ipc/client";

type Client = ContractRouterClient<typeof contract>;
const parsed = libraryRecordResultSchema.parse({ Ok: examples.detail });
if ("Err" in parsed || parsed.Ok.steps[0].revision === null) {
  throw new Error("Missing approved Record fixture");
}
const detail = parsed.Ok;
const [selected] = detail.steps;
const png = "data:image/png;base64,aW1hZ2U=";
const gallery: Gallery = {
  candidates: [],
  imports: [],
  previous: [],
  approved: [
    {
      ...selected.result,
      activeRevision: true,
      approvedRevision: parsed.Ok.steps[0].revision,
      revisionResult: selected.result,
    },
  ],
};

/** Stands in for the workspace, which polls the open Project's jobs. */
function JobPolling({ jobs }: { jobs: Pick<CoreQueryUtils["jobs"], "list"> }) {
  useQuery(
    jobs.list.queryOptions({
      input: { projectId: examples.input.projectId },
      refetchInterval: 20,
    })
  );
  return null;
}

function openLibrary(
  record: Client["library"]["record"],
  preview = vi.fn<Client["library"]["preview"]>().mockResolvedValue(png),
  list: Client["jobs"]["list"] = async () => await Promise.resolve([])
) {
  const client = createTanstackQueryUtils({
    jobs: { list },
    assets: {
      importPng: vi.fn<Client["assets"]["importPng"]>(),
      inspectImport: vi.fn<Client["assets"]["inspectImport"]>(),
      discardImport: vi.fn<Client["assets"]["discardImport"]>(),
      discardCandidates: vi.fn<Client["assets"]["discardCandidates"]>(),
      restoreDiscarded: vi.fn<Client["assets"]["restoreDiscarded"]>(),
      importedSourcePreview: vi.fn<Client["assets"]["importedSourcePreview"]>(),
    },
    library: {
      catalogNeedsRebuild: vi
        .fn<Client["library"]["catalogNeedsRebuild"]>()
        .mockResolvedValue(false),
      list: vi.fn<Client["library"]["list"]>().mockResolvedValue(gallery),
      preview,
      record,
      saveAssetTags: vi.fn<Client["library"]["saveAssetTags"]>(),
    },
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <JobPolling jobs={client.jobs} />
      <PngImport
        jobs={client.jobs}
        library={createLibraryStore()}
        assets={client.assets}
        catalog={client.library}
        projectId={examples.input.projectId}
        choosePng={async () => await Promise.resolve(null)}
        renderRevision={() => <img alt="Approved Revision preview" src={png} />}
      />
    </QueryClientProvider>
  );
}

/** The Record lives in the Asset detail, opened from the inspector. */
async function openRecord() {
  const inspector = await screen.findByRole("complementary", {
    name: "Selected result",
  });
  fireEvent.click(
    await within(inspector).findByRole("button", { name: /Record$/u })
  );
}

type Turn = "completed" | null;

function recordWithTurn(turnStatus: Turn) {
  if (detail.generation === null) {
    throw new Error("Missing AI generation fixture");
  }
  return {
    ...detail,
    generation: { ...detail.generation, turnStatus, errorReason: null },
  };
}

function jobWithTurn(
  terminal: Turn,
  attemptId = examples.detail.generation.attemptId
) {
  const job = jobSchema.parse(jobExamples.job);
  return {
    ...job,
    slots: job.slots.map((slot) => ({
      ...slot,
      attempts: slot.attempts.map((attempt) => ({
        ...attempt,
        id: attemptId,
        terminal,
      })),
    })),
  };
}

function shownTurn() {
  const inspector = within(
    screen.getByRole("complementary", { name: "Record inspector" })
  );
  return inspector.getByText("Turn").nextElementSibling?.textContent;
}

async function openRecordWithPendingTurn() {
  await openRecord();
  await userEvent.click(await screen.findByRole("tab", { name: "Record" }));
  await waitFor(
    () => {
      expect(shownTurn()).toBe("Unknown");
    },
    { timeout: 3000 }
  );
}

describe("Library Record inspector", () => {
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
  });

  it("opens the approved result's Record by keyboard and previews the saved input Revision offline", async () => {
    onlineManager.setOnline(false);
    openLibrary(vi.fn<Client["library"]["record"]>().mockResolvedValue(detail));
    const user = userEvent.setup();
    await openRecord();
    const preview = await screen.findByRole("tab", { name: "Preview" });
    preview.focus();
    await user.keyboard("{ArrowRight}{Enter}");
    const panel = screen.getByRole("tabpanel", { name: "Record" });
    await expect(
      within(panel).findByText("Fixture: a tiny knight icon")
    ).resolves.toBeTruthy();
    expect(
      ["Verified PNG", "Failed", "Approved", "Not verified"].map(
        (text) => within(panel).getByText(text).textContent
      )
    ).toStrictEqual(["Verified PNG", "Failed", "Approved", "Not verified"]);
    await user.click(
      within(panel).getByRole("button", {
        name: /Original Source · preserved/u,
      })
    );
    expect(within(panel).getByText("assets/knight/source.png")).toBeTruthy();
    // The local step is shown by its short Candidate id.
    expect(within(panel).getAllByText("C-7777")).not.toHaveLength(0);
    await user.click(
      within(panel).getByRole("button", { name: "Preview sent reference" })
    );
    const reference = await within(panel).findByRole("img", {
      name: "Saved reference preview",
    });
    expect(reference.getAttribute("src")).toBe(png);
  });

  it("keeps saved history visible when selected media is missing and previews the original Source", async () => {
    openLibrary(
      vi.fn<Client["library"]["record"]>().mockResolvedValue(detail),
      vi
        .fn<Client["library"]["preview"]>()
        .mockImplementation(async ({ artifact }) => {
          if (artifact !== "source") {
            throw new ORPCError("ARTIFACT_UNAVAILABLE");
          }
          return await Promise.resolve(png);
        })
    );
    const user = userEvent.setup();
    await openRecord();
    await user.click(await screen.findByRole("tab", { name: "Record" }));
    const panel = within(screen.getByRole("tabpanel", { name: "Record" }));
    await expect(
      panel.findAllByText(/^C-\w+ preview unavailable\.$/u)
    ).resolves.not.toHaveLength(0);
    expect(panel.getByText("Fixture: a tiny knight icon")).toBeTruthy();
    await user.click(
      panel.getByRole("button", { name: /Original Source · preserved/u })
    );
    await expect(
      panel.findByRole("img", { name: "Original Source preview" })
    ).resolves.toBeTruthy();
    await user.click(
      panel.getByRole("button", { name: "Preview sent reference" })
    );
    await expect(
      panel.findByText("Saved reference preview unavailable.")
    ).resolves.toBeTruthy();
  });

  it("keeps the Preview tab available when the portable Record is invalid", async () => {
    openLibrary(
      vi
        .fn<Client["library"]["record"]>()
        .mockRejectedValue(new ORPCError("RECORD_INVALID"))
    );
    const user = userEvent.setup();
    await openRecord();
    await user.click(await screen.findByRole("tab", { name: "Record" }));
    await expect(
      screen.findByText(/Could not verify the Generation Record/u)
    ).resolves.toBeTruthy();
    await user.click(screen.getByRole("tab", { name: "Preview" }));
    expect(
      within(screen.getByRole("tabpanel", { name: "Preview" })).getAllByRole(
        "img",
        { name: "Approved Revision preview" }
      )
    ).not.toHaveLength(0);
  });

  it("replaces Unknown with the final status when the AI turn ends while the Record is open", async () => {
    let turn: Turn = null;
    openLibrary(
      async () => await Promise.resolve(recordWithTurn(turn)),
      undefined,
      async () => await Promise.resolve([jobWithTurn(turn)])
    );
    await openRecordWithPendingTurn();
    turn = "completed";
    await waitFor(
      () => {
        expect(shownTurn()).toBe("Completed");
      },
      { timeout: 3000 }
    );
  });

  it("reaches the final status when the portable Record is updated after the job journal", async () => {
    let journalTurn: Turn = null;
    let recordTurn: Turn = null;
    const record = vi
      .fn<Client["library"]["record"]>()
      .mockImplementation(
        async () => await Promise.resolve(recordWithTurn(recordTurn))
      );
    openLibrary(
      record,
      undefined,
      async () => await Promise.resolve([jobWithTurn(journalTurn)])
    );
    await openRecordWithPendingTurn();
    const opened = record.mock.calls.length;
    journalTurn = "completed";
    await waitFor(
      () => {
        expect(record.mock.calls.length).toBeGreaterThan(opened);
      },
      { timeout: 3000 }
    );
    expect(shownTurn()).toBe("Unknown");
    recordTurn = "completed";
    await waitFor(
      () => {
        expect(shownTurn()).toBe("Completed");
      },
      { timeout: 3000 }
    );
  });

  it("does not read the open Record again when only another AI turn ends", async () => {
    let otherTurn: Turn = null;
    const record = vi
      .fn<Client["library"]["record"]>()
      .mockResolvedValue(recordWithTurn(null));
    const list = vi
      .fn<Client["jobs"]["list"]>()
      .mockImplementation(
        async () =>
          await Promise.resolve([
            jobWithTurn(null),
            jobWithTurn(otherTurn, "44444444-4444-4444-8444-444444444444"),
          ])
      );
    openLibrary(record, undefined, list);
    await openRecordWithPendingTurn();
    const opened = record.mock.calls.length;
    otherTurn = "completed";
    const polled = list.mock.calls.length;
    await waitFor(
      () => {
        expect(list.mock.calls.length).toBeGreaterThan(polled + 30);
      },
      { timeout: 4000 }
    );
    expect(record).toHaveBeenCalledTimes(opened);
  });
});
