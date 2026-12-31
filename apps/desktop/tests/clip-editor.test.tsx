// @vitest-environment jsdom
import type { ClipTarget, contract } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ClipEditor } from "../src/renderer/features/animations/ui/clip-editor/clip-editor";
import {
  DraftBoundary,
  createDraftBoundary,
} from "../src/renderer/features/editor/ui/workspace/draft-guard";
import { clipIds, paperClip, paperEdit } from "./clip-editor-fake";
import type { FakeClip } from "./clip-editor-fake";

type Clips = ContractRouterClient<typeof contract>["clips"];

const projectId = "77777777-7777-4777-8777-777777777777";
const candidate = {
  kind: "candidate",
  jobId: clipIds.jobId,
  resultId: clipIds.resultId,
} as const satisfies ClipTarget;

/** Paper's Walk after the three changes every frame starts from. */
function editedClip() {
  const clip = paperClip();
  clip.prepare(...paperEdit);
  return clip;
}

function mount(clip: FakeClip, client: Partial<Clips> = {}) {
  const boundary = createDraftBoundary();
  const onBack = vi.fn<() => void>();
  const server: { clips: Clips } = {
    clips: {
      open: async () => await Promise.resolve(clip.open()),
      list: async () => await Promise.resolve({ clips: [], damaged: 0 }),
      // oxlint-disable-next-line require-await -- A refusal has to reject, not throw.
      edit: async (input) => clip.edit(input),
      approve: async (input) => await Promise.resolve(clip.approve(input)),
      spriteSheet: async (input) =>
        await Promise.resolve(clip.spriteSheet(input)),
      ...client,
    },
  };
  const { clips } = createTanstackQueryUtils(server);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DraftBoundary value={boundary}>
        <ClipEditor
          clips={clips}
          projectId={projectId}
          target={clip.document().target}
          from="Library"
          onBack={onBack}
          onOpenTarget={vi.fn<(target: ClipTarget) => void>()}
          onSheet={vi.fn<() => void>()}
          renderGodot={() => null}
        />
      </DraftBoundary>
    </QueryClientProvider>
  );
  return { boundary, onBack };
}

async function openEditor(clip = editedClip()) {
  const mounted = mount(clip);
  await screen.findByRole("listbox", { name: "Frames" });
  return { clip, ...mounted };
}

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const press = (name: string | RegExp) => {
  fireEvent.click(button(name));
};
const cell = (id: number) =>
  screen.getByRole("option", { name: new RegExp(`^F${id},`, "u") });
const order = () =>
  screen
    .getAllByRole("option")
    .map(({ dataset }) => Number(dataset.frame))
    .join(" ");
const duration = (id: number) =>
  screen.getByRole<HTMLInputElement>("textbox", {
    name: `F${id} duration in ms`,
  });
const ruler = () =>
  screen.getByRole("slider", { name: "Position in the clip" });
const locked = (element: HTMLElement) =>
  element.hasAttribute("disabled") ||
  element.getAttribute("aria-disabled") === "true";

const pictureSize = (name: string) => {
  const { width, height } = screen.getByRole<HTMLCanvasElement>("img", {
    name,
  });
  return { width, height };
};

/** Presses on `element` and moves by `dx`, still holding. */
function drag(element: Element, from: number, to: number) {
  const pointer = { pointerId: 1, isPrimary: true, button: 0, clientY: 10 };
  fireEvent.pointerDown(element, { ...pointer, buttons: 1, clientX: from });
  for (const clientX of [from + (to - from) / 2, to]) {
    fireEvent.pointerMove(element, { ...pointer, buttons: 1, clientX });
  }
  return () => {
    fireEvent.pointerUp(element, { ...pointer, buttons: 0, clientX: to });
  };
}

/** Opens another mode while the pointer is down, then moves on and lets go. */
async function leaveWhileDragging(release: () => void) {
  press("Loop");
  fireEvent.pointerMove(document.body, {
    pointerId: 1,
    buttons: 1,
    clientX: 900,
    clientY: 10,
  });
  // Moves are reported on the next frame.
  const nextFrame = vi.fn<FrameRequestCallback>();
  requestAnimationFrame(nextFrame);
  await waitFor(() => {
    expect(nextFrame).toHaveBeenCalledOnce();
  });
  release();
  press("Timeline");
}

