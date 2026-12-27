// @vitest-environment jsdom
import type { contract } from "@gameartcraft/contracts";
import { godotClipErrors } from "@gameartcraft/contracts";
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
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GodotClipDelivery } from "../src/renderer/features/exports/ui/godot/godot-clip-delivery";
import type { CoreQueryUtils } from "../src/renderer/ipc/client";
import { clipIds } from "./clip-editor-fake";
import {
  deliveryIds,
  fakeGodot,
  sheetOf,
  walkWithF5,
  walkWithoutF5,
} from "./godot-clip-fake";
import type { FakeGodot, FakeGodotOptions } from "./godot-clip-fake";

type Client = ContractRouterClient<typeof contract>;

const project = {
  id: "77777777-7777-4777-8777-777777777777",
  name: "Ormancı",
  folder: "/games/ormanci/art",
  generationRecords: [],
};
const showDelivery = vi.fn<() => Promise<boolean>>();
const onBack = vi.fn<() => void>();
const onLeave = vi.fn<() => void>();

/** Holds the core's next step until it is let go. */
function gate() {
  let open: (() => void) | undefined;
  let held: Promise<unknown> = Promise.resolve();
  const hold = () => {
    const { promise, resolve } = Promise.withResolvers<null>();
    held = promise;
    open = () => {
      resolve(null);
    };
  };
  const release = async (again = false) => {
    await act(async () => {
      const letGo = open;
      if (again) {
        hold();
      }
      letGo?.();
      await Promise.resolve();
    });
  };
  return {
    pass: async () => {
      await held;
    },
    hold,
    release,
    /** Lets one step go and holds the one after it. */
    next: async () => {
      await release(true);
    },
  };
}

const answer =
  <I, O>(run: (input: I) => O, wait?: () => Promise<void>) =>
  async (input: I) => {
    await wait?.();
    return run(input);
  };

function mount(
  godot: FakeGodot,
  {
    clip = walkWithoutF5,
    step,
  }: {
    clip?: typeof walkWithoutF5;
    /** Waits before every write. */
    step?: () => Promise<void>;
  } = {}
) {
  const { handlers } = godot;
  const server = {
    clips: {
      spriteSheet: answer(({ revisionId }: { revisionId?: string }) =>
        sheetOf(godot.contentOf(revisionId ?? ""))
      ),
    },
    exports: {
      godotTarget: answer(handlers.godotTarget),
      godotClip: answer(handlers.godotClip),
      startGodotClip: answer(handlers.startGodotClip),
      advanceGodotClip: answer(handlers.advanceGodotClip, step),
      returnGodotClip: answer(handlers.returnGodotClip),
      recordGodotCheck: answer(handlers.recordGodotCheck),
    },
  };
  const orpc: CoreQueryUtils = createTanstackQueryUtils(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- These screens call no other procedure.
    server as unknown as Client
  );
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <GodotClipDelivery
        orpc={orpc}
        project={project}
        place={{
          assetId: clipIds.assetId,
          revision: clip.revision,
          names: {
            character: "Warden",
            clip: "Walk",
            title: "Warden · Walk",
            base: "R1",
            candidate: "C-211",
            next: "R2",
            asset: "A-08",
          },
          from: "Library",
          onLeave,
          onBack,
        }}
        chooseGodotRoot={async () => await Promise.resolve(null)}
        showDelivery={showDelivery}
      />
    </QueryClientProvider>
  );
}

/** The state's name, once its files are listed. */
const title = async (name: string) => {
  await screen.findByRole("heading", { level: 1, name });
  await screen.findByRole("table");
};
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const press = (name: string | RegExp) => {
  fireEvent.click(button(name));
};
const blocked = (element: HTMLElement) =>
  element.getAttribute("aria-disabled") === "true" ||
  element.hasAttribute("disabled");
/** Every row of the ledger, as a person reads it. */
const ledger = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) =>
      [...row.children].map(({ textContent }) => textContent).join(" | ")
    );
