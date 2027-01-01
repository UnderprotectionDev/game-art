// @vitest-environment jsdom
import type { ClipAsset, ClipTarget, Project } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { isRedrawn } from "../src/renderer/features/characters/ui/clips/clip-direction";
import { JobQueue } from "../src/renderer/features/jobs/ui/job-queue";
import type { ChangeSetAside } from "../src/renderer/features/library/ui/set-aside";
import { ProjectCreation } from "../src/renderer/features/projects/ui/project-creation";
import { reviewDecisions } from "../src/renderer/features/tilesets/ui/tileset-entries";
import { characterAssetId, plan, unfinished } from "./character-view-jobs-fake";
import {
  approvedClip,
  clipInReview,
  clipJob,
  direction,
  fakeDirectionClips,
  openedClip,
} from "./direction-review-fake";
import { fakeCore, projectId, slots, uuid } from "./tileset-core";

type Fake = ReturnType<typeof fakeDirectionClips>;
type Clips = ReturnType<typeof clipInReview>;

const savedClip: Project["generationRecords"][number] = {
  resultId: uuid("c322"),
  sourceId: uuid("c322"),
  recordPath: "walk.generation.json",
  imagePath: "walk.png",
  clip: {
    jobId: uuid("10b1"),
    title: "Walk",
    referenceRevisionId: uuid("ee17"),
    frames: 6,
    plays: "loop",
  },
};

function open({
  setAside = new Set<string>(),
  resultId,
  saved = false,
  prepare,
  ...project
}: Parameters<typeof fakeDirectionClips>[0] & {
  setAside?: ReadonlySet<string>;
  /** Asked for by its result, as the clip editor does. */
  resultId?: string;
  /** The project keeps the clip in its records. */
  saved?: boolean;
  prepare?: (fake: Fake) => void;
} = {}) {
  const fake = fakeDirectionClips(project);
  prepare?.(fake);
  const props = {
    changeSetAside: vi.fn<ChangeSetAside>(),
    openCharacter: vi.fn<(assetId: string) => void>(),
    openClip: vi.fn<(target: ClipTarget) => void>(),
  };
  const queries = new QueryClient();
  const request = { jobId: uuid("10b1"), mode: "review", resultId } as const;
  const surface = (aside: ReadonlySet<string>) => (
    <QueryClientProvider client={queries}>
      <JobQueue
        view="jobs"
        jobs={fake.orpc.jobs}
        characters={fake.orpc.characters}
        clips={fake.orpc.clips}
        styles={fake.orpc.styles}
        editing={fake.orpc.editing}
        projectId={projectId}
        diagnosis={undefined}
        reviewRequest={request}
        setAside={aside}
        generationRecords={saved ? [savedClip] : undefined}
        {...props}
      />
    </QueryClientProvider>
  );
  const { rerender } = render(surface(setAside));
  return {
    ...fake,
    ...props,
    user: userEvent.setup(),
    putAside: (aside: ReadonlySet<string>) => {
      rerender(surface(aside));
    },
  };
}

const stages = async () =>
  await screen.findByRole("list", { name: "New clip and its neighbours" });
const stageHeads = (list: HTMLElement) =>
  within(list)
    .getAllByRole("listitem")
    .map((item) => item.querySelector("header")?.textContent.trim());
const question = async (text: string) => {
  await waitFor(() => {
    expect(
      document.querySelector(".view-review-questions [aria-current=step]")
        ?.textContent
    ).toContain(text);
  });
};
const approveButton = () =>
  screen.getByRole<HTMLButtonElement>("button", {
    name: "Approve north-west walk",
  });
const answerAll = async (user: ReturnType<typeof userEvent.setup>) => {
  await question("Seen from behind, turned left?");
  await user.keyboard("yyyy");
  await waitFor(() => {
    expect(approveButton().disabled).toBeFalsy();
  });
};
const alertText = async () => {
  const alert = await screen.findByRole("alert");
  return alert.textContent;
};
const button = (name: string) => screen.getByRole("button", { name });
const jobList = () =>
  screen.getByRole("navigation", { name: "Generation jobs" });
/** The frame each strip marks. */
const currentFrames = () =>
  screen
    .getAllByRole("region", { name: /frames$/u })
    .map((row) =>
      [...row.querySelectorAll("li")].findIndex((tile) =>
        tile.hasAttribute("aria-current")
      )
    );

