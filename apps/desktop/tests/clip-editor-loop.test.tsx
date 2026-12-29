// @vitest-environment jsdom
import type { ClipAction, ClipTarget, contract } from "@gameartcraft/contracts";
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
import type { FakeClipOptions } from "./clip-editor-fake";
import {
  candidateTarget,
  holds,
  jumps,
  notedClip,
} from "./clip-editor-loop-fake";
import type { NotedClip } from "./clip-editor-loop-fake";

type Clips = ContractRouterClient<typeof contract>["clips"];

let frames: FrameRequestCallback[] = [];
let now = 0;
/** Lets the playback clock run for `ms`. */
function run(ms: number) {
  act(() => {
    for (const elapsed of [0, ms]) {
      now += elapsed;
      for (const tick of frames.splice(0)) {
        tick(now);
      }
    }
  });
}
function preferReducedMotion(matches: boolean) {
  vi.stubGlobal("matchMedia", () => ({
    matches,
    addEventListener: vi.fn<() => void>(),
    removeEventListener: vi.fn<() => void>(),
  }));
}

/** Fails when one of the texts is missing. */
function see(...texts: readonly string[]) {
  for (const text of texts) {
    screen.getByText(text);
  }
}
const button = (name: string) => screen.getByRole("button", { name });
const press = (name: string) => {
  fireEvent.click(button(name));
};
const row = (name: string) => within(screen.getByRole("group", { name }));
const shown = (name: string) =>
  within(screen.getByRole("region", { name })).getByRole("img").ariaLabel;
const position = () =>
  screen.getByRole("status", { name: "Position" }).textContent;
const pressed = (name: string) =>
  button(name).getAttribute("aria-pressed") === "true";

async function openLoop(clip: NotedClip) {
  const server: { clips: Clips } = {
    clips: {
      previewPalette: vi.fn<Clips["previewPalette"]>(),
      applyPalette: vi.fn<Clips["applyPalette"]>(),
      open: async () => await Promise.resolve(clip.open()),
      list: async () => await Promise.resolve({ clips: [], damaged: 0 }),
      edit: async (input) => await Promise.resolve(clip.edit(input)),
      approve: async () => await Promise.reject(new Error("not used")),
      spriteSheet: async () => await Promise.reject(new Error("not used")),
    },
  };
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DraftBoundary value={createDraftBoundary()}>
        <ClipEditor
          clips={createTanstackQueryUtils(server).clips}
          projectId="77777777-7777-4777-8777-777777777777"
          target={clip.open().document.target}
          from="Library"
          onBack={vi.fn<() => void>()}
          onOpenTarget={vi.fn<(target: ClipTarget) => void>()}
          onSheet={vi.fn<() => void>()}
          renderGodot={() => null}
        />
      </DraftBoundary>
    </QueryClientProvider>
  );
  fireEvent.click(await screen.findByRole("button", { name: "Loop" }));
}

function edited(
  steps: readonly ClipAction[] = paperEdit,
  options: Partial<FakeClipOptions> = {}
) {
  const clip = paperClip(options);
  clip.prepare(...steps);
  return notedClip(clip);
}