const strip = (name: string) => screen.getByRole("figure", { name });
/** "F1 160 ms, F2 80 ms" */
const cells = (name: string) =>
  within(strip(name))
    .getAllByRole("listitem")
    .map((item) => [...item.children].map((part) => part.textContent).join(" "))
    .join(", ");
const history = () =>
  within(screen.getByRole("region", { name: "Deliveries to this path" }))
    .getAllByRole("listitem")
    .map((item) => item.textContent);

const [e1, e2] = ["E-0E10", "E-0E12"] as const;
/** R1 is delivered, and R2 brings F5 back. */
function delivered(options?: FakeGodotOptions) {
  const godot = fakeGodot({ scenes: ["forest_level.tscn"], ...options });
  godot.deliver(walkWithoutF5);
  return godot;
}
const longer = walkWithoutF5.frames.map((frame) =>
  frame.durationMs === 160 ? { ...frame, durationMs: 240 } : frame
);

const edited = () => {
  const godot = delivered();
  godot.edit({ animation: "edited", timing: longer });
  return godot;
};
const answerRow = (row: string, name: string) => {
  fireEvent.click(
    within(screen.getByRole("radiogroup", { name: row })).getByRole("radio", {
      name,
    })
  );
};
const playing = () =>
  screen.getByRole("heading", { level: 2, name: /^Cell/u }).textContent;
const level = () =>
  screen.getByRole("status", { name: "Zoom level" }).textContent;

