// @vitest-environment jsdom
import type { Approval, GenerationJob } from "@gameartcraft/contracts";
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
import { afterEach, describe, expect, it, vi } from "vitest";

import { JobQueue } from "../src/renderer/features/jobs/ui/job-queue";
import { jobTitle } from "../src/renderer/features/jobs/ui/job-view-model";
import type { ChangeSetAside } from "../src/renderer/features/library/ui/set-aside";
import {
  approvedView,
  characterAssetId,
  fail,
  fakeViews,
  inReview,
  plan,
  unfinished,
  viewJob,
} from "./character-view-jobs-fake";
import { projectId, result, slots, uuid } from "./tileset-core";

const northWest = viewJob("10b1", "nw", slots.done(1, "c322"));
const approval: Approval = {
  assetId: uuid("a117"),
  revisionId: uuid("ee17"),
  candidateResultId: uuid("c322"),
  revision: result("ee17"),
};

function open({
  jobs = [northWest],
  character = {
    views: [
      approvedView("w"),
      approvedView("n"),
      inReview("nw", "10b1", "c322"),
    ],
  },
  setAside = new Set<string>(),
  preview = {},
  prepare,
}: Parameters<typeof fakeViews>[0] & {
  setAside?: ReadonlySet<string>;
  preview?: ReturnType<typeof fakeViews>["state"]["preview"];
  prepare?: (fake: ReturnType<typeof fakeViews>) => void;
} = {}) {
  const fake = fakeViews({ jobs, character });
  fake.state.preview = preview;
  prepare?.(fake);
  const props = {
    changeSetAside: vi.fn<ChangeSetAside>(),
    openViews: vi.fn<(assetId: string) => void>(),
  };
  const queries = new QueryClient();
  const request = { jobId: uuid("10b1"), mode: "review" } as const;
  const surface = (aside: ReadonlySet<string>, hidden = false) => (
    <QueryClientProvider client={queries}>
      <div hidden={hidden}>
        <JobQueue
          view="jobs"
          jobs={fake.orpc.jobs}
          characters={fake.orpc.characters}
          styles={fake.orpc.styles}
          editing={fake.orpc.editing}
          projectId={projectId}
          diagnosis={undefined}
          reviewRequest={request}
          setAside={aside}
          {...props}
        />
      </div>
    </QueryClientProvider>
  );
  const { rerender } = render(surface(setAside));
  return {
    ...fake,
    ...props,
    user: userEvent.setup(),
    show: (aside: ReadonlySet<string>, hidden = false) => {
      rerender(surface(aside, hidden));
    },
  };
}

const alertText = async () => {
  const alert = await screen.findByRole("alert");
  return alert.textContent;
};
const question = async (text: string) => {
  await waitFor(() => {
    expect(
      document.querySelector("[aria-current=step]")?.textContent
    ).toContain(text);
  });
};
const approveButton = () =>
  screen.getByRole<HTMLButtonElement>("button", {
    name: "Approve north-west view",
  });
const answerAll = async (user: ReturnType<typeof userEvent.setup>) => {
  await question("Seen from behind, turned left?");
  await user.keyboard("yyyy");
  await waitFor(() => {
    expect(approveButton().disabled).toBeFalsy();
  });
};

