// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  cleanedRecipe,
  fainterRecipe,
  fakeVfx,
  kitPicture,
  vfxIds,
} from "./vfx-fake";
import type { FakeVfx } from "./vfx-fake";
import { facts, holdClock, renderEffect } from "./vfx-surface";

const status = () => screen.getByLabelText("Editor status").textContent;
const press = (name: string) => {
  fireEvent.click(screen.getByRole("button", { name }));
};
const editor = () => screen.getByRole("region", { name: "Effect editor" });
const canvas = () =>
  within(screen.getByRole("group", { name: "Canvas" }))
    .getAllByRole("img")
    .map((image) => [image.getAttribute("alt"), image.getAttribute("src")]);
const strip = () =>
  within(screen.getByRole("group", { name: /: pick one$/u }))
    .getAllByRole("button")
    .map((frame) => frame.getAttribute("aria-label"));

/** The recipes the core was asked to preview. */
const previews = (fake: FakeVfx) =>
  fake.calls("previewEdit").map((input) => input.recipe);

const chip = () =>
  within(screen.getByRole("group", { name: "Lineage" })).getByText(/^Draft/u)
    .parentElement?.textContent;

function slide(label: string, value: number) {
  fireEvent.change(screen.getByRole("slider", { name: label }), {
    target: { value: String(value) },
  });
}

async function openAlpha(
  fake: FakeVfx = fakeVfx(),
  options?: Parameters<typeof renderEffect>[1]
) {
  const view = renderEffect(fake, options);
  fireEvent.click(
    await screen.findByRole("button", { name: "Clean the edges" })
  );
  await screen.findByRole("group", { name: "Alpha jobs" });
  return view;
}

async function cleanRim(
  fake?: FakeVfx,
  options?: Parameters<typeof renderEffect>[1]
) {
  const view = await openAlpha(fake, options);
  press("Clean the green rim");
  await waitFor(() => {
    expect(status()).toContain("The rim is gone");
  });
  return view;
}

const cleaned = {
  resultId: vfxIds.cleaned,
  parent: vfxIds.c1,
  recipe: cleanedRecipe,
};