/** The approved north-west walk in the project's clip list. */
const northWestAsset = (
  resultId: string,
  earlier: string[] = []
): ClipAsset => ({
  assetId: uuid("a017"),
  name: "Knight, north-west walk",
  origin: {
    jobId: uuid("10a0"),
    resultId,
    referenceRevisionId: uuid("ee17"),
  },
  direction: direction("nw"),
  separate: false,
  active: {
    revisionId: uuid("e017"),
    number: 1,
    frames: 6,
    lengthMs: 600,
  },
  edited: false,
  editUnreadable: false,
  approvedResultIds: [...earlier, resultId],
});

/** The answer of the core to the approval of the north-west walk. */
function approves({ calls, state, show }: Fake, waiting: Clips[] = []) {
  calls.approveClip.mockImplementation(async () => {
    show([
      approvedClip("w", "a016"),
      approvedClip("n", "a010"),
      approvedClip("nw", "a017"),
      ...waiting,
    ]);
    const saved = openedClip({ kind: "asset", assetId: uuid("a017") }, "nw", {
      origin: {
        jobId: uuid("10b1"),
        resultId: uuid("c322"),
        referenceRevisionId: uuid("ee17"),
      },
    });
    state.opened.set(uuid("c322"), saved);
    return await Promise.resolve(saved.document);
  });
}