describe("loop mode", () => {
  beforeEach(() => {
    frames = [];
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    vi.stubGlobal("requestAnimationFrame", (tick: FrameRequestCallback) =>
      frames.push(tick)
    );
    vi.stubGlobal("cancelAnimationFrame", () => {
      frames = [];
    });
    preferReducedMotion(true);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("puts the approved clip beside the working edit around the loop point", async () => {
    await openLoop(edited());

    const before = row("R1");
    see("0 px, even timing", "between F8 and F1");
    expect(
      before.getAllByRole("listitem").map((item) => item.title.split(" ")[0])
    ).toStrictEqual(["F5", "F6", "F7", "F8", "F1", "F2"]);

    const after = row("Working edit");
    see("F1 stays 160 ms", "2× its neighbours", "A pause or a stutter?");
    // F5 is hidden, and F1 and F6 take two places.
    expect(
      after.getAllByRole("listitem").map((item) => item.title.split(" ")[0])
    ).toStrictEqual(["F6", "F7", "F8", "F1"]);
  });

  it("shows both sides at the same time around the loop point", async () => {
    await openLoop(edited());
    const moments = [[position(), shown("R1"), shown("Working edit")]];
    for (const name of ["Last frame", "First frame"]) {
      press(name);
      moments.push([position(), shown("R1"), shown("Working edit")]);
    }
    expect(moments).toStrictEqual([
      ["−320 ms", "R1, F5", "Working edit, F6"],
      ["−80 ms", "R1, F8", "Working edit, F8"],
      ["0 ms", "R1, F1", "Working edit, F1"],
    ]);
  });

  it("steps to the next frame of either side", async () => {
    await openLoop(edited());
    press("First frame");
    press("Step");
    press("Play");
    expect(position()).toBe("+80 ms");
    expect(shown("R1")).toBe("R1, F2");
    expect(shown("Working edit")).toBe("Working edit, F1");
  });

  it("stands still until asked when motion is unwanted", async () => {
    await openLoop(edited());
    expect(button("Play")).toBeTruthy();
    run(400);
    expect(position()).toBe("−320 ms");

    press("Replay loop point");
    run(400);
    // A quarter of the speed.
    expect(position()).toBe("−220 ms");
    fireEvent.keyDown(document.body, { key: " ", code: "Space" });
    expect(button("Play")).toBeTruthy();
  });

  it("plays by itself otherwise, and never cuts a whole loop short", async () => {
    preferReducedMotion(false);
    await openLoop(edited());
    expect(button("Pause")).toBeTruthy();
    press("Whole loop");
    press("1×");
    run(700);
    expect(position()).toBe("700 ms");
    // R1 started again at 640 ms; the edit still has its last frame.
    expect(shown("R1")).toBe("R1, F1");
    expect(shown("Working edit")).toBe("Working edit, F8");
  });

  it("keeps the user's note with the edit", async () => {
    const clip = edited();
    await openLoop(clip);
    expect(pressed("Not set")).toBeTruthy();
    press("Intended");
    await waitFor(() => {
      expect(pressed("Intended")).toBeTruthy();
    });
    press("Not set");
    await waitFor(() => {
      expect(clip.actions).toStrictEqual([
        { type: "setLoopNote", note: "intended" },
        { type: "setLoopNote", note: null },
      ]);
    });
  });

  it("names the generated clip before the first approval", async () => {
    await openLoop(
      edited(undefined, {
        approved: false,
        target: candidateTarget(clipIds.resultId),
      })
    );
    expect(row("C-C211").getByText("640 ms")).toBeTruthy();
    see("generated · 8 frames · 640 ms");
    expect(screen.queryByRole("group", { name: "R1" })).toBeNull();
  });

  it("offers to repeat a clip that plays once", async () => {
    const clip = edited([{ type: "setPlays", plays: "once" }]);
    await openLoop(clip);
    see("This clip plays once");
    expect(row("Working edit").getByText("Plays once")).toBeTruthy();
    expect(screen.queryByText("YOUR NOTE")).toBeNull();
    press("First frame");
    expect(shown("Working edit")).toBe("Working edit, F8");
    press("Repeat this clip");
    await screen.findByText("YOUR NOTE");
    expect(clip.actions).toStrictEqual([{ type: "setPlays", plays: "loop" }]);
  });

  it("says why a single frame has nothing to compare", async () => {
    await openLoop(
      edited(
        [2, 3, 4, 5, 6, 7, 8].map((frame) => ({
          type: "setHidden",
          frame,
          hidden: true,
        }))
      )
    );
    see("Nothing to compare yet");
    expect(row("Working edit").getByText("Nothing to measure")).toBeTruthy();
  });

  it("names a jump, and a jump with a pause", async () => {
    await openLoop(notedClip(paperClip(), jumps));
    expect(row("Working edit").getByText("Body moves 6 px")).toBeTruthy();
    see("A move or a mistake?");
    cleanup();

    await openLoop(notedClip(paperClip(), (track) => holds(jumps(track))));
    expect(
      row("Working edit").getByText("Body moves 6 px, F8 stays 240 ms")
    ).toBeTruthy();
    expect(
      row("Working edit").getByText("between F8 and F1 · 3× its neighbours")
    ).toBeTruthy();
  });
});
