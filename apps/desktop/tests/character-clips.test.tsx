// @vitest-environment jsdom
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
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CharacterCardSurface } from "../src/renderer/features/characters/ui/character-card";
import {
  approvedClip,
  clipAssetId,
  clipInReview,
  clipJob,
  clipJobId,
  clipResultId,
  doneJob,
  fakeClips,
  listedClip,
  rejectedClip,
  ring,
  savedMatch,
  walkOf,
} from "./character-clips-fake";
import { characterAssetId } from "./character-view-jobs-fake";
import { slots } from "./tileset-core";

type SurfaceProps = ComponentProps<typeof CharacterCardSurface>;

function open(
  options: Parameters<typeof fakeClips>[0],
  props: Partial<SurfaceProps> = {},
  prepare?: (fake: ReturnType<typeof fakeClips>) => void
) {
  const fake = fakeClips(options);
  prepare?.(fake);
  const actions = {
    openClip: vi.fn<SurfaceProps["openClip"]>(),
    openSheet: vi.fn<SurfaceProps["openSheet"]>(),
    openGodot: vi.fn<SurfaceProps["openGodot"]>(),
    onMakeViews: vi.fn<SurfaceProps["onMakeViews"]>(),
    onMakeClips: vi.fn<SurfaceProps["onMakeClips"]>(),
    onSetAside: vi.fn<NonNullable<SurfaceProps["onSetAside"]>>(),
    onNewAnimation: vi.fn<SurfaceProps["onNewAnimation"]>(),
    onReview: vi.fn<SurfaceProps["onReview"]>(),
    onOpenAsset: vi.fn<SurfaceProps["onOpenAsset"]>(),
    onBack: vi.fn<SurfaceProps["onBack"]>(),
  };
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CharacterCardSurface
        orpc={fake.orpc}
        project={fake.project}
        assetId={characterAssetId}
        section="animations"
        hidden={false}
        {...actions}
        {...props}
      />
    </QueryClientProvider>
  );
  return { ...fake, ...actions, user: userEvent.setup() };
}

const sevenOfEight = walkOf([
  ...ring
    .filter((facing) => facing !== "nw")
    .map((facing) => approvedClip(facing)),
  rejectedClip("nw"),
]);
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const findButton = async (name: string | RegExp) =>
  await screen.findByRole("button", { name });
const details = () =>
  screen.getByRole("complementary", { name: "Clip details" });
const tiles = () =>
  within(screen.getByRole("group", { name: "Directions" }))
    .getAllByRole("button")
    .map((tile) => tile.getAttribute("aria-label"));

