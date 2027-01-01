// @vitest-environment jsdom
import type { JobNotice, Project } from "@gameartcraft/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useJobFinish } from "../src/renderer/features/jobs/ui/job-finish";
import { JobQueue } from "../src/renderer/features/jobs/ui/job-queue";
import { jobCounts } from "../src/renderer/features/jobs/ui/job-view-model";
import { ProjectCreation } from "../src/renderer/features/projects/ui/project-creation";
import type { Navigate } from "../src/renderer/features/projects/ui/project-creation";
import {
  reviewDecisions,
  tilesetRequest,
} from "../src/renderer/features/tilesets/ui/tileset-entries";
import {
  fakeCore,
  projectId,
  result,
  slots,
  tilesetJob,
  uuid,
} from "./tileset-core";

const none: ReadonlySet<string> = new Set();
const twoSets = tilesetJob("10b1", [
  slots.done(1, "c401"),
  slots.done(2, "c402", uuid("5006")),
]);
const again = tilesetJob(
  "10b2",
  [{ ...slots.done(1, "c403"), id: uuid("9a") }],
  {
    replaces: { tilesetId: uuid("10b1"), slotId: uuid("511") },
  }
);
const approvedRecord = (
  sourceId: string
): Project["generationRecords"][number] => ({
  resultId: uuid("4e1"),
  sourceId,
  imagePath: "assets/moss.png",
  recordPath: "assets/moss.json",
  // A repaired set was approved, not the answer itself.
  approvedCandidateResultId: uuid("f111"),
  approvedRevision: {
    assetId: uuid("a55e"),
    revisionId: uuid("4e1"),
    sourceId,
    sha256: "a".repeat(64),
  },
});
const toReview = (
  jobs: ReturnType<typeof tilesetJob>[],
  records: Project["generationRecords"] = []
) => {
  const { approved, setAside } = reviewDecisions(jobs, records, none);
  return jobs.map(
    (job) => jobCounts(job, approved, setAside).unapproved.length
  );
};

const noScreen = () => null;
const pill = (core: ReturnType<typeof fakeCore>) => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ProjectCreation
        projects={core.orpc.projects}
        jobs={core.orpc.jobs}
        tilesets={core.orpc.tilesets}
        chooseFolder={async () => await Promise.resolve(null)}
        renderWorkspace={noScreen}
      />
    </QueryClientProvider>
  );
};

const link = (navigate: Navigate) => (
  <button
    type="button"
    onClick={() => {
      navigate("jobs", { jobId: uuid("10b1"), mode: "detail" });
    }}
  >
    Job
  </button>
);