async function openSaved(name: string, tool?: string) {
  fireEvent.click(await screen.findByRole("button", { name }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Edit the effect" })
  );
  await screen.findByRole("region", { name: "Effect editor" });
  if (tool !== undefined) {
    fireEvent.click(await screen.findByRole("button", { name: tool }));
  }
}

describe("effect editor", () => {
  beforeEach(() => {
    holdClock();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("shows where the rim is before anything changes", async () => {
    const fake = fakeVfx();
    await openAlpha(fake);
    expect(status()).toBe(
      "5 of 8 frames have a green rimF5 on both grounds · nothing changed yet"
    );
    expect(canvas()).toStrictEqual([
      ["C-4010 on snow, F5", kitPicture("raw_5")],
      ["C-4010 on cave, F5", kitPicture("raw_5")],
    ]);
    expect(facts("Whole sheet")).toStrictEqual([
      "Rim pixels: 4,294 px",
      "Frames with a rim: F3 to F7",
      "Soft pixels to keep: 45,258 px",
    ]);
    expect(editor().textContent).toContain(
      "It would erase 33,016 soft pixels, most of the glow."
    );
    expect(editor().textContent).toContain("Draft · 0 steps");
  });

  it("points at the top of the rim where the core found it", async () => {
    await openAlpha(fakeVfx());
    const [note] = screen.getAllByText("Background green");
    const mark = note?.previousElementSibling;
    if (!(mark instanceof HTMLElement)) {
      throw new TypeError("The note has a mark");
    }
    // One screen pixel for a picture pixel, half over the rim's outer edge.
    expect([
      mark.style.left,
      mark.style.top,
      mark.style.width,
      mark.style.height,
    ]).toStrictEqual(["30px", "-10px", "36px", "20px"]);
  });

  it("shows the rim or the alpha of the frame in place of its picture", async () => {
    const fake = fakeVfx();
    await openAlpha(fake);
    await screen.findByText(/Your Rune ring/u);
    press("Rim");
    expect(canvas()[0]).toStrictEqual([
      "The rim of C-4010 on snow, F5",
      kitPicture("rim_5"),
    ]);
    fireEvent.click(screen.getByRole("button", { name: "F3, 681 px" }));
    fireEvent.click(
      within(screen.getByRole("group", { name: "Look at" })).getByRole(
        "button",
        { name: "Alpha" }
      )
    );
    expect(canvas()[0]?.[1]).toBe(kitPicture("alpha_3"));
    expect(fake.calls("previewEdit")).toStrictEqual([]);
  });

  it("lets the user clean by eye when no part was sent to compare", async () => {
    renderEffect(fakeVfx({ rimless: true, wordsOnly: true }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Edit the effect" })
    );
    await screen.findByText(/^No green rim was found\./u);
    press("See it on snow and cave");
    expect(status()).toBe(
      "No green rim foundF5 on both grounds · look at the edges"
    );
    press("Clean the edges anyway");
    await waitFor(() => {
      expect(status()).toContain("took the effect’s own color");
    });
    screen.getByText(
      "No rim was found up to 60. Go further until the green is gone."
    );
    expect(strip()).toStrictEqual([
      "F1, same",
      "F2, same",
      "F3, clean",
      "F4, clean",
      "F5, clean",
      "F6, clean",
      "F7, clean",
      "F8, same",
    ]);
  });

  it("has nothing to clean when the background came off without a rim", async () => {
    renderEffect(fakeVfx({ rimless: true }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Edit the effect" })
    );
    await screen.findByText("The green background came off without a rim.");
    expect(facts("Prepared on this device")).toContain("Green rim left: 0 px");
    press("See it on snow and cave");
    expect(status()).toBe(
      "No frame has a green rimF5 on both grounds · nothing to clean"
    );
    expect(facts("Whole sheet")).toStrictEqual([
      "Rim pixels: 0 px",
      "Frames with a rim: none",
      "Soft pixels to keep: 45,258 px",
    ]);
    expect(
      screen.queryByRole("button", { name: "Clean the green rim" })
    ).toBeNull();
  });

  it("compares the untouched sheet with what was prepared from it", async () => {
    await openAlpha();
    press("Inspect");
    expect(canvas()).toStrictEqual([
      ["F5 in SRC-5010", kitPicture("src_5")],
      ["F5 in C-4010", kitPicture("raw_5")],
    ]);
    expect(facts("Source")).toStrictEqual([
      "File: SRC-5010.png",
      "Background asked for: transparent",
      "Background received: #00B140",
    ]);
    expect(facts("Prepared on this device")).toContain(
      "Green rim left: 4,294 px"
    );
    press("Prepared");
    expect(canvas()).toHaveLength(1);
    press("See it on snow and cave");
    expect(status()).toContain("5 of 8 frames have a green rim");
  });

  it("cleans the rim without losing the glow, and says so in numbers", async () => {
    await cleanRim();
    expect(status()).toBe(
      "The rim is gone in all 8 frames4,294 px recolored · 0 px erased"
    );
    expect(canvas()).toStrictEqual([
      ["C-4010 before on snow, F5", kitPicture("raw_5")],
      ["C-4010 before on cave, F5", kitPicture("raw_5")],
      ["C-4010 after on snow, F5", kitPicture("done_5")],
      ["C-4010 after on cave, F5", kitPicture("done_5")],
    ]);
    expect(facts("Whole sheet")).toStrictEqual([
      "Rim left: 0 px",
      "Own color lost: 0 px",
      "Transparency changed: 0 px",
    ]);
    expect(chip()).toBe("Draft · 1 stepedge color 60");
  });

  it("names the frames it cleaned and the parts whose color they took", async () => {
    await cleanRim();
    expect(strip()).toStrictEqual([
      "F1, no rim",
      "F2, no rim",
      "F3, clean",
      "F4, clean",
      "F5, clean",
      "F6, clean",
      "F7, clean",
      "F8, no rim",
    ]);
    expect(
      screen.getByText("60 suggested. Your own green starts there.")
    ).toBeTruthy();
    const sparks = await screen.findByText("Gold sparks");
    expect(sparks.parentElement?.textContent).toBe("Gold sparksF6");
  });

  it("shows before while B is held", async () => {
    await cleanRim();
    press("After");
    const [first] = canvas();
    expect(first?.[1]).toBe(kitPicture("done_5"));
    fireEvent.keyDown(document.body, { key: "b", code: "KeyB" });
    expect(canvas()[0]?.[1]).toBe(kitPicture("raw_5"));
    fireEvent.keyUp(document.body, { key: "b", code: "KeyB" });
    expect(canvas()[0]?.[1]).toBe(kitPicture("done_5"));
  });

  it("keeps the old preview on screen until the new one arrives", async () => {
    const fake = fakeVfx();
    await openAlpha(fake);
    press("Clean the green rim");
    await waitFor(() => {
      expect(status()).toContain("The rim is gone");
    });
    slide("Clean up to", 35);
    await waitFor(() => {
      expect(status()).toContain("of green rim left");
    });
    const release = fake.hold();
    slide("Clean up to", 58);
    slide("Clean up to", 50);
    await waitFor(() => {
      expect(fake.calls("previewEdit")).toHaveLength(3);
    });
    expect(status()).toContain("Updating the preview");
    await screen.findByText("Still showing 35 · 50 is coming");
    expect(canvas()[2]?.[1]).toBe(kitPicture("l35_5"));
    expect(facts("Whole sheet")).toStrictEqual([
      "Rim left: —",
      "Own color lost: —",
      "Transparency changed: —",
    ]);
    const apply = screen.getByRole<HTMLButtonElement>("button", {
      name: "Apply to all 8",
    });
    expect(apply.disabled).toBeTruthy();
    release();
    await waitFor(() => {
      expect(apply.disabled).toBeFalsy();
    });
    expect(previews(fake)).toStrictEqual([
      cleanedRecipe,
      { ...cleanedRecipe, edgeColour: 35 },
      { ...cleanedRecipe, edgeColour: 50 },
    ]);
  });

  it("warns when the own color goes too, and steps back or applies it", async () => {
    await cleanRim();
    slide("Clean up to", 90);
    await waitFor(() => {
      expect(status()).toBe(
        "Your ring is turning gray43,171 px of its own color lost"
      );
    });
    expect(canvas().map(([alt]) => alt)).toStrictEqual([
      "C-4010 before on cave, F5",
      "C-4010 after on cave, F5",
      "The color taken out of F5",
    ]);
    expect(strip()[0]).toBe("F1, 5,509");
    await screen.findByText("60 already cleans it all");
    const save = screen.getByRole<HTMLButtonElement>("button", {
      name: "Save as new Candidate",
    });
    expect(save.disabled).toBeTruthy();
    press("Back to 60");
    await waitFor(() => {
      expect(status()).toContain("The rim is gone");
    });
    slide("Clean up to", 90);
    const anyway = await screen.findByRole<HTMLButtonElement>("button", {
      name: "Apply 90 anyway",
    });
    fireEvent.click(anyway);
    expect(save.disabled).toBeFalsy();
  });

  it("undoes, redoes, resets and discards edits", async () => {
    await cleanRim();
    press("Apply to all 8");
    slide("Clean up to", 35);
    const seen = [chip()];
    fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
    seen.push(chip());
    press("Undo edge color 60");
    seen.push(chip());
    press("Redo edge color 60");
    press("Redo edge color 35");
    seen.push(chip());
    press("Discard draft");
    seen.push(chip());
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Redo" }).disabled
    ).toBeTruthy();
    press("Clean the green rim");
    press("Reset");
    seen.push(chip());
    expect(seen).toStrictEqual([
      "Draft · 2 stepsedge color 35",
      "Draft · 1 stepedge color 60",
      "Draft · 0 stepsnothing changed",
      "Draft · 2 stepsedge color 35",
      "Draft · 0 stepsnothing changed",
      "Draft · 0 stepsnothing changed",
    ]);
  });

  it("explains why Cutoff is off and never sends it", async () => {
    const fake = fakeVfx();
    await openAlpha(fake);
    fireEvent.click(screen.getByRole("button", { name: /^Cutoff/u }));
    expect(status()).toBe(
      "Cutoff is off for this spellExample only · nothing is erased"
    );
    expect(canvas()[2]).toStrictEqual([
      "C-4010 with Cutoff on snow, F5",
      kitPicture("cut_5"),
    ]);
    expect(strip()).toContain("F5, 4,215");
    expect(facts("It would change")).toStrictEqual([
      "Soft pixels erased: 33,016 px",
      "Ground seen through the glow: lost",
    ]);
    expect(fake.calls("previewEdit")).toStrictEqual([]);
    press("Clean the rim with Edge color");
    await waitFor(() => {
      expect(status()).toContain("The rim is gone");
    });
  });

  it("saves the clean effect once and offers it for approval", async () => {
    const fake = fakeVfx();
    const { approveClip } = await cleanRim(fake);
    press("Save as new Candidate");
    await screen.findByRole("heading", { name: "C-4050" });
    expect(status()).toBe(
      "Nothing left to fixC-4050 saved · SRC-5010 unchanged"
    );
    expect(facts("Measured in the saved file")).toStrictEqual([
      "Rim left: 0 px",
      "Own color lost: 0 px",
      "Transparency changed: 0 px",
      "Jump from F8 to F1: in step",
    ]);
    expect(facts("The file")).toStrictEqual([
      "Sheet: 768 × 96 px · PNG",
      "Frames: 8 × 80 ms · loop",
      "Palette and cutoff: not applied",
    ]);
    screen.getByRole("img", { name: "All 8 frames on cave" });
    press("Approve C-4050…");
    expect(approveClip).toHaveBeenCalledWith({
      kind: "candidate",
      jobId: vfxIds.jobId,
      resultId: vfxIds.cleaned,
    });
    expect(fake.calls("saveEdit")).toHaveLength(1);
    fireEvent.keyDown(document.body, { key: "Escape" });
    await screen.findByRole("complementary", { name: "C-4050, your choice" });
  });

  it("keeps the draft when a save fails and tries the same save again", async () => {
    const fake = fakeVfx();
    await cleanRim(fake);
    fake.fail("saveEdit", "WRITE_FAILED");
    press("Save as new Candidate");
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(
      "Could not save the Candidate. Check storage and permissions."
    );
    expect(status()).toContain("The Candidate was not saved");
    expect(editor().textContent).toContain("Draft · 1 stepedge color 60");
    fake.heal();
    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    await screen.findByRole("heading", { name: "C-4050" });
    const [first, second] = fake
      .calls("saveEdit")
      .map((input) => input.operationId);
    expect(first).toBe(second);
  });

  it("reuses an unacknowledged action after the editor remounts", async () => {
    const fake = fakeVfx();
    const view = await cleanRim(fake);
    fake.fail("saveEdit", "WRITE_FAILED");
    press("Save as new Candidate");
    await screen.findByRole("alert");

    view.unmount();
    fake.heal();
    await cleanRim(fake);
    press("Save as new Candidate");
    await screen.findByRole("heading", { name: "C-4050" });

    const [first, retried] = fake.calls("saveEdit");
    expect(first).toBeDefined();
    expect(retried).toStrictEqual(first);
  });

  it("makes a fainter variant of the clean effect with its own source", async () => {
    const fake = fakeVfx({ saved: [cleaned] });
    renderEffect(fake);
    await openSaved("C-4050", "Variant");
    screen.getByRole("heading", { name: "Variant of C-4050" });
    slide("Opacity", 70);
    await waitFor(() => {
      expect(status()).toBe(
        "Previewing opacity 70Not saved yet · no AI request"
      );
    });
    expect(canvas()[1]).toStrictEqual([
      "C-4050 after on cave, F5",
      kitPicture("fnt_5"),
    ]);
    expect(strip()[0]).toBe("F1, 70%");
    expect(facts("Where it comes from")).toStrictEqual([
      "AI made: SRC-5010",
      "Cleaned here: C-4050",
      "This variant: new Candidate",
      "AI requests: 0",
    ]);
  });

  it("saves a variant next to the effect it came from", async () => {
    const fake = fakeVfx({ saved: [cleaned] });
    renderEffect(fake);
    await openSaved("C-4050", "Variant");
    slide("Opacity", 70);
    await waitFor(() => {
      expect(status()).toContain("Previewing opacity 70");
    });
    press("Save as new Candidate");
    await screen.findByRole("heading", { name: "C-4060" });
    expect(status()).toBe("C-4060 savedMade on this device · 0 AI requests");
    expect(facts("Made here")).toStrictEqual([
      "From: C-4050",
      "Opacity: 70%",
      "Scale: 1×",
      "Frames changed: 8 of 8",
    ]);
    expect(editor().textContent).toContain(
      "Edges cleaned from C-4010. Not changed by this variant."
    );
    expect(editor().textContent).toContain(
      "Opacity 70% of C-4050. Same size and timing."
    );
    expect(fake.calls("saveEdit")).toMatchObject([
      { resultId: vfxIds.cleaned, recipe: fainterRecipe },
    ]);
    fireEvent.click(
      within(screen.getByRole("group", { name: "Lineage" })).getByRole(
        "button",
        {
          name: "Open C-4050",
        }
      )
    );
    await screen.findByRole("heading", { name: "C-4050" });
  });

  it("warns that a smaller scale breaks one-pixel lines", async () => {
    renderEffect(fakeVfx({ saved: [cleaned] }));
    await openSaved("C-4050", "Variant");
    slide("Scale", 80);
    await screen.findByText("One-pixel lines break");
    expect(status()).toBe(
      "Thin lines lose pixels at 0.8×F5 up close · 16 lines in 8 frames"
    );
    expect(canvas()).toStrictEqual([
      ["C-4050 before on cave, F5", kitPicture("done_5")],
      ["C-4050 after on cave, F5", kitPicture("sml_5")],
    ]);
    // Up close on the line that breaks, at 58.5, 52.5 of a 96 pixel picture.
    for (const picture of screen.getAllByAltText(/^C-4050 .* on cave, F5$/u)) {
      const { style } = picture.closest<HTMLElement>(".vfx-pane") ?? picture;
      expect(style.getPropertyValue("--shift-x")).toBe("-10px");
      expect(style.getPropertyValue("--shift-y")).toBe("-4px");
    }
  });

  it("shows a frame without a broken line whole and names the ones with one", async () => {
    const fake = fakeVfx({ saved: [cleaned] });
    const { previewEdit } = fake.handlers;
    fake.handlers.previewEdit = async (input) => {
      const edit = await previewEdit(input);
      return {
        ...edit,
        frames: edit.frames.map((frame, index) =>
          index === 0
            ? frame
            : {
                ...frame,
                brokenLine: null,
                measure: { ...frame.measure, brokenLines: 0 },
              }
        ),
      };
    };
    renderEffect(fake);
    await openSaved("C-4050", "Variant");
    slide("Scale", 80);
    await screen.findByText("One-pixel lines break");
    expect(status()).toMatch(/F1 · \d+ lines? in 8 frames$/u);
    const picture = screen.getByAltText("C-4050 before on cave, F5");
    const pane = picture.closest<HTMLElement>(".vfx-pane");
    expect(pane?.style.getPropertyValue("--shift-x")).toBe("0px");
  });

  it("goes back from the saved effect to its edges", async () => {
    renderEffect(fakeVfx({ saved: [cleaned] }));
    await openSaved("C-4050");
    press("Back to edges");
    await screen.findByRole("heading", { name: "Edit C-4010" });
    expect(editor().textContent).toContain("Draft · 1 stepedge color 60");
  });

  it("keeps working offline and says what needs Codex", async () => {
    const { approveClip } = renderEffect(fakeVfx({ saved: [cleaned] }), {
      connected: false,
    });
    await openSaved("C-4050");
    expect(status()).toBe(
      "Codex is off. This page still works.C-4050 saved · SRC-5010 unchanged"
    );
    expect(
      screen.getByRole("heading", { name: "Working offline" })
    ).toBeTruthy();
    expect(facts("Requests")).toStrictEqual(["AI requests sent: 0"]);
    press("Approve C-4050…");
    expect(approveClip).toHaveBeenCalledOnce();
  });

  it("asks before unsaved edits are lost", async () => {
    await cleanRim();
    fireEvent.keyDown(document.body, { key: "Escape" });
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Keep editing" })
    );
    expect(editor().textContent).toContain("edge color 60");
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).toBeNull();
    });
    press("J-3010 Forest Ward");
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Discard draft",
      })
    );
    await expect(
      screen.findByRole("region", { name: "Effect review" })
    ).resolves.toBeTruthy();
  });

  it("says when a preview or the effect itself can't be made or read", async () => {
    const fake = fakeVfx();
    await cleanRim(fake);
    fake.fail("previewEdit", "EDIT_INVALID");
    slide("Clean up to", 20);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(
      "This edit would leave nothing to see."
    );
    fake.heal();
    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    await waitFor(() => {
      expect(status()).toContain("of green rim left");
    });
  });

  it("turns off the tools an effect cannot use", async () => {
    await openAlpha();
    const dock = screen.getByRole("toolbar", { name: "Editor tools" });
    for (const name of [
      "Grid",
      "Scale",
      "Cutout",
      "Palette",
      "Eraser",
      "AI edit",
    ]) {
      const tile = within(dock).getByRole("button", { name });
      expect(tile.getAttribute("aria-disabled") ?? "off").toBe("true");
    }
    fireEvent.keyDown(document.body, { key: "r" });
    expect(
      screen.getByRole("heading", { name: "Variant of C-4010" })
    ).toBeTruthy();
  });
});