describe("character animations by direction", () => {
  afterEach(cleanup);

  it("opens on the rejected direction and asks for that one alone", async () => {
    const { user, onMakeClips } = open({ actions: [sevenOfEight] });
    const redo = await findButton("Redo north-west in Generate");
    expect(tiles()).toStrictEqual([
      "North-west, set aside",
      "North, approved",
      "North-east, approved",
      "West, approved",
      "East, approved",
      "South-west, approved",
      "South, approved",
      "South-east, approved",
    ]);
    const rail = within(details());
    rail.getByRole("heading", { name: "North-west walk" });
    rail.getByText("Wrong direction");
    rail.getByText("He is seen from the side.");
    rail.getByText("NW view, approved");
    rail.getByText("N walk, frame 3");
    rail.getByText("Gives the step only");
    rail.getByText("Nothing is sent yet. The other seven stay.");
    button("Views 8 of 8 approved");
    button("Walk 7 of 8 approved, 1 to redo");
    await user.click(redo);
    expect(onMakeClips).toHaveBeenCalledExactlyOnceWith({
      characterAssetId,
      action: "Walk",
      facings: ["nw"],
      note: "Wrong direction. He is seen from the side.",
    });
  });

  it("claims no step when Codex takes one picture", async () => {
    open({ actions: [sevenOfEight] }, { referenceLimit: 1 });
    await findButton("Redo north-west in Generate");
    within(details()).getByText(
      "Codex takes 1 image this time, so no step goes with it."
    );
    expect(screen.queryByText("Gives the step only")).toBeNull();
  });

  it("steps every direction together", async () => {
    const { user } = open({ actions: [sevenOfEight] });
    await screen.findByText("All eight step together");
    await user.click(button("Pause"));
    await user.click(button("Next frame"));
    expect(screen.getAllByText("2 / 6")).toHaveLength(2);
    await user.click(button("Previous frame"));
    expect(screen.getAllByText("1 / 6")).toHaveLength(2);
  });

  it("lets shorter clips wait for the longest one", async () => {
    const { user } = open({
      actions: [sevenOfEight],
      frames: { n: 4, e: 8 },
    });
    await screen.findByText("Shorter clips wait for the longest");
    await user.click(button("Pause"));
    await user.click(button("Previous frame"));
    expect(screen.getAllByText("8 / 8")).toHaveLength(2);
  });

  it("picks a direction with the arrow keys, and leaves them to other controls", async () => {
    const { user } = open({ actions: [sevenOfEight] });
    await findButton("Redo north-west in Generate");
    await user.keyboard("{ArrowRight}");
    screen.getByRole("heading", { name: "North walk" });
    await user.keyboard("{ArrowRight}{ArrowDown}{ArrowDown}");
    screen.getByRole("heading", { name: "South-east walk" });
    screen.getByRole("switch", { name: "Loop" }).focus();
    await user.keyboard("{ArrowLeft}");
    expect(
      screen.getByRole("heading", { name: "South-east walk" })
    ).toBeTruthy();
  });

  it("opens an approved direction in the clip editor and can redraw it", async () => {
    const { user, openClip, onMakeClips } = open({ actions: [sevenOfEight] });
    await findButton("Redo north-west in Generate");
    await user.click(button("North, approved"));
    await user.click(button("Open in clip editor"));
    expect(openClip).toHaveBeenCalledWith({
      kind: "asset",
      assetId: clipAssetId("n"),
    });
    await user.click(button("Redo north in Generate"));
    expect(onMakeClips).toHaveBeenCalledWith({
      characterAssetId,
      action: "Walk",
      facings: ["n"],
    });
  });

  it("asks for a rejected redraw again with its reason", async () => {
    const redrawn = {
      ...approvedClip("nw"),
      pending: rejectedClip("nw").pending,
    };
    const { user, onMakeClips } = open({
      actions: [walkOf([approvedClip("n"), redrawn])],
    });
    const redo = await findButton("Redo north-west in Generate");
    button("North-west, approved");
    const rail = within(details());
    rail.getByText("The redraw was set aside. The approved clip stays in use.");
    rail.getByText("Wrong direction");
    rail.getByText("He is seen from the side.");
    await user.click(redo);
    expect(onMakeClips).toHaveBeenCalledExactlyOnceWith({
      characterAssetId,
      action: "Walk",
      facings: ["nw"],
      note: "Wrong direction. He is seen from the side.",
    });
  });

  it("keeps the reason when the clip that was asked with it fails", async () => {
    const { user, onMakeClips } = open({
      actions: [walkOf([rejectedClip("nw")])],
      jobs: [clipJob("nw", slots.failed(1))],
    });
    await user.click(await findButton("North-west, not made"));
    await user.click(button("Retry north-west in Generate"));
    expect(onMakeClips).toHaveBeenCalledExactlyOnceWith({
      characterAssetId,
      action: "Walk",
      facings: ["nw"],
      note: "Wrong direction. He is seen from the side.",
    });
  });

  it("matches the colors of a direction, and comes back to it", async () => {
    const { user, calls, onReview, onBack } = open({
      actions: [walkOf([approvedClip("n"), approvedClip("e")])],
    });
    await user.click(await findButton("East, approved"));
    await user.click(button("Match colors"));
    await screen.findByRole("heading", { name: "Match the teal color" });
    expect(calls.previewMatch.mock.lastCall?.[0]).toMatchObject({
      characterAssetId,
      action: "Walk",
      facing: "e",
    });
    expect(screen.queryByRole("group", { name: "Directions" })).toBeNull();

    await user.keyboard("{Escape}");
    screen.getByRole("heading", { name: "East walk" });
    expect(document.activeElement).toBe(button("Match colors"));
    expect(onBack).not.toHaveBeenCalled();

    await user.click(button("Match colors"));
    await screen.findByRole("region", { name: "Match colors" });
    await user.click(button("Back to walk"));
    screen.getByRole("heading", { name: "East walk" });

    await user.click(button("Match colors"));
    await screen.findByRole("region", { name: "Match colors" });
    await user.click(button(/^Animations/u));
    screen.getByRole("heading", { name: "East walk" });

    await user.click(button("Match colors"));
    await user.click(await findButton("Save as new candidate"));
    await waitFor(() => {
      expect(onReview).toHaveBeenCalledExactlyOnceWith(
        savedMatch.jobId,
        savedMatch.resultId
      );
    });
  });

  it("matches no colors without a clip", async () => {
    open({ actions: [sevenOfEight] });
    await findButton("Redo north-west in Generate");
    expect(screen.queryByRole("button", { name: "Match colors" })).toBeNull();
  });

  it("opens a waiting clip in Review, also after its job is gone", async () => {
    const { user, onReview } = open({
      actions: [walkOf([clipInReview("s"), clipInReview("w")])],
      jobs: [doneJob("s")],
    });
    await user.click(await findButton("Review south in Jobs"));
    expect(onReview).toHaveBeenCalledWith(clipJobId("s"), clipResultId("s"));
    await user.click(button("West, in review"));
    await user.click(button("Review west in Jobs"));
    expect(onReview).toHaveBeenLastCalledWith(
      clipJobId("w"),
      clipResultId("w")
    );
  });

  it("shows a clip on its way and offers a failed one again", async () => {
    const { user, onMakeClips } = open({
      jobs: [clipJob("n", slots.running(1)), clipJob("e", slots.failed(1))],
    });
    await user.click(await findButton("North, making"));
    screen.getAllByText("Codex is drawing this clip");
    await user.click(button("East, not made"));
    await user.click(button("Retry east in Generate"));
    expect(onMakeClips).toHaveBeenCalledWith({
      characterAssetId,
      action: "Walk",
      facings: ["e"],
    });
  });

  it("starts with a walk, then with a new action", async () => {
    const { user, onMakeClips } = open({});
    await user.click(await findButton("Make 8 clips in Generate"));
    expect(onMakeClips).toHaveBeenLastCalledWith({
      characterAssetId,
      action: "Walk",
      facings: ["n", "ne", "e", "se", "s", "sw", "w", "nw"],
    });
    await user.click(button("Make only south"));
    expect(onMakeClips).toHaveBeenLastCalledWith({
      characterAssetId,
      action: "Walk",
      facings: ["s"],
    });
    await user.click(button("New action"));
    expect(onMakeClips).toHaveBeenLastCalledWith({
      characterAssetId,
      facings: ["n", "ne", "e", "se", "s", "sw", "w", "nw"],
    });
  });

  it("asks for the view first and opens the views in the card", async () => {
    const { user, onMakeClips } = open({ views: ["n"] });
    await user.click(await findButton("Open views"));
    await screen.findByRole("heading", { name: "Views" });
    screen.getByRole("button", { name: "Views 1 of 4", current: "page" });
    expect(onMakeClips).not.toHaveBeenCalled();
  });

  it("leads from the overview to the views that are missing", async () => {
    const { user } = open({ views: ["n"] }, { section: "overview" });
    const views = await screen.findByRole("region", { name: "Views" });
    expect(within(views).getByText("1 of 4")).toBeTruthy();
    await user.click(within(views).getByRole("button", { name: "Open views" }));
    await expect(
      screen.findByRole("button", { name: "Views 1 of 4", current: "page" })
    ).resolves.toBeTruthy();
  });

  it("keeps clips without a direction with their own actions", async () => {
    const hop = listedClip(undefined, "Hop", 7);
    const { user, openClip, openSheet, openGodot } = open({
      actions: [sevenOfEight],
      clips: [listedClip("s"), listedClip("n"), hop],
    });
    await screen.findByRole("button", { name: "Animations 2" });
    await user.click(button("Other clips 1 without a direction"));
    await user.click(button(/^Edit clip Hop/u));
    expect(openClip).toHaveBeenCalledWith({
      kind: "asset",
      assetId: hop.assetId,
    });
    await user.click(button(/^Sprite sheet of Hop/u));
    expect(openSheet).toHaveBeenCalledOnce();
    await user.click(button("Deliver to Godot…"));
    expect(openGodot).toHaveBeenCalledWith({
      kind: "asset",
      assetId: hop.assetId,
    });
  });

  it("goes from the finished views to their clips, past the other clips", async () => {
    const { user } = open({
      views: ["n", "e", "s", "w"],
      clips: [listedClip(undefined, "Hop", 7)],
    });
    await screen.findByRole("heading", { name: "Other clips" });
    await user.click(button("Views 4 of 4 approved"));
    await user.click(await findButton("Animate these views"));
    await expect(
      screen.findByRole("heading", { name: "Walk" })
    ).resolves.toBeTruthy();
    expect(button("Make 4 clips in Generate")).toBeTruthy();
  });

  it("exports the shown action in every direction", async () => {
    const openGodotSet = vi.fn<NonNullable<SurfaceProps["openGodotSet"]>>();
    const { user } = open(
      {
        actions: [
          sevenOfEight,
          walkOf([approvedClip("s")], { action: "Jump" }),
        ],
        clips: [listedClip("n"), listedClip("s", "Jump", 2)],
      },
      { openGodotSet }
    );
    await user.click(await findButton("Jump 1 of 8 made"));
    await screen.findByText("One direction so far");
    await user.click(button("Deliver to Godot…"));
    expect(openGodotSet).toHaveBeenCalledWith({
      characterAssetId,
      action: "Jump",
    });
  });

  it("leads from a full set of clips to its delivery", async () => {
    const openGodotSet = vi.fn<NonNullable<SurfaceProps["openGodotSet"]>>();
    const { user } = open(
      {
        actions: [
          walkOf(
            (["n", "e", "s", "w"] as const).map((facing) =>
              approvedClip(facing)
            )
          ),
        ],
        clips: [listedClip("s")],
      },
      { openGodotSet }
    );
    await user.click(await findButton("4 directions"));
    await user.click(await findButton("Deliver 4 walks…"));
    expect(openGodotSet).toHaveBeenCalledWith({
      characterAssetId,
      action: "Walk",
    });
    await user.click(button("8 directions"));
    expect(screen.queryByRole("button", { name: /^Deliver 8/u })).toBeNull();
  });

  it("can’t export while nothing is approved", async () => {
    open({
      actions: [walkOf([clipInReview("s")])],
      jobs: [doneJob("s")],
    });
    await findButton("Review south in Jobs");
    expect(
      screen.getByRole<HTMLButtonElement>("button", {
        name: "Deliver to Godot…",
      }).disabled
    ).toBeTruthy();
  });

  it("names clips that can’t be read, and still opens the others", async () => {
    open({ actions: [sevenOfEight], damaged: 1 }, {}, ({ calls }) => {
      calls.open.mockRejectedValueOnce(new ORPCError("CLIP_UNAVAILABLE"));
    });
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(
      "1 approved clip of this project can’t be read and isn’t shown."
    );
    await screen.findByText("Can’t read the clip");
    expect(screen.getByText("All seven step together")).toBeTruthy();
  });

  it("keeps today’s animations beside an error and reads again", async () => {
    const { user } = open(
      { actions: [sevenOfEight], clips: [listedClip("n")] },
      {},
      ({ calls }) => {
        calls.clips.mockRejectedValueOnce(new ORPCError("WRITE_FAILED"));
      }
    );
    await screen.findByRole("alert");
    button(/^Edit clip Walk/u);
    await user.click(button("Retry"));
    await expect(
      findButton("Redo north-west in Generate")
    ).resolves.toBeTruthy();
  });
});
