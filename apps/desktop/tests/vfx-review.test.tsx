// @vitest-environment jsdom
import { ORPCError } from "@orpc/client";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  cleanedRecipe,
  fakeVfx,
  kitPicture,
  vfxIds,
  vfxIntent,
  vfxJob,
} from "./vfx-fake";
import { facts, holdClock, renderEffect } from "./vfx-surface";

const position = () => screen.getByLabelText("Position").textContent;

async function card(name: string) {
  return await screen.findByRole("group", { name });
}

function shown(candidate: HTMLElement) {
  return within(candidate)
    .getAllByRole("img")
    .map((image) => [image.getAttribute("alt"), image.getAttribute("src")]);
}

describe("effect review", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("plays every Candidate on snow and cave with one clock", async () => {
    const run = holdClock();
    renderEffect(fakeVfx());
    const first = await card("C-4010");
    const second = await card("C-4020");
    await within(second).findAllByRole("img");
    expect(shown(first)).toStrictEqual([
      ["C-4010 on snow, F1", kitPicture("raw_1")],
      ["C-4010 on cave, F1", kitPicture("raw_1")],
    ]);
    run(250);
    expect(shown(first)[0]).toStrictEqual([
      "C-4010 on snow, F4",
      kitPicture("raw_4"),
    ]);
    expect(shown(second)[1]).toStrictEqual([
      "C-4020 on cave, F4",
      kitPicture("c2_4"),
    ]);
    expect(position()).toBe("320 / 640 ms");
    expect(screen.getByText("F4 in all three")).toBeTruthy();
  });

  it("slows, stops and steps the shared clock", async () => {
    const run = holdClock();
    renderEffect(fakeVfx());
    await within(await card("C-4010")).findAllByRole("img");
    fireEvent.click(screen.getByRole("button", { name: "¼×" }));
    run(330);
    const seen = [position()];
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    run(5000);
    seen.push(position());
    fireEvent.click(screen.getByRole("button", { name: "Previous frame" }));
    fireEvent.click(screen.getByRole("button", { name: "Previous frame" }));
    seen.push(position());
    fireEvent.keyDown(document.body, { key: " ", code: "Space" });
    screen.getByRole("button", { name: "Pause" });
    fireEvent.keyDown(document.body, { key: "ArrowRight" });
    screen.getByRole("button", { name: "Play" });
    seen.push(position());
    expect(seen).toStrictEqual([
      "160 / 640 ms",
      "160 / 640 ms",
      "640 / 640 ms",
      "80 / 640 ms",
    ]);
  });

  it("waits for Play when motion is unwanted", async () => {
    vi.stubGlobal("matchMedia", () => ({
      matches: true,
      addEventListener: vi.fn<() => void>(),
      removeEventListener: vi.fn<() => void>(),
    }));
    renderEffect(fakeVfx());
    await expect(
      screen.findByRole("button", { name: "Play" })
    ).resolves.toBeTruthy();
  });

  it("does not report a loop seam for a one-shot effect", async () => {
    holdClock();
    renderEffect(fakeVfx({ plays: "once" }));
    await screen.findByText("MEASURED");
    expect(facts("Measured")).not.toContain("Jump from F8 to F1: in step");
  });

  it("shows the rim of each frame and stops on the one picked", async () => {
    holdClock();
    renderEffect(fakeVfx());
    const strip = await screen.findByRole("region", { name: "C-4010 frames" });
    expect(strip.textContent).toContain("green rim left from the background");
    expect(
      within(strip)
        .getAllByRole("button")
        .map((frame) => frame.getAttribute("aria-label"))
    ).toStrictEqual([
      "F1, no rim",
      "F2, no rim",
      "F3, 681 px",
      "F4, 915 px",
      "F5, 954 px",
      "F6, 996 px",
      "F7, 748 px",
      "F8, no rim",
    ]);
    fireEvent.click(within(strip).getByRole("button", { name: "F5, 954 px" }));
    expect(position()).toBe("400 / 640 ms");
  });

  it("shows the parts and what was measured, and asks for approval", async () => {
    holdClock();
    const { approveClip } = renderEffect(fakeVfx());
    const side = await screen.findByRole("complementary", {
      name: "C-4010, your choice",
    });
    await within(side).findByText("MEASURED");
    expect(side.textContent).toContain("Are these still your parts?");
    await within(side).findByText("Rune ring");
    await within(side).findByText("Soft glow");
    expect(facts("Measured")).toStrictEqual([
      "Visible frames: 8 of 8",
      "Art touching the frame edge: none",
      "Jump from F8 to F1: in step",
      "Green rim: 5 frames",
    ]);
    expect(side.textContent).toContain(
      "It was removed on this device and left a rim in F3 to F7."
    );
    fireEvent.click(
      within(side).getByRole("button", { name: "Approve C-4010" })
    );
    expect(approveClip).toHaveBeenCalledWith({
      kind: "candidate",
      jobId: vfxIds.jobId,
      resultId: vfxIds.c1,
    });
  });

  it("chooses another Candidate and shows the grounds as a checker", async () => {
    holdClock();
    renderEffect(fakeVfx());
    const second = await card("C-4020");
    const first = await card("C-4010");
    expect(first.textContent).toContain("Your choice");
    fireEvent.click(within(second).getByRole("button", { name: "C-4020" }));
    expect(second.textContent).toContain("Your choice");
    expect(
      screen.getByRole("complementary", { name: "C-4020, your choice" })
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Checker" }));
    expect(shown(second).map(([alt]) => alt)).toStrictEqual([
      "C-4020 on checker, F1",
    ]);
  });

  it("opens on the Candidate that still waits and can set it aside", async () => {
    holdClock();
    const { changeSetAside } = renderEffect(fakeVfx(), {
      approvedResultIds: [vfxIds.c1],
    });
    const side = await screen.findByRole("complementary", {
      name: "C-4020, your choice",
    });
    const first = await card("C-4010");
    expect(first.textContent).toContain("approved");
    fireEvent.click(
      within(side).getByRole("button", { name: "Set aside C-4020" })
    );
    expect(changeSetAside).toHaveBeenCalledWith([vfxIds.c2], true);
    await expect(
      screen.findByRole("complementary", { name: /^(?!C-4020).*your choice$/u })
    ).resolves.toBeTruthy();
  });

  it("plays what is ready while the others are drawn", async () => {
    holdClock();
    renderEffect(fakeVfx(), {
      job: vfxJob(["ready", "running", "queued"], {
        startedAt: Date.now() - 72_000,
      }),
    });
    const first = await card("C-4010");
    expect(first.textContent).toContain("ready");
    within(screen.getByRole("region", { name: "Effect review" })).getByText(
      "1 of 3 ready"
    );
    const second = await card("S2");
    const third = await card("S3");
    expect(second.textContent).toContain("Drawing · 1:12");
    expect(third.textContent).toContain("Waiting");
    screen.getByText("C-4010 plays now. The others join when they arrive.");
  });

  it("shows what was sent, and stops only what is not drawn yet", async () => {
    holdClock();
    const { cancel } = renderEffect(fakeVfx(), {
      job: vfxJob(["ready", "running", "queued"]),
    });
    await card("C-4010");
    const sent = screen.getByRole("complementary", { name: "What was sent" });
    const picture = await within(sent).findByRole("img", {
      name: "Your parts, as sent",
    });
    expect(picture.getAttribute("src")).toBe(kitPicture("partsboard"));
    expect(facts("Each request")).toStrictEqual([
      "Images in each request: 1",
      "Background asked for: transparent",
    ]);
    expect(sent.textContent).toContain(
      "C-4010 stays. Requests already sent may still count."
    );
    fireEvent.click(
      within(sent).getByRole("button", { name: "Stop the other 2" })
    );
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Cancel J-3010",
      })
    );
    await vi.waitFor(() => {
      expect(cancel).toHaveBeenCalledOnce();
    });
  });

  it("keeps the others when one was not drawn or can't be read", async () => {
    holdClock();
    const fake = fakeVfx();
    const { open } = fake.handlers;
    let broken = true;
    fake.handlers.open = async (input) => {
      if (broken && input.resultId === vfxIds.c2) {
        throw new Error("This effect can't be read. Check the project files.");
      }
      return await open(input);
    };
    renderEffect(fake, { job: vfxJob(["ready", "ready", "failed"]) });
    await within(await card("C-4010")).findAllByRole("img");
    const alert = await within(await card("C-4020")).findByRole("alert");
    expect(alert.textContent).toContain("C-4020 can’t be read");
    broken = false;
    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    await within(await card("C-4020")).findAllByRole("img");
    const failed = await card("S3");
    expect(failed.textContent).toContain("Not drawn");
    expect(
      within(failed).getByRole("button", { name: "Retry slot 3" })
    ).toBeTruthy();
  });

  it("says why a sheet has no frames and never counts it as ready", async () => {
    holdClock();
    const fake = fakeVfx();
    const { open } = fake.handlers;
    fake.handlers.open = async (input) => {
      if (input.resultId === vfxIds.c2) {
        throw new ORPCError("SHEET_INVALID");
      }
      return await open(input);
    };
    renderEffect(fake);
    await within(await card("C-4010")).findAllByRole("img");
    const alert = await within(await card("C-4020")).findByRole("alert");
    expect(alert.textContent).toBe(
      "C-4020 can’t be cut into framesA frame is empty, the art is taller than a frame, or the background isn’t one flat color.The PNG is saved unchanged. The other Candidates still play."
    );
    expect(
      within(alert).queryByRole("button", { name: "Try again" })
    ).toBeNull();
    screen.getByText("2 of 3 ready");
    fireEvent.click(
      within(await card("C-4020")).getByRole("button", { name: "C-4020" })
    );
    // It can't be approved, so the side says what to do instead.
    screen.getByText("Pick a Candidate that plays, or ask for new ones.");
  });

  it("offers the first Candidate that plays when the first sheet has no frames", async () => {
    holdClock();
    const fake = fakeVfx();
    const { open } = fake.handlers;
    fake.handlers.open = async (input) => {
      if (input.resultId === vfxIds.c1) {
        throw new ORPCError("SHEET_INVALID");
      }
      return await open(input);
    };
    renderEffect(fake);
    await within(await card("C-4010")).findByRole("alert");
    await expect(
      screen.findByRole("button", { name: "Approve C-4020" })
    ).resolves.toHaveProperty("disabled", false);
  });

  it("never marks a sheet without frames as ready while others are drawn", async () => {
    holdClock();
    renderEffect(fakeVfx({ fails: { open: "SHEET_INVALID" } }), {
      job: vfxJob(["ready", "running", "queued"]),
    });
    const first = await card("C-4010");
    const alert = await within(first).findByRole("alert");
    expect(alert.textContent).not.toContain("other Candidates");
    expect(first.textContent).not.toContain("ready");
    screen.getByText("0 of 3 ready");
    // It is drawn, so there are only two left to stop.
    screen.getByRole("button", { name: "Stop the other 2" });
  });

  it("offers approval first when no rim is left", async () => {
    holdClock();
    renderEffect(fakeVfx({ transparent: true }), {
      job: vfxJob(["ready"], { intent: { ...vfxIntent, parts: [] } }),
    });
    const side = await screen.findByRole("complementary", {
      name: "C-4010, your choice",
    });
    await within(side).findByRole("button", { name: "Edit the effect" });
    expect(
      within(side).queryByRole("button", { name: "Clean the edges" })
    ).toBeNull();
    expect(side.textContent).not.toContain("your part");
    expect(facts("Measured")).toHaveLength(3);
  });

  it("does not promise a clean edge when no part was sent to compare", async () => {
    holdClock();
    renderEffect(fakeVfx({ rimless: true, wordsOnly: true }), {
      job: vfxJob(["ready"], { intent: { ...vfxIntent, parts: [] } }),
    });
    const side = await screen.findByRole("complementary", {
      name: "C-4010, your choice",
    });
    await within(side).findByText("none found");
    expect(side.textContent).toContain("Look at the edges.");
  });

  it("lists what was made on this device, and says what is approved", async () => {
    holdClock();
    renderEffect(
      fakeVfx({
        saved: [
          {
            resultId: vfxIds.cleaned,
            parent: vfxIds.c1,
            recipe: cleanedRecipe,
          },
        ],
      }),
      { approvedResultIds: [vfxIds.cleaned] }
    );
    const local = await card("C-4050");
    expect(local.textContent).toContain("edges cleaned");
    fireEvent.click(within(local).getByRole("button", { name: "C-4050" }));
    const side = screen.getByRole("complementary", {
      name: "C-4050, your choice",
    });
    await within(side).findByText("approved");
    expect(
      within(side).getByRole("button", { name: "Open the approved clip" })
    ).toBeTruthy();
  });

  it("keeps effects out of the single image form", async () => {
    holdClock();
    renderEffect(fakeVfx(), { view: "generate" });
    await screen.findByRole("button", { name: "Text only" });
    // The queue has loaded once the hidden review shows its Candidates.
    await screen.findByRole("group", { name: "C-4010", hidden: true });
    expect(
      screen.queryByRole("button", { name: /Recent prompts/u })
    ).toBeNull();
  });
});
