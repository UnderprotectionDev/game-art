// @vitest-environment jsdom
import {
  clipDirectionErrors,
  motionClipOptions,
  startJobInputSchema,
} from "@gameartcraft/contracts";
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

import type { ClipLaunch } from "../src/renderer/features/characters/ui/clips/clip-launch";
import { JobQueue } from "../src/renderer/features/jobs/ui/job-queue";
import {
  approvedClip,
  clipAssetId,
  clipInReview,
  clipJob,
  clipJobId,
  clipRevisionId,
  diagnosis,
  doneJob,
  fakeClips,
  rejectedClip,
  ring,
  viewRevisionId,
  walkOf,
} from "./character-clips-fake";
import { characterAssetId, plan } from "./character-view-jobs-fake";
import { projectId, slots, uuid } from "./tileset-core";

const sevenOfEight = walkOf([
  ...ring
    .filter((facing) => facing !== "nw")
    .map((facing) => approvedClip(facing)),
  rejectedClip("nw"),
]);
const redo: ClipLaunch = {
  characterAssetId,
  action: "Walk",
  facings: ["nw"],
  note: "Wrong direction. He is seen from the side.",
};

function open(
  options: Parameters<typeof fakeClips>[0],
  launch: ClipLaunch = redo,
  {
    referenceLimit,
    prepare,
  }: {
    referenceLimit?: number;
    prepare?: (fake: ReturnType<typeof fakeClips>) => void;
  } = {}
) {
  const fake = fakeClips(options);
  prepare?.(fake);
  const props = {
    openJob: vi.fn<(jobId: string) => void>(),
    openViews: vi.fn<(assetId: string) => void>(),
  };
  const openAnimations = vi.fn<() => void>();
  const close = vi.fn<() => void>();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <JobQueue
        view="generate"
        jobs={fake.orpc.jobs}
        characters={fake.orpc.characters}
        styles={fake.orpc.styles}
        editing={fake.orpc.editing}
        projectId={projectId}
        diagnosis={{ ...diagnosis, referenceLimit }}
        clipRequest={{ launch, core: fake.orpc, openAnimations, close }}
        {...props}
      />
    </QueryClientProvider>
  );
  return {
    ...fake,
    ...props,
    openAnimations,
    close,
    user: userEvent.setup(),
    sent: () =>
      fake.calls.start.mock.calls.map(([request]) =>
        startJobInputSchema.parse(request)
      ),
  };
}

const ready = async (name: string | RegExp) => {
  const button = await screen.findByRole<HTMLButtonElement>("button", { name });
  await waitFor(() => {
    expect(button.disabled).toBeFalsy();
  });
  return button;
};
const button = (name: string | RegExp) =>
  screen.getByRole<HTMLButtonElement>("button", { name });
const clipOf = ({
  motion,
}: ReturnType<ReturnType<typeof open>["sent"]>[number]) =>
  motionClipOptions(motion);