describe("tileset jobs outside their tab", () => {
  afterEach(cleanup);

  it("keep the other slot in review after one is approved", () => {
    expect(toReview([twoSets])).toStrictEqual([2]);
    expect(
      toReview([twoSets], [approvedRecord(result("c401").sourceId)])
    ).toStrictEqual([1]);
  });

  it("count a redrawn candidate once", () => {
    expect(toReview([again, twoSets])).toStrictEqual([1, 1]);
  });

  it("open at the slot they draw", () => {
    expect(tilesetRequest(twoSets, uuid("512"))).toStrictEqual({
      tilesetId: uuid("10b1"),
      slotId: uuid("512"),
      screen: "review",
    });
    expect(tilesetRequest(again)).toStrictEqual({
      tilesetId: uuid("10b1"),
      slotId: uuid("511"),
      screen: "review",
    });
    expect(
      tilesetRequest(tilesetJob("10b1", [slots.failed(1)]), uuid("511"))
    ).toMatchObject({
      screen: "progress",
    });
  });

  it("are announced as tilesets under their own name", () => {
    const notify = vi.fn<(notice: JobNotice) => void>();
    const running = tilesetJob("10b1", [slots.running(1)]);
    const { rerender } = renderHook(
      ({ jobs }) => {
        useJobFinish(projectId, jobs, none, none, notify);
      },
      { initialProps: { jobs: [running] } }
    );
    rerender({ jobs: [tilesetJob("10b1", [slots.done(1, "c401")])] });
    expect(notify.mock.calls[0]?.[0]).toMatchObject({
      title: "1 tileset ready to review",
      body: "Moss",
    });
  });

  it("stay out of Generate and leave Jobs for the Tilesets tab", async () => {
    const user = userEvent.setup();
    const { orpc } = fakeCore({ jobs: [twoSets] });
    const openJob =
      vi.fn<NonNullable<Parameters<typeof JobQueue>[0]["openJob"]>>();
    const queries = new QueryClient();
    const view = (shown: "generate" | "jobs") => (
      <QueryClientProvider client={queries}>
        <JobQueue
          view={shown}
          jobs={orpc.jobs}
          styles={orpc.styles}
          editing={orpc.editing}
          projectId={projectId}
          diagnosis={undefined}
          openJob={openJob}
        />
      </QueryClientProvider>
    );
    const { rerender } = render(view("jobs"));
    const rail = await screen.findByRole("navigation", {
      name: "Generation jobs",
    });
    await user.click(
      await within(rail).findByRole("button", { name: /Moss/u })
    );
    expect(openJob).toHaveBeenLastCalledWith(uuid("10b1"), "review", undefined);
    await user.click(screen.getByRole("button", { name: "Review Moss · S2" }));
    expect(openJob).toHaveBeenLastCalledWith(
      uuid("10b1"),
      "review",
      uuid("512")
    );
    expect(screen.getAllByText("23 tiles · 64 px")).toHaveLength(2);
    expect(screen.getByRole("heading", { name: "Overview" })).toBeTruthy();
    rerender(view("generate"));
    const generate = screen
      .getAllByRole("button", { name: /Generate/u })[0]
      ?.closest(".composer-surface");
    expect(generate?.textContent).not.toContain("Moss");
  });

  it("show the finished ground, never the AI sheet", async () => {
    const core = fakeCore({ jobs: [twoSets] });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <JobQueue
          view="jobs"
          jobs={core.orpc.jobs}
          tilesets={core.orpc.tilesets}
          styles={core.orpc.styles}
          editing={core.orpc.editing}
          projectId={projectId}
          diagnosis={undefined}
        />
      </QueryClientProvider>
    );
    pill(core);
    const card = await screen.findByRole("button", {
      name: "Review Moss · S1",
    });
    const activity = await screen.findByRole("button", {
      name: /2 to review/u,
    });
    await waitFor(() => {
      expect(card.querySelector("canvas")).toBeTruthy();
      expect(activity.querySelector("canvas")).toBeTruthy();
    });
    expect(document.querySelector("img")).toBeNull();
    expect(core.calls.preview).not.toHaveBeenCalled();
  });

  it("keep a plain mark while the ground can't be shown", async () => {
    const core = fakeCore({
      jobs: [twoSets],
      looks: { c401: "SHEET_UNREADABLE" },
    });
    pill(core);
    const activity = await screen.findByRole("button", {
      name: /2 to review/u,
    });
    await waitFor(() => {
      expect(core.calls.cover).toHaveBeenCalledWith(
        { projectId, resultId: uuid("c401") },
        expect.anything()
      );
    });
    expect(activity.querySelector("svg, .status-dot")).toBeTruthy();
    expect(activity.querySelector("canvas, img")).toBeNull();
  });

  it("go to the Tilesets tab from any link to the job", async () => {
    const user = userEvent.setup();
    const { orpc } = fakeCore({ jobs: [twoSets] });
    const shown = vi.fn<(tileset: unknown, job: unknown) => void>();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ProjectCreation
          projects={orpc.projects}
          jobs={orpc.jobs}
          chooseFolder={async () => await Promise.resolve(null)}
          renderWorkspace={(
            _project,
            view,
            _library,
            navigate,
            _open,
            job,
            tileset
          ) => {
            shown(tileset, job);
            return (
              <>
                <output aria-label="View">{view}</output>
                {link(navigate)}
              </>
            );
          }}
        />
      </QueryClientProvider>
    );
    // The pill counts both candidates once the jobs are read.
    await screen.findByRole("button", { name: /2 to review/u });
    await user.click(screen.getByRole("button", { name: "Job" }));
    expect(screen.getByRole("status", { name: "View" }).textContent).toBe(
      "tilesets"
    );
    expect(shown).toHaveBeenLastCalledWith(
      { tilesetId: uuid("10b1"), slotId: uuid("511"), screen: "review" },
      undefined
    );
  });
});