describe("reviewing one direction of a walk", () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    vi.stubGlobal("matchMedia", () => ({
      matches: true,
      addEventListener: vi.fn<() => void>(),
      removeEventListener: vi.fn<() => void>(),
    }));
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("shows the new clip between its approved neighbours", async () => {
    open();
    const list = await stages();
    await waitFor(() => {
      expect(stageHeads(list)).toStrictEqual([
        "W Approved",
        "NW New",
        "N Approved",
      ]);
    });
    await within(list).findByRole("img", { name: "North Walk, frame 1" });
    expect(
      within(list).getByRole("img", { name: "New north-west walk, frame 1" })
    ).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "Knight walk, north-west only" })
    ).toBeTruthy();
    expect(screen.getByText("6 frames, 600 ms")).toBeTruthy();
    // North shows the right hand where north-west does; west hides it.
    expect(
      screen
        .getAllByRole("region", { name: /frames$/u })
        .map((row) => row.querySelector("header")?.textContent.trim())
    ).toStrictEqual(["NW, newC-C322", "NA-A010/R1"]);
  });

  it("steps every clip together, also one of another length", async () => {
    const { user } = open({
      prepare: ({ state }) => {
        state.opened.set(
          uuid("a010"),
          openedClip({ kind: "asset", assetId: uuid("a010") }, "n", {
            frames: 4,
          })
        );
      },
    });
    const list = await stages();
    await within(list).findByRole("img", { name: "North Walk, frame 1" });
    await user.click(button("Next frame"));
    await user.click(button("Next frame"));
    await user.click(button("Next frame"));
    expect(screen.getByText("4 / 6")).toBeTruthy();
    expect(currentFrames()).toStrictEqual([3, 3]);
    // The shorter clip waits on its last frame.
    await user.click(button("Next frame"));
    expect(currentFrames()).toStrictEqual([4, 3]);
    await user.click(button("Next frame"));
    expect(currentFrames()).toStrictEqual([5, 3]);
  });

  it("plays and pauses with the space key", async () => {
    const { user } = open();
    await stages();
    await user.keyboard(" ");
    await screen.findByRole("button", { name: "Pause" });
    expect(screen.queryByRole("button", { name: "Play" })).toBeNull();
    await user.keyboard(" ");
    await screen.findByRole("button", { name: "Play" });
    expect(screen.queryByRole("button", { name: "Pause" })).toBeNull();
  });

  it("says which neighbour is missing instead of drawing one", async () => {
    open({
      clips: [
        clipInReview("nw", "10b1", "c322"),
        {
          facing: "n",
          approved: null,
          pending: {
            state: "rejected",
            jobId: uuid("10b0"),
            resultId: uuid("c300"),
            plan,
            rejection: null,
          },
        },
      ],
    });
    await screen.findByText("West is not made yet.");
    expect(screen.getByText("North was set aside.")).toBeTruthy();
    await question("Seen from behind, turned left?");
    expect(screen.getByText(/No other clip changes\./u)).toBeTruthy();
  });

  it("asks for each item with the new clip next to an approved one", async () => {
    const { user } = open();
    await question("Seen from behind, turned left?");
    await user.keyboard("y");
    await question("Same camera as the rest?");
    await user.click(button("Yes"));
    await question("Sword in the right hand?");
    expect(
      screen.getByText("It should sit on the right, as in the north walk.")
    ).toBeTruthy();
    expect(screen.getByText("New NW")).toBeTruthy();
    expect(screen.getByText("Approved N")).toBeTruthy();
    await user.keyboard("y");
    expect(
      screen.getByText(
        "Answer the last question first. The other two clips do not change."
      )
    ).toBeTruthy();
    expect(approveButton().disabled).toBeTruthy();
  });

  it("approves only this direction once every answer is Yes", async () => {
    const { calls, openCharacter, user } = open({ prepare: approves });
    await answerAll(user);
    await user.click(approveButton());
    await screen.findByText(/Saved as Knight walk, north-west\./u);
    expect(calls.approveClip).toHaveBeenCalledOnce();
    expect(calls.approveClip.mock.calls[0]?.[0]).toMatchObject({
      projectId,
      jobId: uuid("10b1"),
      resultId: uuid("c322"),
      version: 6,
      answers: { facing: true, camera: true, equipment: [true, true] },
    });
    await user.click(button("Open Knight"));
    expect(openCharacter).toHaveBeenCalledWith(characterAssetId);
  });

  it("rejects with the reason of the question and brings the clip back", async () => {
    const { calls, changeSetAside, putAside, user } = open();
    await question("Seen from behind, turned left?");
    await user.keyboard("yyn");
    await screen.findByText("Sword in wrong hand");
    await user.type(screen.getByRole("textbox"), "Any nylon");
    await user.click(button("Reject north-west walk"));
    await waitFor(() => {
      expect(calls.rejectClip.mock.calls[0]?.[0]).toStrictEqual({
        projectId,
        jobId: uuid("10b1"),
        resultId: uuid("c322"),
        rejection: {
          reason: { kind: "equipment", index: 0 },
          note: "Any nylon",
        },
      });
    });
    putAside(new Set([uuid("c322")]));
    await user.click(
      await screen.findByRole("button", { name: "Review again" })
    );
    expect(changeSetAside).toHaveBeenCalledWith([uuid("c322")], false);
    putAside(new Set());
    await question("Seen from behind, turned left?");
  });

  it("names the rejected clip and the approved Revision it replaces", async () => {
    open({
      clips: [
        approvedClip("n", "a010"),
        {
          ...approvedClip("nw", "a017"),
          pending: {
            state: "inReview",
            jobId: uuid("10b1"),
            resultId: uuid("c322"),
            plan,
            replaces: {
              resultId: uuid("c319"),
              plan,
              rejection: { reason: { kind: "facing" }, note: "" },
            },
          },
        },
      ],
    });
    await screen.findByText("C-C319, set aside for direction");
    expect(screen.getByText("A-A017/R1, approved")).toBeTruthy();
  });

  it("warns before an approval drops an edit nobody approved", async () => {
    const { openClip, user } = open({
      clips: [
        {
          ...approvedClip("nw", "a017"),
          pending: clipInReview("nw", "10b1", "c322").pending,
        },
      ],
      prepare: ({ state }) => {
        state.list = {
          damaged: 0,
          clips: [{ ...northWestAsset(uuid("c300")), edited: true }],
        };
      },
    });
    await screen.findByText(/Approving this clip drops that edit\./u);
    await user.click(button("Open the edit"));
    expect(openClip).toHaveBeenCalledWith({
      kind: "asset",
      assetId: uuid("a017"),
    });
  });

  it.each([
    ["CLIP_OUTDATED", "Set aside"],
    ["CLIP_UNFINISHED", "Fix a frame"],
    ["EDIT_UNREADABLE", "Open in clip editor"],
    ["CHARACTER_UNSUPPORTED", "Open Knight"],
  ] as const)("offers a way out of %s", async (code, name) => {
    const { calls, user } = open();
    calls.approveClip.mockRejectedValue(new ORPCError(code));
    await answerAll(user);
    await user.click(approveButton());
    const alert = await screen.findByRole("alert");
    expect(
      within(alert.parentElement ?? alert).getAllByRole("button", { name })
    ).toHaveLength(1);
  });

  it("puts an outdated clip away", async () => {
    const { calls, changeSetAside, user } = open();
    calls.approveClip.mockRejectedValue(new ORPCError("CLIP_OUTDATED"));
    await answerAll(user);
    await user.click(approveButton());
    await expect(alertText()).resolves.toContain(
      "made from another view, camera, equipment or palette"
    );
    await user.click(button("Set aside"));
    expect(changeSetAside).toHaveBeenCalledWith([uuid("c322")], true);
  });

  it("leads to the job that draws the direction again", async () => {
    const { calls, user } = open({
      jobs: [
        clipJob("20b1", "nw", slots.running(1)),
        clipJob("10b1", "nw", slots.done(1, "c322")),
      ],
    });
    calls.approveClip.mockRejectedValue(new ORPCError("CLIP_BEING_MADE"));
    await answerAll(user);
    await user.click(approveButton());
    await user.click(
      await screen.findByRole("button", { name: "Open its job" })
    );
    await screen.findByRole("region", { name: "Drawing the clip" });
    expect(button("Cancel")).toBeTruthy();
  });

  it("asks again when the clip changed", async () => {
    const { calls, state, user } = open();
    calls.approveClip.mockImplementation(() => {
      state.opened.set(
        uuid("c322"),
        openedClip(
          { kind: "candidate", jobId: uuid("10b1"), resultId: uuid("c322") },
          "nw",
          {
            version: 9,
          }
        )
      );
      throw new ORPCError("CLIP_CHANGED");
    });
    await answerAll(user);
    await user.click(approveButton());
    await expect(alertText()).resolves.toBe(
      "The clip changed. Review it again."
    );
    await question("Seen from behind, turned left?");
    expect(approveButton().disabled).toBeTruthy();
    await answerAll(user);
    await user.click(approveButton());
    await waitFor(() => {
      expect(
        calls.approveClip.mock.calls.map(([{ version }]) => version)
      ).toStrictEqual([6, 9]);
    });
  });

  it("asks the core for the same approval again when the answer was lost", async () => {
    const fake = open();
    const { calls, user } = fake;
    calls.approveClip.mockRejectedValueOnce(new Error("lost"));
    await answerAll(user);
    await user.click(approveButton());
    await expect(alertText()).resolves.toContain("Try again.");
    approves(fake);
    await user.click(approveButton());
    await screen.findByText(/Saved as Knight walk, north-west\./u);
    const [first, second] = calls.approveClip.mock.calls;
    expect(second?.[0].operationId).toBe(first?.[0].operationId);
  });

  it("holds the approval while Codex still works on the request", async () => {
    const { user } = open({
      jobs: [clipJob("10b1", "nw", unfinished("c322", null))],
    });
    await screen.findByText(/Codex is still finishing/u);
    await question("Seen from behind, turned left?");
    await user.keyboard("yyyy");
    await screen.findByText(/This clip can't be approved now\./u);
    expect(approveButton().disabled).toBeTruthy();
  });

  it("leads from a replaced clip to the newer one", async () => {
    const { user } = open({
      jobs: [
        clipJob("20b1", "nw", slots.done(1, "c400")),
        clipJob("10b1", "nw", slots.done(1, "c322")),
      ],
      clips: [clipInReview("nw", "20b1", "c400")],
      prepare: ({ state }) => {
        state.opened.set(
          uuid("c322"),
          openedClip(
            { kind: "candidate", jobId: uuid("10b1"), resultId: uuid("c322") },
            "nw"
          )
        );
      },
    });
    await screen.findByText(
      "A newer clip of this direction replaced this one."
    );
    expect(screen.queryByRole("list", { name: "Questions" })).toBeNull();
    await user.click(button("Open the newer clip"));
    await screen.findByRole("heading", { name: "C-C400" });
    await question("Seen from behind, turned left?");
  });

  it("moves on to the next direction that waits", async () => {
    const { user } = open({
      jobs: [
        clipJob("20b1", "s", slots.done(1, "c500")),
        clipJob("10b1", "nw", slots.done(1, "c322")),
      ],
      clips: [
        clipInReview("s", "20b1", "c500"),
        clipInReview("nw", "10b1", "c322"),
      ],
      prepare: (fake) => {
        approves(fake, [clipInReview("s", "20b1", "c500")]);
      },
    });
    await answerAll(user);
    await user.click(approveButton());
    await user.click(
      await screen.findByRole("button", { name: "Review south walk" })
    );
    await screen.findByRole("heading", { name: "Knight walk, south only" });
    await question("Seen from the front?");
    expect(button("Approve south walk")).toBeTruthy();
  });

  it("keeps the other tools of a clip in reach", async () => {
    const { openClip, user } = open();
    await stages();
    await user.click(button("Open in clip editor"));
    expect(openClip).toHaveBeenCalledWith({
      kind: "candidate",
      jobId: uuid("10b1"),
      resultId: uuid("c322"),
    });
    await user.click(button("Fix a frame"));
    await user.click(
      await screen.findByRole("button", { name: "‹ Direction review" })
    );
    await stages();
    await user.click(button("Job details"));
    await user.click(
      await screen.findByRole("button", { name: /Review clip/u })
    );
    await stages();
  });

  it("opens the review from the job list and counts it there", async () => {
    const { user } = open();
    await stages();
    expect(within(jobList()).getByText("1 needs you")).toBeTruthy();
    await user.click(button("‹ Jobs"));
    const row = within(jobList()).getByRole("button", { name: /Knight walk/u });
    expect(row.textContent).toContain("To review");
    await user.click(row);
    await stages();
  });

  it("reviews a clip whose job left the list", async () => {
    const { calls, user } = open({
      jobs: [],
      saved: true,
      resultId: uuid("c322"),
      prepare: approves,
    });
    await stages();
    await answerAll(user);
    await user.click(approveButton());
    await screen.findByText(/Saved as Knight walk, north-west\./u);
    expect(calls.approveClip).toHaveBeenCalledOnce();
  });

  it("reviews a color match by its own result after the job left the list", async () => {
    const { calls } = open({
      jobs: [],
      clips: [clipInReview("nw", "10b1", "c399")],
      saved: true,
      resultId: uuid("c399"),
    });
    await stages();
    expect(calls.openClip).toHaveBeenCalledWith(
      expect.objectContaining({
        target: {
          kind: "candidate",
          jobId: uuid("10b1"),
          resultId: uuid("c399"),
        },
      }),
      expect.anything()
    );
  });

  it("says in the title bar that a clip waits", async () => {
    const { orpc } = fakeDirectionClips();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ProjectCreation
          projects={fakeCore({}).orpc.projects}
          jobs={orpc.jobs}
          clips={orpc.clips}
          chooseFolder={async () => await Promise.resolve(null)}
          renderWorkspace={() => null}
        />
      </QueryClientProvider>
    );
    await expect(
      screen.findByRole("button", { name: /1 clip to review/u })
    ).resolves.toBeTruthy();
  });

  it("counts only the newest clip of a direction as waiting", () => {
    const older = clipJob("10b1", "nw", slots.done(1, "c322"));
    const newer = clipJob("20b1", "nw", slots.done(1, "c400"));
    const south = clipJob("30b1", "s", slots.done(1, "c500"));
    const first = reviewDecisions([newer, older, south], [], new Set());
    expect([...first.approved]).toStrictEqual([]);
    expect([...first.setAside]).toStrictEqual([uuid("c322")]);

    const saved = reviewDecisions([newer, older, south], [], new Set(), [
      northWestAsset(uuid("c400"), [uuid("c322")]),
    ]);
    expect([...saved.approved]).toStrictEqual([uuid("c322"), uuid("c400")]);
    expect([...saved.setAside]).toStrictEqual([]);
  });

  it("offers another try when the clip can't be opened", async () => {
    const { calls, user } = open({
      prepare: ({ calls: core }) => {
        core.openClip.mockRejectedValueOnce(new ORPCError("CLIP_UNFINISHED"));
      },
    });
    const alert = await screen.findByRole("alert");
    expect(
      within(alert).getByRole("button", { name: "Fix a frame" })
    ).toBeTruthy();
    await user.click(within(alert).getByRole("button", { name: "Try again" }));
    await stages();
    expect(calls.openClip.mock.calls.length).toBeGreaterThan(1);
  });

  it("says when the other directions can't be read", async () => {
    const { user } = open({
      prepare: ({ calls }) => {
        calls.clips.mockRejectedValue(new ORPCError("CLIP_UNAVAILABLE"));
      },
    });
    await expect(alertText()).resolves.toContain("Could not read this clip");
    expect(button("Try again")).toBeTruthy();
    await user.keyboard("y");
    await question("Same camera as the rest?");
  });

  it("sees a direction that a newer job draws again", () => {
    const older = clipJob("10b1", "nw", slots.done(1, "c322"));
    const newer = clipJob("20b1", "nw", slots.done(1, "c400"));
    const south = clipJob("30b1", "s", slots.done(1, "c500"));
    const jobs = [south, newer, older];
    expect(jobs.map((job) => isRedrawn(job, jobs))).toStrictEqual([
      false,
      false,
      true,
    ]);
  });
});