describe("making clips by direction", () => {
  afterEach(cleanup);

  it("redoes one direction with its view, a step and the reason", async () => {
    const { user, sent, calls, openAnimations, close } = open({
      actions: [sevenOfEight],
    });
    const make = await ready(/^Redo north-west walk/u);
    const stage = within(
      screen.getByRole("region", { name: "Will go to Codex" })
    );
    stage.getByText("2 images");
    stage.getByRole("img", { name: "Approved views: North-west" });
    stage.getByRole("img", { name: "Steps: North walk, frame 3" });
    expect(calls.start).not.toHaveBeenCalled();
    await user.click(make);
    await screen.findByText("1 clip sent");
    const [request] = sent();
    expect(request).toStrictEqual({
      projectId,
      requestId: request?.requestId,
      prompt:
        "Knight, north-west walk. Wrong direction. He is seen from the side.",
      candidateCount: 1,
      settings: {
        artType: "pixelArt",
        targetSize: { width: 64, height: 64 },
        grid: "none",
        transparentBackground: true,
      },
      referenceRevisionId: viewRevisionId("nw"),
      motion: {
        clip: {
          preset: "walk",
          name: "Walk",
          frames: 6,
          plays: "loop",
          view: {
            characterAssetId,
            characterName: "Knight",
            facing: "nw",
            plan,
          },
          step: {
            assetId: clipAssetId("n"),
            revisionId: clipRevisionId("n"),
            frame: 3,
          },
        },
      },
    });
    await user.click(
      screen.getAllByRole("button", { name: "Back to animations" })[1] ??
        button("Back to animations")
    );
    expect(close).toHaveBeenCalledOnce();
    expect(openAnimations).toHaveBeenCalledOnce();
  });

  it("sends and shows no step when Codex takes one picture", async () => {
    const { user, sent } = open({ actions: [sevenOfEight] }, redo, {
      referenceLimit: 1,
    });
    const make = await ready(/^Redo north-west walk/u);
    screen.getByText("1 image");
    screen.getByText("Codex takes 1 image this time, so no step goes with it.");
    await user.click(make);
    await screen.findByText("1 clip sent");
    expect(sent().map((request) => clipOf(request)?.step)).toStrictEqual([
      undefined,
    ]);
  });

  it("names the character's palette in the request", async () => {
    const palette = { id: uuid("9a1e"), name: "Ember 16" };
    const { user, sent } = open({ actions: [sevenOfEight] }, redo, {
      prepare: ({ state }) => {
        state.views = { ...state.views, palette };
      },
    });
    await user.click(await ready(/^Redo north-west walk/u));
    await screen.findByText("1 clip sent");
    expect(sent()[0]?.paletteId).toBe(palette.id);
  });

  it("makes a new action in the picked directions only", async () => {
    const { user, sent } = open(
      { actions: [sevenOfEight] },
      { characterAssetId, facings: ["n", "s"] }
    );
    await user.selectOptions(
      await screen.findByRole("combobox", { name: "Action" }),
      "Jump"
    );
    screen.getByText("No approved jump to take a step from yet.");
    expect(button("Once").getAttribute("aria-pressed")).toBe("true");
    await user.click(button("North"));
    await user.click(button("8"));
    await user.click(await ready(/^Make south jump/u));
    await screen.findByText("1 clip sent");
    expect(sent().map(clipOf)).toStrictEqual([
      {
        preset: "custom",
        name: "Jump",
        frames: 8,
        plays: "once",
        view: { characterAssetId, characterName: "Knight", facing: "s", plan },
      },
    ]);
    expect(sent()[0]?.prompt).toBe(
      "Knight, south jump. Crouch, take off, tuck the legs and land back on the original ground line."
    );
  });

  it("offers no direction that has no view, is on its way or waits", async () => {
    const { user, openViews } = open(
      {
        actions: [walkOf([clipInReview("s")])],
        jobs: [doneJob("s"), clipJob("w", slots.running(1))],
        views: ["n", "s", "w"],
      },
      { characterAssetId, action: "Walk", facings: ["n", "e", "s", "w"] }
    );
    await ready(/^Make north walk/u);
    screen.getByText("Being made: W. Waiting for review: S.");
    screen.getByText(/No approved view yet: NE, E, SE, SW, NW/u);
    expect(
      ["East", "South", "West"].map((name) =>
        button(name).getAttribute("aria-disabled")
      )
    ).toStrictEqual(["true", "true", "true"]);
    await user.click(button("Open views"));
    expect(openViews).toHaveBeenCalledWith(characterAssetId);
  });

  it("keeps a refused direction and says why", async () => {
    const { user, calls } = open(
      { actions: [] },
      { characterAssetId, action: "Walk", facings: ["n", "s"] }
    );
    calls.start.mockRejectedValueOnce(
      new ORPCError("CONFLICT", { message: "changed" })
    );
    await user.click(await ready(/^Make 2 clips/u));
    await screen.findByRole("alert");
    screen.getByText(/1 clip sent · 1 not sent/u);
    expect(calls.start).toHaveBeenCalledTimes(2);
    await user.click(await ready(/^Make .* walk/u));
    await screen.findByText("2 clips sent");
    expect(calls.start).toHaveBeenCalledTimes(3);
  });

  it("opens the job of a sent clip", async () => {
    const { user, openJob } = open({ actions: [sevenOfEight] });
    await ready(/^Redo north-west walk/u);
    await user.keyboard("{Meta>}{Enter}{/Meta}{Control>}{Enter}{/Control}");
    await user.click(await screen.findByRole("button", { name: "Open Jobs" }));
    expect(openJob.mock.calls[0]?.[0]).toBe(clipJobId("nw"));
  });

  it("reads the character again after an error", async () => {
    const { user } = open({ actions: [sevenOfEight] }, redo, {
      prepare: ({ calls }) => {
        calls.clips.mockRejectedValueOnce(new ORPCError("PROJECT_REQUIRED"));
      },
    });
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(
      clipDirectionErrors.PROJECT_REQUIRED.message
    );
    await user.click(button("Try again"));
    await ready(/^Redo north-west walk/u);
  });
});