describe("Godot clip delivery", () => {
  beforeEach(() => {
    showDelivery.mockResolvedValue(true);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  describe("a first delivery", () => {
    it("says what would be written before anything is", async () => {
      const godot = fakeGodot();
      mount(godot);
      await title("Deliver to Godot");
      expect(ledger()).toStrictEqual([
        "art/warden_walk.png | Nothing | 672 × 96 · 7 cells · F5 left out | New file",
        "art/warden_walk.tres | Nothing | SpriteFrames · “walk” · 7 durations | New file",
        "Your scene | Not linked yet | You link it in Godot | Not seen",
      ]);
      expect(cells("walk")).toBe(
        "F1 160 ms, F2 80 ms, F3 80 ms, F4 80 ms, F6 160 ms, F7 80 ms, F8 80 ms"
      );
      expect(screen.getByText("pivot 48, 90")).toBeTruthy();
      await expect(
        screen.findByRole("img", { name: "F1 on the foot line" })
      ).resolves.toBeTruthy();
      expect(godot.calls).toStrictEqual(["godotClip"]);
    });

    it("shows each file written and read back, then the receipt", async () => {
      const step = gate();
      const godot = fakeGodot();
      mount(godot, { step: step.pass });
      await title("Deliver to Godot");
      step.hold();
      press("Deliver 2 files");
      await title("Delivering to Godot");
      expect(ledger().slice(0, 2)).toStrictEqual([
        "art/warden_walk.png | 672 × 96 · 7 cells | Reading… | Checking",
        "art/warden_walk.tres | SpriteFrames · “walk” · 7 durations | Not written yet | Waiting",
      ]);
      expect(blocked(button("Delivering…"))).toBeTruthy();
      await step.next();
      await screen.findByText("1 of 2 files done");
      expect(ledger().slice(0, 2)).toStrictEqual([
        "art/warden_walk.png | 672 × 96 · 7 cells | 672 × 96 · 7 cells | Done",
        "art/warden_walk.tres | SpriteFrames · “walk” · 7 durations | Reading… | Checking",
      ]);
      await step.release();
      await title("Delivered to Godot");
      expect(ledger()).toStrictEqual([
        "art/warden_walk.png | 672 × 96 · 7 cells | 672 × 96 · same pixels as R1 | Verified",
        "art/warden_walk.tres | walk 7 frames | 7 frames · all pictures found | Verified",
        "Code and binary scenes | Not read | Not read | Not seen",
      ]);
      expect(godot.calls.filter((call) => call !== "godotClip")).toStrictEqual([
        "startGodotClip",
        "advanceGodotClip",
        "advanceGodotClip",
      ]);
    });

    it("has nothing from before on its receipt", async () => {
      mount(fakeGodot());
      await title("Deliver to Godot");
      press("Deliver 2 files");
      await title("Delivered to Godot");
      expect(screen.queryByRole("tab", { name: /^Before/u })).toBeNull();
      expect(screen.getByText("2 new files")).toBeTruthy();
    });

    it("copies the line that plays the clip", async () => {
      const user = userEvent.setup();
      mount(fakeGodot());
      await title("Deliver to Godot");
      await user.click(button("Copy"));
      await screen.findByRole("button", { name: "Copied" });
      await expect(navigator.clipboard.readText()).resolves.toBe(
        '$AnimatedSprite2D.play("walk")'
      );
    });

    it("says nearest only when the project doesn't use it", async () => {
      mount(fakeGodot());
      await title("Deliver to Godot");
      expect(screen.queryByText(/Texture Filter/u)).toBeNull();
      cleanup();
      mount(fakeGodot({ nearestFilter: false }));
      await expect(
        screen.findByText(/Set the node’s Texture Filter to Nearest/u)
      ).resolves.toBeTruthy();
    });

    it("goes back to the sheet, the clip and the Library", async () => {
      mount(fakeGodot());
      await title("Deliver to Godot");
      expect(document.activeElement?.tagName).toBe("H1");
      press("Cancel");
      expect(onBack).toHaveBeenCalledOnce();
      press("Warden Walk");
      expect(onBack).toHaveBeenCalledTimes(2);
      press("Library");
      expect(onLeave).toHaveBeenCalledOnce();
    });
  });

  describe("stopping", () => {
    it("removes the picture again when it stops during the first file", async () => {
      const step = gate();
      const godot = fakeGodot();
      mount(godot, { step: step.pass });
      await title("Deliver to Godot");
      step.hold();
      press("Deliver 2 files");
      await title("Delivering to Godot");
      press("Stop delivery");
      expect(blocked(button("Stopping…"))).toBeTruthy();
      await step.release();
      await title("Delivery stopped");
      expect(ledger().slice(0, 2)).toStrictEqual([
        "art/warden_walk.png | Nothing | Nothing | Removed",
        "art/warden_walk.tres | Nothing | Nothing | Left alone",
      ]);
      expect(history()).toStrictEqual([
        expect.stringContaining(`${e1}stopped by you`),
      ]);
      expect(document.activeElement?.textContent).toBe("Delivery stopped");
      press("Deliver again");
      await title("Delivered to Godot");
    });

    it("puts the old picture back when a redelivery stops", async () => {
      const step = gate();
      const godot = delivered();
      mount(godot, { clip: walkWithF5, step: step.pass });
      await title("Deliver to Godot");
      step.hold();
      press("Redeliver walk");
      await title("Delivering to Godot");
      expect(
        screen.getByText("If you stop, the old files are put back.")
      ).toBeTruthy();
      press("Stop delivery");
      await step.release();
      await title("Delivery stopped");
      expect(ledger().slice(0, 2)).toStrictEqual([
        `art/warden_walk.png | ${e1} · 672 × 96 · 7 cells | ${e1} · 672 × 96 · 7 cells | Put back`,
        `art/warden_walk.tres | ${e1} · walk 7 frames | ${e1} · walk 7 frames | Left alone`,
      ]);
      expect(strip(`warden_walk.png is back to ${e1}`)).toBeTruthy();
      press("Close");
      expect(onBack).toHaveBeenCalledOnce();
    });

    it("says so when the last file was already done", async () => {
      const step = gate();
      const godot = fakeGodot();
      const { advanceGodotClip } = godot.handlers;
      godot.handlers.advanceGodotClip = (input) => {
        const delivery = advanceGodotClip(input);
        step.hold();
        return delivery;
      };
      mount(godot, { step: step.pass });
      await title("Deliver to Godot");
      press("Deliver 2 files");
      await screen.findByText("Writing and checking · 1 of 2 files done");
      press("Stop delivery");
      await step.release();
      await title("Delivered to Godot");
      expect(screen.getByText("It was already done")).toBeTruthy();
      expect(godot.calls).not.toContain("returnGodotClip");
    });

    it("leaves an open delivery when the screen goes away", async () => {
      const step = gate();
      const godot = fakeGodot();
      const { unmount } = mount(godot, { step: step.pass });
      await title("Deliver to Godot");
      step.hold();
      press("Deliver 2 files");
      await title("Delivering to Godot");
      unmount();
      await step.release();
      expect(godot.deliveries()[0]).toMatchObject({
        status: "open",
        picture: { state: "written" },
        animation: { state: "waiting" },
      });
      mount(godot);
      await title("Delivery not finished");
      expect(
        screen.getByText(/^1 of 2 files is new · stopped at/u)
      ).toBeTruthy();
    });
  });

  describe("a delivery that isn't finished", () => {
    it("shows which file is old and what Godot would make of it", async () => {
      const godot = delivered();
      godot.failWrite("animation", "READ_BACK_FAILED");
      mount(godot, { clip: walkWithF5 });
      await title("Deliver to Godot");
      press("Redeliver walk");
      await title("Delivery not finished");
      expect(ledger()).toStrictEqual([
        `art/warden_walk.tres | ${e2} · walk 8 frames | ${e1} · walk 7 frames | Still old`,
        `art/warden_walk.png | ${e2} · 768 × 96 · 8 cells | ${e2} · 768 × 96 · 8 cells | New`,
        "1 scene names it | Not written | forest_level.tscn | Left alone",
        "Code and binary scenes | Not read | Not read | Not seen",
      ]);
      expect(
        screen.getByText(/^Read back at .* the old content is still there$/u)
      ).toBeTruthy();
      expect(
        screen.getByText(
          "If Godot reads these two files now, walk will likely skip its last frame and use the old timing."
        )
      ).toBeTruthy();
    });

    it("finishes with the file that was left", async () => {
      const godot = delivered();
      godot.failWrite("animation", "DISK_FULL");
      mount(godot, { clip: walkWithF5 });
      await title("Deliver to Godot");
      press("Redeliver walk");
      await title("Delivery not finished");
      expect(screen.getByText("The disk is full.")).toBeTruthy();
      press("Finish: write warden_walk.tres");
      await waitFor(() => {
        expect(blocked(button("Finish: write warden_walk.tres"))).toBeFalsy();
      });
      expect(screen.getByText("The disk is full.")).toBeTruthy();
      godot.failWrite("animation");
      press("Finish: write warden_walk.tres");
      await title("Delivered to Godot");
      expect(screen.getByText(`${e2} delivered`)).toBeTruthy();
    });

    it("goes back to the files before it", async () => {
      const godot = delivered();
      godot.deliver(walkWithF5, 1);
      mount(godot, { clip: walkWithF5 });
      await title("Delivery not finished");
      press(`Go back to ${e1}`);
      await title("Delivery stopped");
      expect(godot.deliveries()[0]?.status).toBe("returned");
    });

    it("keeps the state in view when going back fails", async () => {
      const godot = delivered();
      godot.deliver(walkWithF5, 1);
      godot.refuse("returnGodotClip", "FILES_CHANGED");
      mount(godot, { clip: walkWithF5 });
      await title("Delivery not finished");
      press(`Go back to ${e1}`);
      await screen.findByText("The files weren’t put back");
      expect(
        screen.getByText(godotClipErrors.FILES_CHANGED.message)
      ).toBeTruthy();
      expect(ledger()[0]).toContain("Still old");
    });

    it("has nothing to put back before the first file", async () => {
      const godot = fakeGodot();
      godot.failWrite("picture", "GODOT_ROOT_NOT_WRITABLE");
      mount(godot);
      await title("Deliver to Godot");
      press("Deliver 2 files");
      await title("Delivery not finished");
      expect(
        screen.getByText(/^0 of 2 files are new · stopped at/u)
      ).toBeTruthy();
      expect(
        screen.getByText(godotClipErrors.GODOT_ROOT_NOT_WRITABLE.message)
      ).toBeTruthy();
      expect(button("Finish: write 2 files")).toBeTruthy();
      press("Go back");
      await title("Delivery stopped");
      expect(
        screen.getByText("Nothing was written yet when you stopped.")
      ).toBeTruthy();
    });
  });

  describe("a redelivery", () => {
    it("compares the two Revisions and leaves scenes alone", async () => {
      mount(delivered(), { clip: walkWithF5 });
      await title("Deliver to Godot");
      expect(
        within(strip("On disk now")).getByText(`${e1} · 7 cells · 720 ms`)
      ).toBeTruthy();
      expect(
        within(strip("After this delivery")).getByText(
          "R2 · 8 cells · 800 ms · F5 is back"
        )
      ).toBeTruthy();
      expect(ledger()).toStrictEqual([
        `art/warden_walk.png | ${e1} · 7 cells | R2 · 8 cells | Changes`,
        `art/warden_walk.tres | ${e1} · walk 7 frames | R2 · walk 8 frames | Changes`,
        "1 scene names it | forest_level.tscn | Not written · same path | Left alone",
        "Code and binary scenes | Not read | Not read | Not seen",
      ]);
      press("Redeliver walk");
      await title("Delivered to Godot");
      fireEvent.click(screen.getByRole("tab", { name: `Before ${e2}` }));
      expect(cells(`Before ${e2}`)).toContain("F4 80 ms, F6 160 ms");
      expect(
        screen.getByText(
          `${e1} stays as a record. Its walk is no longer on disk.`
        )
      ).toBeTruthy();
    });

    it("counts several scenes and has no row without any", async () => {
      mount(delivered({ scenes: ["a.tscn", "b.tscn"] }), { clip: walkWithF5 });
      await title("Deliver to Godot");
      expect(ledger()[2]).toBe(
        "2 scenes name it | a.tscn, b.tscn | Not written · same path | Left alone"
      );
      cleanup();
      mount(delivered({ scenes: [] }), { clip: walkWithF5 });
      await title("Deliver to Godot");
      expect(ledger()).toHaveLength(3);
    });
  });

  describe("files edited outside", () => {
    it("shows the edited timing beside ours", async () => {
      mount(edited(), { clip: walkWithF5 });
      await title("Deliver to Godot");
      expect(
        screen.getByRole("heading", { name: "warden_walk.tres was edited" })
      ).toBeTruthy();
      expect(
        within(strip("walk on disk now")).getByText(
          "F1 and F6 are longer · 880 ms"
        )
      ).toBeTruthy();
      expect(screen.getByText("Keep the edited timing · 960 ms")).toBeTruthy();
      expect(
        screen.getByText("R2 pictures. F1 and F6 go back to 160 ms.")
      ).toBeTruthy();
      expect(ledger()[0]).toBe(
        `art/warden_walk.tres | ${e1} · walk 720 ms | walk 880 ms | Edited`
      );
    });

    it.each([
      ["Deliver, keep edited timing", "F1 240 ms", "F6 240 ms"],
      ["Deliver with our timing", "F1 160 ms", "F6 160 ms"],
    ])("%s", async (name, first, sixth) => {
      mount(edited(), { clip: walkWithF5 });
      await title("Deliver to Godot");
      press(name);
      await title("Delivered to Godot");
      expect(cells("walk")).toContain(first);
      expect(cells("walk")).toContain(sixth);
    });

    it("marks the edited delivery in the history", async () => {
      mount(edited(), { clip: walkWithF5 });
      await title("Deliver to Godot");
      expect(history()).toStrictEqual([
        "Newwalk · 2 fileson deliver",
        expect.stringContaining(`${e1}edited since`),
      ]);
    });

    it("offers one way when more than the timing changed", async () => {
      const godot = delivered();
      godot.edit({ animation: "edited" });
      mount(godot, { clip: walkWithF5 });
      await title("Deliver to Godot");
      expect(
        screen.getByText("We keep a copy of the edited file, then write ours.")
      ).toBeTruthy();
      expect(
        screen.queryByRole("button", { name: /keep edited timing/u })
      ).toBeNull();
      press("Redeliver walk");
      await title("Delivered to Godot");
    });

    it("names files that are gone", async () => {
      const godot = delivered();
      godot.edit({ picture: "missing", animation: "missing" });
      mount(godot, { clip: walkWithF5 });
      await expect(
        screen.findByRole("heading", { name: "Both files are missing" })
      ).resolves.toBeTruthy();
      expect(ledger().slice(0, 2)).toStrictEqual([
        `art/warden_walk.tres | ${e1} · walk 720 ms | Nothing | Missing`,
        `art/warden_walk.png | ${e1} · 7 cells | Nothing | Missing`,
      ]);
      expect(screen.queryByText("The edit is still there")).toBeNull();
    });
  });

  describe("the user's own check", () => {
    it("records what the user saw", async () => {
      const godot = delivered();
      mount(godot);
      await title("Delivered to Godot");
      press("Record my check");
      await title("Record my check");
      expect(document.activeElement?.textContent).toBe("Record my check");
      expect(blocked(button("Save my check"))).toBeTruthy();
      for (const row of ["Import", "Frame order", "Timing", "Foot line"]) {
        answerRow(row, "OK");
      }
      expect(screen.getByText("4 of 5 checked")).toBeTruthy();
      press("Save my check");
      await title("Checked in Godot");
      expect(ledger()).toStrictEqual([
        "Import | No errors | No errors | OK",
        "Frame order | 7 frames, no F5 | 7 frames, no F5 | OK",
        "Timing | F1 and F6 twice as long | F1 and F6 twice as long | OK",
        "Foot line | Feet on one line | Feet on one line | OK",
        "Trimmed edges | Margins kept | — | Not checked",
      ]);
    });

    it("edits the check and says what was wrong", async () => {
      const godot = delivered();
      godot.check(deliveryIds[0], {
        import: "ok",
        order: "ok",
        timing: "ok",
        footLine: "ok",
        trimmedEdges: "ok",
      });
      mount(godot);
      await title("Checked in Godot");
      press("Edit my check");
      await title("Record my check");
      answerRow("Timing", "Problem");
      press("Save my check");
      await title("Checked in Godot");
      expect(ledger()[2]).toBe(
        "Timing | F1 and F6 twice as long | Not as it should be | Problem"
      );
      expect(
        screen.getByText(
          /^Something was wrong in your Godot project: timing\./u
        )
      ).toBeTruthy();
      expect(screen.queryByText(/worked in your Godot project/u)).toBeNull();
    });

    it("keeps the answers when they can't be saved", async () => {
      const godot = delivered();
      mount(godot);
      await title("Delivered to Godot");
      press("Record my check");
      answerRow("Import", "Problem");
      godot.refuse("recordGodotCheck", "HISTORY_UNREADABLE");
      press("Save my check");
      await screen.findByText("Your check wasn’t saved");
      expect(screen.getByText("1 of 5 checked")).toBeTruthy();
      press("Cancel");
      await title("Delivered to Godot");
      expect(screen.queryByText("Your check wasn’t saved")).toBeNull();
    });
  });

  describe("the receipt's files", () => {
    it("shows them in the file manager and copies the path", async () => {
      const user = userEvent.setup();
      mount(delivered());
      await title("Delivered to Godot");
      await user.click(button(/^Show in/u));
      expect(showDelivery).toHaveBeenCalledWith({
        projectId: project.id,
        deliveryId: deliveryIds[0],
      });
      await user.click(button("Copy res:// path"));
      await expect(navigator.clipboard.readText()).resolves.toBe(
        "res://art/warden_walk.tres"
      );
      showDelivery.mockResolvedValue(false);
      await user.click(button(/^Show in/u));
      await expect(screen.findByText(/didn’t open$/u)).resolves.toBeTruthy();
    });
  });

  describe("the picture side", () => {
    let frames: FrameRequestCallback[] = [];
    let now = 0;
    const run = (ms: number) => {
      act(() => {
        for (const elapsed of [0, ms]) {
          now += elapsed;
          for (const step of frames.splice(0)) {
            step(now);
          }
        }
      });
    };
    beforeEach(() => {
      frames = [];
      vi.stubGlobal("requestAnimationFrame", (step: FrameRequestCallback) =>
        frames.push(step)
      );
      vi.stubGlobal("cancelAnimationFrame", () => {
        frames = [];
      });
    });

    it("plays the delivered frames with the kept durations", async () => {
      mount(edited(), { clip: walkWithF5 });
      await title("Deliver to Godot");
      fireEvent.click(screen.getByRole("tab", { name: "Playback" }));
      expect(screen.getByText("With the edited timing")).toBeTruthy();
      await expect(screen.findByText("0 / 960 ms")).resolves.toBeTruthy();
      press("Play");
      run(230);
      expect(playing()).toBe("Cell 0 · F1");
      run(20);
      expect(playing()).toBe("Cell 1 · F2");
      run(240);
      expect(playing()).toBe("Cell 4 · F5");
    });

    it("zooms the strips and changes their ground", async () => {
      const user = userEvent.setup();
      mount(fakeGodot());
      await title("Deliver to Godot");
      expect(level()).toBe("83%");
      await user.click(button("Actual pixels"));
      expect(level()).toBe("1×");
      await user.click(button("Zoom in"));
      expect(level()).toBe("2×");
      const cellsBox =
        strip("walk").querySelector<HTMLElement>("[data-ground]");
      expect(cellsBox?.style.width).toBe(`${96 * 2 * 7}px`);
      await user.click(screen.getByRole("radio", { name: "Light" }));
      expect(cellsBox?.dataset.ground).toBe("light");
    });
  });

  describe("the Godot project", () => {
    it.each([
      ["unset", { status: "unset" }],
      [
        "unavailable",
        {
          status: "unavailable",
          root: "/games/ormanci/game",
          reason: "GODOT_ROOT_MISSING",
        },
      ],
    ] as const)("asks for it first when it is %s", async (_, target) => {
      const godot = fakeGodot({ target });
      mount(godot);
      await screen.findByRole("heading", { level: 1 });
      expect(
        screen.queryByRole("button", { name: "Deliver 2 files" })
      ).toBeNull();
    });

    it("tries again when the files can't be checked", async () => {
      const godot = fakeGodot();
      godot.refuse("godotClip", "HISTORY_UNREADABLE");
      mount(godot);
      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toContain(
        godotClipErrors.HISTORY_UNREADABLE.message
      );
      godot.refuse("godotClip");
      press("Try again");
      await expect(
        screen.findByRole("button", { name: "Deliver 2 files" })
      ).resolves.toBeTruthy();
    });
  });

  it.each(Object.entries(godotClipErrors))(
    "says %s in words beside the files",
    async (code, { message }) => {
      const godot = delivered();
      godot.refuse("startGodotClip", code);
      mount(godot, { clip: walkWithF5 });
      await title("Deliver to Godot");
      press("Redeliver walk");
      await expect(screen.findByText(message)).resolves.toBeTruthy();
      expect(ledger()[0]).toBe(
        `art/warden_walk.png | ${e1} · 7 cells | R2 · 8 cells | Changes`
      );
    }
  );
});