let frames: FrameRequestCallback[] = [];
let now = 0;
/** Lets the playback clock run for `ms`. */
function run(ms: number) {
  act(() => {
    for (const elapsed of [0, ms]) {
      now += elapsed;
      for (const step of frames.splice(0)) {
        step(now);
      }
    }
  });
}

function holdClock() {
  vi.stubGlobal("requestAnimationFrame", (step: FrameRequestCallback) =>
    frames.push(step)
  );
  vi.stubGlobal("cancelAnimationFrame", () => {
    frames = [];
  });
}

async function openUnsaved() {
  const clip = editedClip();
  clip.failWrites("DISK_FULL");
  clip.prepare({ type: "setDuration", frame: 2, durationMs: 160 });
  const mounted = await openEditor(clip);
  expect(screen.getByText("Last change not saved")).toBeTruthy();
  return mounted;
}

async function ask() {
  press("‹ Library");
  return await screen.findByRole("alertdialog", {
    name: "Leave without your last change?",
  });
}

describe("Clip editor", () => {
  beforeEach(() => {
    frames = [];
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe("Clip editor order", () => {
    it("names a clip without a character as an effect", async () => {
      const { jobId, resultId } = clipIds;
      await openEditor(paperClip({ origin: { jobId, resultId } }));
      expect(
        screen.getByRole("region", { name: "Clip editor, Effect · Walk" })
      ).toBeTruthy();
    });

    it("drops a dragged frame where the pointer lets go", async () => {
      const { clip } = await openEditor();
      const release = drag(cell(7), 700, 1);
      await screen.findByText("Let go to put F7 first");
      expect(screen.getByText("F7 was here")).toBeTruthy();
      release();
      await waitFor(() => {
        expect(order()).toBe("7 1 2 3 4 5 6 8");
      });
      expect(clip.actions).toStrictEqual([{ type: "move", frame: 7, to: 0 }]);
    });

    it("puts a dragged frame back on Escape", async () => {
      const { clip } = await openEditor();
      const release = drag(cell(7), 700, 1);
      await screen.findByText("Let go to put F7 first");
      fireEvent.keyDown(document.body, { key: "Escape" });
      release();
      await waitFor(() => {
        expect(order()).toBe("1 2 3 4 5 6 7 8");
      });
      expect(clip.actions).toStrictEqual([]);
    });

    it("moves with Alt and an arrow, and lets go with Alt", async () => {
      const { clip } = await openEditor();
      fireEvent.click(cell(3));
      const arrow = { key: "ArrowRight", code: "ArrowRight", altKey: true };
      fireEvent.keyDown(cell(3), arrow);
      fireEvent.keyDown(document.body, arrow);
      expect(screen.getByText("Let go to put F3 after F5")).toBeTruthy();
      fireEvent.keyUp(document.body, { key: "Alt" });
      await waitFor(() => {
        expect(order()).toBe("1 2 4 5 3 6 7 8");
      });
      expect(clip.actions).toStrictEqual([{ type: "move", frame: 3, to: 4 }]);
    });

    it("cancels a keyboard move with Escape", async () => {
      const { clip } = await openEditor();
      fireEvent.click(cell(3));
      fireEvent.keyDown(cell(3), {
        key: "ArrowLeft",
        code: "ArrowLeft",
        altKey: true,
      });
      fireEvent.keyDown(document.body, { key: "Escape" });
      fireEvent.keyUp(document.body, { key: "Alt" });
      await waitFor(() => {
        expect(order()).toBe("1 2 3 4 5 6 7 8");
      });
      expect(clip.actions).toStrictEqual([]);
    });

    it("moves one place with Earlier and Later", async () => {
      await openEditor();
      expect(locked(button("← Earlier"))).toBeTruthy();
      press("Later →");
      await waitFor(() => {
        expect(order()).toBe("2 1 3 4 5 6 7 8");
      });
      press("← Earlier");
      await waitFor(() => {
        expect(order()).toBe("1 2 3 4 5 6 7 8");
      });
    });
  });

  describe("Clip editor frames", () => {
    it("hides a frame from playback and shows it again", async () => {
      const { clip } = await openEditor();
      fireEvent.click(cell(5));
      expect(screen.getByText("playback skips F5")).toBeTruthy();
      press("Plays");
      await screen.findByText("8 of 8 frames play");
      press("Hidden");
      await screen.findByText("playback skips F5");
      expect(screen.getByText("Clip · 8 total frames")).toBeTruthy();
      expect(clip.actions.map(({ type }) => type)).toStrictEqual([
        "setHidden",
        "setHidden",
      ]);
    });

    it("keeps the last frame that plays", async () => {
      const clip = paperClip();
      for (const frame of [2, 3, 4, 5, 6, 7, 8]) {
        clip.prepare({ type: "setHidden", frame, hidden: true });
      }
      await openEditor(clip);
      fireEvent.click(cell(1));
      expect(locked(button("Hidden"))).toBeTruthy();
      expect(locked(button("Delete frame…"))).toBeTruthy();
    });

    it("deletes a frame only after the question", async () => {
      const { clip } = await openEditor();
      fireEvent.click(cell(3));
      press("Delete frame…");
      const dialog = await screen.findByRole("alertdialog", {
        name: "Delete F3?",
      });
      expect(clip.actions).toStrictEqual([]);
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Delete frame" })
      );
      await waitFor(() => {
        expect(clip.actions).toStrictEqual([{ type: "delete", frame: 3 }]);
      });
      await screen.findByRole("heading", { name: "Frame F4" });
      expect(screen.queryByRole("option", { name: /^F3,/u })).toBeNull();
    });

    it("plays the first frame again at the end", async () => {
      await openEditor();
      press("Play F1 again at the end");
      await waitFor(() => {
        expect(order()).toBe("1 2 3 4 5 6 7 8 9");
      });
      expect(cell(9).getAttribute("aria-selected")).toBe("true");
    });

    it("closes on the generated opening frame after a move", async () => {
      const clip = editedClip();
      clip.prepare({ type: "move", frame: 1, to: 2 });
      await openEditor(clip);
      expect(order()).toBe("2 3 1 4 5 6 7 8");
      fireEvent.click(cell(3));
      expect(
        screen.queryByRole("button", { name: /again at the end$/u })
      ).toBeNull();
      fireEvent.click(cell(1));
      press("Play F1 again at the end");
      await waitFor(() => {
        expect(clip.actions).toStrictEqual([{ type: "repeat", frame: 1 }]);
      });
    });

    it("shows a hidden frame whole where it leaves the clip canvas", async () => {
      const clip = editedClip();
      clip.place(5, { x: -6, y: 4 });
      await openEditor(clip);
      fireEvent.click(cell(2));
      const { width, height } = pictureSize("F2");
      fireEvent.click(cell(5));
      expect(pictureSize("F5, hidden")).toStrictEqual({
        width: width + 6,
        height: height + 4,
      });
    });

    it("resets a changed frame only", async () => {
      await openEditor();
      press("Reset frame");
      await waitFor(() => {
        expect(duration(1).value).toBe("80");
      });
      expect(locked(button("Reset frame"))).toBeTruthy();
    });
  });

  describe("Clip editor durations", () => {
    it("applies a typed duration on Enter and a preset at once", async () => {
      const { clip } = await openEditor();
      fireEvent.change(duration(1), { target: { value: "130" } });
      fireEvent.keyDown(duration(1), { key: "Enter" });
      await screen.findByRole("option", { name: "F1, 130 ms" });
      press("3× 240");
      await screen.findByRole("option", { name: "F1, 240 ms" });
      expect(clip.actions).toStrictEqual([
        { type: "setDuration", frame: 1, durationMs: 130 },
        { type: "setDuration", frame: 1, durationMs: 240 },
      ]);
    });

    it("never applies an invalid duration and holds approval back", async () => {
      const { clip } = await openEditor();
      fireEvent.change(duration(1), { target: { value: "0" } });
      fireEvent.keyDown(duration(1), { key: "Enter" });
      fireEvent.blur(duration(1));
      expect(
        screen.getByText("Type 1 ms or more. F1 still plays 160 ms.")
      ).toBeTruthy();
      expect(locked(button("Approve as R2…"))).toBeTruthy();
      expect(clip.actions).toStrictEqual([]);
      fireEvent.keyDown(duration(1), { key: "Escape" });
      expect(duration(1).value).toBe("160");
      expect(locked(button("Approve as R2…"))).toBeFalsy();
    });

    it("frees approval once the duration is corrected", async () => {
      await openEditor();
      fireEvent.change(duration(1), { target: { value: "60001" } });
      expect(screen.getByText(/^Type 60000 ms or less\./u)).toBeTruthy();
      expect(locked(button("Approve as R2…"))).toBeTruthy();
      fireEvent.change(duration(1), { target: { value: "60000" } });
      expect(locked(button("Approve as R2…"))).toBeFalsy();
    });

    it("forgets an invalid duration when the frame changes", async () => {
      const { clip } = await openEditor();
      fireEvent.change(duration(1), { target: { value: "0" } });
      expect(locked(button("Approve as R2…"))).toBeTruthy();
      fireEvent.click(cell(2));
      expect(duration(2).value).toBe("80");
      expect(locked(button("Approve as R2…"))).toBeFalsy();
      fireEvent.click(cell(1));
      expect(duration(1).value).toBe("160");
      expect(clip.actions).toStrictEqual([]);
    });

    it.each(["Loop", "Align", "Play"])(
      "forgets an invalid duration when %s takes the field away",
      async (name) => {
        await openEditor();
        fireEvent.change(duration(1), { target: { value: "0" } });
        expect(locked(button("Approve as R2…"))).toBeTruthy();
        press(name);
        expect(locked(button("Approve as R2…"))).toBeFalsy();
        press(name === "Play" ? "Stop on this frame" : "Timeline");
        expect(duration(1).value).toBe("160");
      }
    );

    it("follows the dragged right edge and applies it on release", async () => {
      const { clip } = await openEditor();
      const handle = cell(1).querySelector<HTMLElement>(".clip-edge-handle");
      if (handle === null) {
        throw new Error("The selected frame has no edge to drag.");
      }
      const release = drag(handle, 200, 300);
      await waitFor(() => {
        expect(Number(duration(1).value)).toBeGreaterThan(160);
      });
      const shown = Number(duration(1).value);
      expect(clip.actions).toStrictEqual([]);
      release();
      await screen.findByRole("option", { name: `F1, ${shown} ms` });
      expect(clip.actions).toStrictEqual([
        { type: "setDuration", frame: 1, durationMs: shown },
      ]);
    });
  });

  describe("Leaving the timeline during a drag", () => {
    it("drops a resize", async () => {
      const { clip } = await openEditor();
      const handle = cell(1).querySelector(".clip-edge-handle");
      if (handle === null) {
        throw new Error("The selected frame has no edge to drag.");
      }
      const release = drag(handle, 200, 300);
      await waitFor(() => {
        expect(Number(duration(1).value)).toBeGreaterThan(160);
      });
      await leaveWhileDragging(release);
      expect(duration(1).value).toBe("160");
      expect(cell(1).getAttribute("aria-label")).toBe("F1, 160 ms");
      expect(clip.actions).toStrictEqual([]);
    });

    it("puts a lifted frame back", async () => {
      const { clip } = await openEditor();
      const release = drag(cell(7), 700, 1);
      await screen.findByText("F7 was here");
      await leaveWhileDragging(release);
      expect(screen.queryByText("F7 was here")).toBeNull();
      expect(order()).toBe("1 2 3 4 5 6 7 8");
      expect(clip.actions).toStrictEqual([]);
    });

    it("stops scrubbing", async () => {
      await openEditor();
      const release = drag(ruler(), 0, 200);
      await waitFor(() => {
        expect(ruler().getAttribute("aria-valuenow")).not.toBe("0");
      });
      const position = ruler().getAttribute("aria-valuenow");
      await leaveWhileDragging(release);
      expect(ruler().getAttribute("aria-valuenow")).toBe(position);
    });
  });

  describe("Clip editor playback", () => {
    beforeEach(holdClock);

    it("plays with Space, skips the hidden frame and stops on it", async () => {
      await openEditor();
      fireEvent.keyDown(document.body, { key: " ", code: "Space" });
      expect(screen.getByRole("heading", { name: "Whole clip" })).toBeTruthy();
      // F1 160, F2 to F4 80 each: F6 starts at 400 as F5 takes no time.
      run(410);
      expect(screen.getByText("F6 · plays 5 of 7")).toBeTruthy();
      expect(screen.getByText("Onion skin rests while playing")).toBeTruthy();
      fireEvent.keyDown(document.body, { key: " ", code: "Space" });
      expect(screen.getByRole("heading", { name: "Frame F6" })).toBeTruthy();
    });

    it("starts over on Repeat and ends on the last frame on Once", async () => {
      const { clip } = await openEditor();
      press("Play");
      run(730);
      expect(screen.getByText("F1 · plays 1 of 7")).toBeTruthy();
      press("Once");
      await waitFor(() => {
        expect(clip.actions).toStrictEqual([
          { type: "setPlays", plays: "once" },
        ]);
      });
      await waitFor(() => {
        expect(button("Once").getAttribute("aria-pressed")).toBe("true");
      });
      run(800);
      expect(screen.getByRole("heading", { name: "Frame F8" })).toBeTruthy();
      expect(button("Play")).toBeTruthy();
    });

    it("stops on a clicked frame, and first and last find the ends", async () => {
      await openEditor();
      press("Play");
      fireEvent.click(cell(7));
      expect(screen.getByRole("heading", { name: "Frame F7" })).toBeTruthy();
      press("Last frame");
      expect(cell(8).getAttribute("aria-selected")).toBe("true");
      press("First frame");
      expect(cell(1).getAttribute("aria-selected")).toBe("true");
    });

    it("scrubs with the ruler", async () => {
      await openEditor();
      fireEvent.keyDown(ruler(), { key: "End" });
      expect(cell(8).getAttribute("aria-selected")).toBe("true");
      fireEvent.keyDown(ruler(), { key: "Home" });
      fireEvent.keyDown(ruler(), { key: "ArrowRight" });
      expect(ruler().getAttribute("aria-valuetext")).toBe("10 of 720 ms");
    });
  });

  describe("Clip editor onion skin", () => {
    it("wraps around the loop, and not when it plays once", async () => {
      await openEditor();
      expect(screen.getByText("F8 before")).toBeTruthy();
      expect(screen.getByText("the loop wraps here")).toBeTruthy();
      press("Once");
      await waitFor(() => {
        expect(screen.queryByText("F8 before")).toBeNull();
      });
      expect(screen.getByText("F2 after")).toBeTruthy();
      press("Onion skin");
      expect(screen.queryByText("F2 after")).toBeNull();
    });

    it("skips the hidden frame", async () => {
      await openEditor();
      fireEvent.click(cell(6));
      expect(screen.getByText("F4 before")).toBeTruthy();
    });
  });

  describe("Clip editor document", () => {
    it("names the changes since the approved Revision", async () => {
      await openEditor();
      expect(screen.getByText("3 changes since R1")).toBeTruthy();
      press("Discard edit");
      await screen.findByText("R1 is saved");
      expect(button("Make sheet")).toBeTruthy();
      press("Undo");
      await screen.findByText("3 changes since R1");
    });

    it("offers the first approval of a generated clip", async () => {
      await openEditor(paperClip({ target: candidate, approved: false }));
      expect(button("Approve as R1…")).toBeTruthy();
      expect(screen.getByText("Not approved yet")).toBeTruthy();
    });

    it("points at a frame that floats and opens it in Align", async () => {
      await openEditor();
      expect(screen.getByText("F4 is 2 px above the ground")).toBeTruthy();
      press("Open in Align →");
      expect(button("Align").getAttribute("aria-pressed")).toBe("true");
    });

    it("says when the core turned an edit down", async () => {
      const { clip } = await openEditor();
      clip.refuse(new ORPCError("EDIT_INVALID"));
      press("Later →");
      await screen.findByText("That change wasn’t made");
      expect(order()).toBe("1 2 3 4 5 6 7 8");
    });

    it("says when the saved edit can't be read and keeps the clip open", async () => {
      await openEditor(paperClip({ editUnreadable: true }));
      const bar = screen.getByRole("region", { name: "Clip changes" });
      expect(bar.textContent).toBe(
        "The working edit can’t be readIts file is kept · R1 opens without it, read-only"
      );
    });

    it("marks where a frame reaches the edge", async () => {
      await openEditor(paperClip());
      fireEvent.click(cell(5));
      press("Onion skin");
      const mark = screen
        .getByText("Drawing reaches the cell edge")
        .closest<HTMLElement>("[data-side]");
      expect(mark?.dataset.side).toBe("right");
      expect(mark?.style.left).toBe("100%");
    });

    it("offers another try when the clip can't be read", async () => {
      const clip = editedClip();
      let broken = true;
      mount(clip, {
        open: async () =>
          await (broken
            ? Promise.reject(new ORPCError("CLIP_UNAVAILABLE"))
            : Promise.resolve(clip.open())),
      });
      await screen.findByRole("heading", { name: "This clip didn’t open" });
      broken = false;
      press("Try again");
      await expect(
        screen.findByRole("listbox", { name: "Frames" })
      ).resolves.toBeTruthy();
    });
  });

  describe("Leaving an unsaved clip", () => {
    it("leaves a saved edit without a question", async () => {
      const { onBack, boundary } = await openEditor();
      expect(boundary.hasDrafts()).toBeFalsy();
      press("‹ Library");
      expect(onBack).toHaveBeenCalledOnce();
    });

    it("stays, or leaves without the change", async () => {
      const { clip, onBack } = await openUnsaved();
      const first = await ask();
      fireEvent.click(within(first).getByRole("button", { name: "Stay here" }));
      await waitFor(() => {
        expect(screen.queryByRole("alertdialog")).toBeNull();
      });
      expect(onBack).not.toHaveBeenCalled();
      const again = await ask();
      fireEvent.click(
        within(again).getByRole("button", { name: "Leave without it" })
      );
      await waitFor(() => {
        expect(onBack).toHaveBeenCalledOnce();
      });
      expect(clip.document().edit.frames[1]?.durationMs).toBe(80);
    });

    it("names the edit the disk still holds after a failed discard", async () => {
      const clip = editedClip();
      clip.failWrites("WRITE_FAILED");
      await openEditor(clip);
      press("Discard edit");
      await screen.findByText("Last change not saved");
      const dialog = await ask();
      const saved = within(dialog)
        .getAllByRole("listitem")
        .find(({ textContent }) => textContent?.endsWith("saved"));
      expect(saved?.textContent).toContain("F5 hidden");
    });

    it("leaves after saving again works, and stays while it doesn't", async () => {
      const { clip, onBack } = await openUnsaved();
      const dialog = await ask();
      const save = within(dialog).getByRole("button", { name: "Save again" });
      fireEvent.click(save);
      await within(dialog).findByText(/^Still not saved/u);
      expect(onBack).not.toHaveBeenCalled();
      clip.failWrites();
      fireEvent.click(save);
      await waitFor(() => {
        expect(onBack).toHaveBeenCalledOnce();
      });
      expect(clip.document().edit.frames[1]?.durationMs).toBe(160);
    });

    it("holds back leaving the project and quitting", async () => {
      const { boundary } = await openUnsaved();
      const proceed = vi.fn<() => void>();
      expect(boundary.hasDrafts()).toBeTruthy();
      act(() => {
        boundary.request(proceed);
      });
      const dialog = await screen.findByRole("alertdialog");
      expect(proceed).not.toHaveBeenCalled();
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Leave without it" })
      );
      await waitFor(() => {
        expect(proceed).toHaveBeenCalledOnce();
      });
    });
  });
});