describe("reviewing a direction view", () => {
  afterEach(cleanup);

  it("shows the view between its neighbours with the local checks", async () => {
    open();
    const strip = await screen.findByRole("list", {
      name: "New view and its neighbours",
    });
    await waitFor(() => {
      expect(
        within(strip)
          .getAllByRole("listitem")
          .map((item) => item.querySelector("header")?.textContent.trim())
      ).toStrictEqual(["W Approved", "NW New", "N Approved"]);
    });
    await within(strip).findByAltText("New North-west view");
    expect(within(strip).getByAltText("West view").getAttribute("src")).toBe(
      "data:image/png;base64,ee16"
    );
    for (const check of [
      "64 × 64 px",
      "Art height 47 px · reference 54 px",
      "12 colors from the character",
      "moved 2 px down",
      "Low top-down camera",
    ]) {
      expect(screen.getByText(check)).toBeTruthy();
    }
    // The generic review would approve the raw answer.
    expect(screen.queryByRole("button", { name: /^Keep C-/u })).toBeNull();
  });

  it("names the empty place next to it", async () => {
    open({ character: { views: [inReview("nw", "10b1", "c322")] } });
    await screen.findByText("West is not made yet.");
    expect(screen.getByText("North is not made yet.")).toBeTruthy();
  });

  it("approves the picture it showed once every answer is Yes", async () => {
    const { calls, state, user } = open();
    calls.approveView.mockImplementation(async () => {
      state.views = {
        ...state.views,
        views: [approvedView("w"), approvedView("n"), approvedView("nw")],
      };
      return await Promise.resolve(approval);
    });
    await question("Seen from behind, turned left?");
    expect(approveButton().disabled).toBeTruthy();
    await user.keyboard("y");
    await question("Same camera as the rest?");
    await user.click(screen.getByRole("button", { name: "Yes" }));
    await question("Sword in the right hand?");
    expect(
      screen.getByText(
        "It should sit on the right of the picture, as in the approved view."
      )
    ).toBeTruthy();
    expect(screen.getByText("New NW")).toBeTruthy();
    await screen.findByText("Approved N");
    await user.keyboard("y");
    await question("Shield on the left arm?");
    expect(approveButton().disabled).toBeTruthy();
    await user.keyboard("y");
    await user.click(approveButton());
    await screen.findByText(/Saved as Knight, north-west view\./u);
    expect(calls.approveView.mock.calls[0]?.[0]).toStrictEqual({
      projectId,
      resultId: uuid("c322"),
      expectedSha256: "b".repeat(64),
      answers: { facing: true, camera: true, equipment: [true, true] },
    });
  });

  it("goes from the answers to the approval and on with the keyboard", async () => {
    const { calls, state, user } = open();
    calls.approveView.mockImplementation(async () => {
      state.views = {
        ...state.views,
        views: [approvedView("w"), approvedView("n"), approvedView("nw")],
      };
      return await Promise.resolve(approval);
    });
    await answerAll(user);
    await waitFor(() => {
      expect(document.activeElement).toBe(approveButton());
    });
    await user.keyboard("{Enter}");
    await screen.findByText(/Saved as Knight, north-west view\./u);
    expect(calls.approveView).toHaveBeenCalledOnce();
    expect(document.activeElement?.textContent).toBe("Open all views");
  });

  it.each([
    ["n", "Wrong direction", { kind: "facing" }],
    ["yn", "Wrong camera angle", { kind: "camera" }],
    ["yyn", "Sword in wrong hand", { kind: "equipment", index: 0 }],
    ["yyyn", "Shield on wrong arm", { kind: "equipment", index: 1 }],
  ])("rejects after %s because of: %s", async (keys, words, reason) => {
    const { calls, user, show } = open();
    await question("Seen from behind, turned left?");
    await user.keyboard(keys);
    await screen.findByText(words);
    const note = screen.getByRole<HTMLTextAreaElement>("textbox");
    // Y and N are letters here, not answers.
    await user.type(note, "Any nylon");
    expect(note.value).toBe("Any nylon");
    await user.click(
      screen.getByRole("button", { name: "Reject north-west view" })
    );
    await waitFor(() => {
      expect(calls.rejectView.mock.calls[0]?.[0]).toStrictEqual({
        projectId,
        resultId: uuid("c322"),
        rejection: { reason, note: "Any nylon" },
      });
    });
    show(new Set([uuid("c322")]));
    await screen.findByRole("button", { name: "Review again" });
    expect(calls.approveView).not.toHaveBeenCalled();
  });

  it("takes an answer back", async () => {
    const { user } = open();
    await answerAll(user);
    await user.click(screen.getByRole("button", { name: /Same camera/u }));
    expect(approveButton().disabled).toBeTruthy();
    await user.keyboard("n");
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    await user.keyboard("y");
    expect(approveButton().disabled).toBeFalsy();
  });

  it("listens to no key while it is hidden", async () => {
    const { user, show } = open();
    await question("Seen from behind, turned left?");
    show(new Set(), true);
    await user.keyboard("y");
    expect(
      document.querySelector("[aria-current=step]")?.textContent
    ).toContain("Seen from behind");
  });

  it("clears the answers when the picture changed", async () => {
    const { calls, state, user } = open();
    calls.approveView.mockImplementation(() => {
      state.preview = { sha256: "d".repeat(64) };
      return fail("VIEW_CHANGED");
    });
    await answerAll(user);
    await user.click(approveButton());
    await expect(alertText()).resolves.toBe(
      "The view changed. Review it again."
    );
    await question("Seen from behind, turned left?");
    expect(approveButton().disabled).toBeTruthy();
  });

  it("keeps the answers when saving failed", async () => {
    const { calls, user } = open();
    calls.approveView.mockRejectedValueOnce(new ORPCError("WRITE_FAILED"));
    calls.approveView.mockResolvedValueOnce(approval);
    await answerAll(user);
    await user.click(approveButton());
    await expect(alertText()).resolves.toContain("Could not save the change.");
    await user.click(approveButton());
    await screen.findByText(/Saved as/u);
    const [first, second] = calls.approveView.mock.calls;
    expect(first?.[0]).toStrictEqual(second?.[0]);
  });

  it("offers to put an unusable picture away", async () => {
    const { changeSetAside, user } = open({
      prepare: ({ calls }) => {
        calls.viewPreview.mockRejectedValue(
          new ORPCError("VIEW_FRAME_INVALID")
        );
      },
    });
    await expect(alertText()).resolves.toContain(
      "The picture needs one whole character"
    );
    await user.click(screen.getByRole("button", { name: "Set aside" }));
    expect(changeSetAside).toHaveBeenCalledWith([uuid("c322")], true);
    expect(screen.queryByRole("list", { name: "Questions" })).toBeNull();
  });

  it("holds the approval while Codex still works on the request", async () => {
    const { user } = open({
      jobs: [viewJob("10b1", "nw", unfinished("c322", null))],
      preview: { completed: false },
    });
    await screen.findByText(/Codex is still finishing this request/u);
    await question("Seen from behind, turned left?");
    await user.keyboard("yyyy");
    expect(approveButton().disabled).toBeTruthy();
  });

  it("approves a picture whose request ended early", async () => {
    const { calls, user } = open({
      jobs: [viewJob("10b1", "nw", unfinished("c322", "interrupted"))],
    });
    calls.approveView.mockResolvedValue(approval);
    await answerAll(user);
    await user.click(approveButton());
    await expect(screen.findByText(/Saved as/u)).resolves.toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Retry/u })).toBeNull();
  });

  it("shows a rejected view with its reason and brings it back", async () => {
    const aside = new Set([uuid("c322")]);
    const { changeSetAside, openViews, user, show } = open({
      setAside: aside,
      character: {
        views: [
          {
            state: "rejected",
            facing: "nw",
            jobId: uuid("10b1"),
            resultId: uuid("c322"),
            plan,
            rejection: {
              reason: { kind: "equipment", index: 0 },
              note: "Look at the north view",
            },
          },
        ],
      },
    });
    await screen.findByText("Sword in wrong hand");
    expect(screen.getByText("Look at the north view")).toBeTruthy();
    const rail = screen.getByRole("navigation", { name: "Generation jobs" });
    expect(within(rail).getByText("Set aside")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Open all views" }));
    expect(openViews).toHaveBeenCalledWith(characterAssetId);
    await user.click(screen.getByRole("button", { name: "Review again" }));
    expect(changeSetAside).toHaveBeenCalledWith([uuid("c322")], false);
    show(new Set());
    await question("Seen from behind, turned left?");
  });

  it("moves the focus to the next question, then to the approval", async () => {
    const { user } = open();
    for (const text of [
      "Seen from behind, turned left?",
      "Same camera as the rest?",
      "Sword in the right hand?",
      "Shield on the left arm?",
    ]) {
      // oxlint-disable-next-line no-await-in-loop -- One question opens the next.
      await question(text);
      // oxlint-disable-next-line no-await-in-loop -- As above.
      await user.click(screen.getByRole("button", { name: "Yes" }));
    }
    await waitFor(() => {
      expect(document.activeElement).toBe(approveButton());
    });
  });

  it("asks about the equipment even when no item is named", async () => {
    const bare = viewJob("10b1", "nw", slots.done(1, "c322"));
    const { view } = bare.request;
    if (view) {
      bare.request.view = { ...view, plan: { ...plan, equipment: [] } };
    }
    const { calls, user } = open({ jobs: [bare] });
    calls.approveView.mockResolvedValue(approval);
    await question("Seen from behind, turned left?");
    await user.keyboard("yy");
    await question("Clothes and equipment as approved?");
    expect(approveButton().disabled).toBeTruthy();
    await user.keyboard("y");
    await user.click(approveButton());
    expect(calls.approveView.mock.calls[0]?.[0].answers).toStrictEqual({
      facing: true,
      camera: true,
      equipment: [true],
    });
  });

  it("offers to put an outdated picture away", async () => {
    const { calls, changeSetAside, user } = open();
    calls.approveView.mockRejectedValue(new ORPCError("VIEW_OUTDATED"));
    await answerAll(user);
    await user.click(approveButton());
    await expect(alertText()).resolves.toContain("Set it aside");
    await user.click(screen.getByRole("button", { name: "Set aside" }));
    expect(changeSetAside).toHaveBeenCalledWith([uuid("c322")], true);
  });

  it("judges no picture from memory once it can’t be prepared", async () => {
    const { calls, changeSetAside, user } = open();
    calls.approveView.mockRejectedValue(new ORPCError("VIEW_CHANGED"));
    await answerAll(user);
    calls.viewPreview.mockRejectedValue(new ORPCError("VIEW_FRAME_INVALID"));
    await user.click(approveButton());
    await user.click(await screen.findByRole("button", { name: "Set aside" }));
    expect(changeSetAside).toHaveBeenCalledWith([uuid("c322")], true);
    expect(screen.queryByRole("list", { name: "Questions" })).toBeNull();
  });

  it("keeps the focus in the review when the approval stays off", async () => {
    const { user } = open({
      jobs: [viewJob("10b1", "nw", unfinished("c322", null))],
      preview: { completed: false },
    });
    await question("Seen from behind, turned left?");
    await user.keyboard("yyy");
    await question("Shield on the left arm?");
    await user.click(screen.getByRole("button", { name: "Yes" }));
    await waitFor(() => {
      expect(document.activeElement?.className).toBe("view-review-body");
    });
  });

  it("names a newer picture that an older job drew", async () => {
    const older: GenerationJob = viewJob("10a9", "nw", slots.done(1, "c333"));
    open({
      jobs: [northWest, older],
      character: { views: [inReview("nw", "10a9", "c333")] },
    });
    await expect(
      screen.findByText(/newer picture of this direction/u)
    ).resolves.toBeTruthy();
  });

  it("names the newer picture of the same job", async () => {
    open({ character: { views: [inReview("nw", "10b1", "c333")] } });
    await screen.findByText(/newer picture of this direction/u);
    expect(
      screen.queryByRole("button", { name: "Approve north-west view" })
    ).toBeNull();
  });

  it("does not ask about a picture whose direction is approved", async () => {
    open({ character: { views: [approvedView("nw")] } });
    await screen.findByText(/north-west view is already approved/u);
    expect(
      screen.queryByRole("button", { name: "Approve north-west view" })
    ).toBeNull();
  });

  it("names the rejected picture it replaces", async () => {
    const older: GenerationJob = viewJob("10a9", "nw", slots.done(1, "c319"));
    open({ jobs: [northWest, older], setAside: new Set([uuid("c319")]) });
    const replaced = await screen.findByText("C-C319, set aside");
    expect(replaced.parentElement?.textContent).toContain("Replaces");
  });

  it("is named after the character and its direction", () => {
    expect(jobTitle(northWest)).toBe("Knight, north-west view");
  });
});
