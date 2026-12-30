// @vitest-environment jsdom
import type { contract } from "@gameartcraft/contracts";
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

import { GodotClipSetDelivery } from "../src/renderer/features/exports/ui/godot/godot-clip-set-delivery";
import type { CoreQueryUtils } from "../src/renderer/ipc/client";
import {
  characterAssetId,
  directionSheet,
  fakeGodotSet,
  heldWalks,
  jumps,
  straightWalks,
  walkOf,
  walks,
} from "./godot-clip-set-fake";
import type { FakeGodotSet, FakeSetOptions } from "./godot-clip-set-fake";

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

const answer =
  <I, O>(run: (input: I) => O, wait?: () => Promise<unknown>) =>
  async (input: I) => {
    await wait?.();
    return run(input);
  };

function mount(
  godot: FakeGodotSet,
  {
    action = "Walk",
    step,
  }: { action?: string; step?: () => Promise<unknown> } = {}
) {
  const { handlers } = godot;
  const server = {
    clips: {
      spriteSheet: answer(({ revisionId }: { revisionId?: string }) =>
        directionSheet(godot.revisionOf(revisionId ?? ""))
      ),
    },
    exports: {
      godotTarget: answer(handlers.godotTarget),
      godotClipSet: answer(handlers.godotClipSet),
      startGodotClipSet: answer(handlers.startGodotClipSet),
      advanceGodotClipSet: answer(handlers.advanceGodotClipSet, step),
      returnGodotClipSet: answer(handlers.returnGodotClipSet),
      recordGodotClipSetCheck: answer(handlers.recordGodotClipSetCheck),
    },
  };
  const orpc: CoreQueryUtils = createTanstackQueryUtils(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- These screens call no other procedure.
    server as unknown as Client
  );
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <GodotClipSetDelivery
        orpc={orpc}
        project={project}
        place={{
          characterAssetId,
          characterName: "Warden",
          action,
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
const ledger = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) =>
      [...row.children].map(({ textContent }) => textContent).join(" | ")
    );
const openTab = async (name: string) => {
  await userEvent.click(screen.getByRole("tab", { name }));
};
const cards = () =>
  within(screen.getByRole("group", { name: "Directions" }))
    .queryAllByRole("button")
    .map((card) => card.getAttribute("aria-label"));
const pickedCards = () =>
  within(screen.getByRole("group", { name: "Directions" }))
    .queryAllByRole("button", { pressed: true })
    .map((card) => card.getAttribute("aria-label"));
const summary = () => screen.getAllByRole("status")[0]?.textContent;
const history = () =>
  within(screen.getByRole("region", { name: "Deliveries to this path" }))
    .getAllByRole("listitem")
    .map((item) => item.textContent);

const [e1, e2] = ["E-0E10", "E-0E12"] as const;

/** Eight walks are in Godot, and north-west is approved again. */
function changed(options: FakeSetOptions = {}) {
  const godot = fakeGodotSet({
    scenes: { names: ["forest_level.tscn"], complete: true },
    ...options,
  });
  godot.deliver();
  godot.approve(walkOf("nw", 2, 8));
  return godot;
}

/** Someone held F1 and F5 of north-west longer in Godot. */
function retimed() {
  const godot = changed();
  godot.retime("nw", { 1: 240, 5: 240 });
  return godot;
}

const jump = () => fakeGodotSet({ action: "Jump", clips: jumps });

describe("Godot direction set delivery", () => {
  beforeEach(() => {
    showDelivery.mockResolvedValue(true);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  describe("a first delivery", () => {
    it("lists all nine files before anything is written", async () => {
      const godot = fakeGodotSet();
      mount(godot);
      await title("Deliver to Godot");
      expect(summary()).toBe(
        "First delivery · 8 walks in one SpriteFrames · nothing written yet"
      );
      expect(ledger()).toStrictEqual([
        "art/warden/warden_walk.tres | Nothing | SpriteFrames · walk_n … walk_nw | New file",
        ...walks.map(
          ({ animation }) =>
            `art/warden/${animation}.png | Nothing | 672 × 96 · 7 cells | New file`
        ),
      ]);
      expect(cards()).toStrictEqual([
        "North-west, walk_nw, New",
        "North, walk_n, New",
        "North-east, walk_ne, New",
        "West, walk_w, New",
        "East, walk_e, New",
        "South-west, walk_sw, New",
        "South, walk_s, New",
        "South-east, walk_se, New",
      ]);
      expect(
        ["8 of 8 approved", "Nothing here yet · folder will be made"].map(
          (text) => screen.getByText(text).textContent
        )
      ).toHaveLength(2);
      expect(new Set(godot.calls)).toStrictEqual(new Set(["godotClipSet"]));
    });

    it("shows a walk that holds each drawing by its directions", async () => {
      mount(fakeGodotSet({ clips: heldWalks }));
      await title("Deliver to Godot");
      expect(
        screen.getAllByRole("tab").map((tab) => tab.textContent)
      ).toStrictEqual(["Directions", "Playback"]);
    });

    it("copies the line that plays a direction", async () => {
      const user = userEvent.setup();
      mount(fakeGodotSet());
      await title("Deliver to Godot");
      await user.click(button("Copy"));
      await screen.findByRole("button", { name: "Copied" });
      await expect(navigator.clipboard.readText()).resolves.toBe(
        '$AnimatedSprite2D.play("walk_nw")'
      );
    });

    it("writes the pictures first and ends on the receipt", async () => {
      const godot = fakeGodotSet();
      mount(godot);
      await title("Deliver to Godot");
      press("Deliver 9 files");
      await title("Delivered to Godot");
      expect(summary()).toMatch(/^9 files written and read back/u);
      expect(godot.started[0]?.facings).toHaveLength(8);
      expect(ledger().slice(0, 2)).toStrictEqual([
        "art/warden/warden_walk.tres | 8 walks | 8 names · all pictures found | Verified",
        "art/warden/walk_n.png | 672 × 96 · 7 cells | 672 × 96 · same pixels as R1 | Verified",
      ]);
      expect(history()[0]).toContain("8 walks · 9 files");
      press("Back to Warden Walks");
      expect(onBack).toHaveBeenCalledOnce();
    });

    it("says which directions are missing and delivers the approved ones", async () => {
      const godot = fakeGodotSet({ clips: walks.slice(0, 5) });
      mount(godot);
      await title("Deliver to Godot");
      expect(screen.getByText("5 of 8 approved")).toBeTruthy();
      expect(
        screen.getByText("walk_sw, walk_w and walk_nw are not approved")
      ).toBeTruthy();
      expect(
        screen.getByRole("group", { name: "West, walk_w, Not approved" })
      ).toBeTruthy();
      expect(cards()).toHaveLength(5);
      press("Deliver 6 files");
      await title("Delivered to Godot");
      expect(godot.started[0]?.facings).toStrictEqual([
        "n",
        "ne",
        "e",
        "se",
        "s",
      ]);
    });

    it("doesn't ask a four direction character for diagonals", async () => {
      mount(fakeGodotSet({ clips: straightWalks }));
      await title("Deliver to Godot");
      expect(screen.getByText("4 of 4 approved")).toBeTruthy();
      expect(screen.queryByText(/not approved/u)).toBeNull();
    });

    it("plays the direction of a card", async () => {
      mount(fakeGodotSet());
      await title("Deliver to Godot");
      press("South-west, walk_sw, New");
      await screen.findByRole("tab", { name: "Playback", selected: true });
      const choice = screen.getByRole("radiogroup", {
        name: "Direction on screen",
      });
      expect(
        within(choice)
          .getByRole("radio", { name: "walk_sw" })
          .getAttribute("aria-checked")
      ).toBe("true");
    });

    it("moves over the compass with the arrow keys", async () => {
      mount(fakeGodotSet());
      await title("Deliver to Godot");
      const west = button("West, walk_w, New");
      west.focus();
      fireEvent.keyDown(west, { key: "ArrowRight" });
      expect(document.activeElement).toBe(button("East, walk_e, New"));
    });
  });

  describe("a jump", () => {
    it("shows the cells over the ground and the kept lift", async () => {
      mount(jump(), { action: "Jump" });
      await title("Deliver to Godot");
      const path = screen.getByRole("figure", { name: "jump_e" });
      expect(
        within(path)
          .getAllByRole("listitem")
          .map((item) =>
            [...item.children].map((part) => part.textContent).join(" ")
          )
      ).toStrictEqual([
        "1 · F1 reused",
        "2 · F2 key pose 1",
        "3 · F3 key pose 2 18 px above the ground",
        "4 · F4 key pose 3",
        "5 · F1 reused",
      ]);
      expect(path.textContent).toMatch(
        /5 cells · 3 key poses \+ F1 used twice.*root −18 px/u
      );
      expect(
        screen.getByText(
          "The picture holds 4 poses. The animation plays 5 cells because F1 is used twice."
        )
      ).toBeTruthy();
      expect(screen.getByText(/the two lifts add up/u)).toBeTruthy();
      expect(ledger().slice(0, 2)).toStrictEqual([
        "art/warden/warden_jump.tres | Nothing | SpriteFrames · jump_n … jump_nw · 5 cells | New file",
        "art/warden/jump_n.png | Nothing | 256 × 64 · 4 poses | New file",
      ]);
    });

    it("gives the highest lift when the directions differ", async () => {
      const [north, ...others] = jumps;
      const low = {
        ...north,
        frames: north.frames.map((frame) => ({
          ...frame,
          rootOffset: Math.min(frame.rootOffset, 10),
        })),
      };
      mount(fakeGodotSet({ action: "Jump", clips: [low, ...others] }), {
        action: "Jump",
      });
      await title("Deliver to Godot");
      expect(
        screen.getByRole("region", { name: "Root offset is kept" }).textContent
      ).toContain("rises up to 18 px");
    });

    it("shows another direction", async () => {
      mount(jump(), { action: "Jump" });
      await title("Deliver to Godot");
      fireEvent.click(screen.getByRole("radio", { name: "jump_w" }));
      await expect(
        screen.findByRole("figure", { name: "jump_w" })
      ).resolves.toBeTruthy();
    });
  });

  describe("a later delivery", () => {
    it("renews only the direction that changed", async () => {
      mount(changed());
      await title("Deliver to Godot");
      expect(summary()).toBe(
        "Only walk_nw changes · 7 other walks stay as they are · nothing written yet"
      );
      expect(
        within(
          screen.getByRole("complementary", { name: "Delivery" })
        ).getByText("res://art/warden/")
      ).toBeTruthy();
      expect(ledger()).toStrictEqual([
        `art/warden/walk_nw.png | ${e1} · 7 cells | R2 · 8 cells | Changes`,
        `art/warden/warden_walk.tres | ${e1} · walk_nw 7 frames | R2 · walk_nw 8 frames | Changes`,
        `7 other walk PNGs | ${e1} · checked, unchanged | Not written | Left alone`,
        "1 scene names it | forest_level.tscn | Not written · same path | Left alone",
        "Code and binary scenes | Not read | Not read | Not seen",
      ]);
      expect(
        screen.getByText("2 replaced · 7 left alone · 0 deleted")
      ).toBeTruthy();
      expect(screen.getByRole("figure", { name: "On disk now" })).toBeTruthy();
    });

    it("gives a receipt for the direction alone", async () => {
      const godot = changed();
      mount(godot);
      await title("Deliver to Godot");
      press("Redeliver walk_nw");
      await title("Delivered to Godot");
      expect(godot.started[0]?.facings).toStrictEqual(["nw"]);
      expect(ledger()).toStrictEqual([
        "art/warden/walk_nw.png | 768 × 96 · 8 cells | 768 × 96 · same pixels as R2 | Verified",
        "art/warden/warden_walk.tres | walk_nw 8 frames | 8 names · all pictures found | Verified",
        `7 other walk PNGs | Not written | Same as ${e1} | Left alone`,
        "1 scene names it | Not written | forest_level.tscn · same path | Left alone",
        "Code and binary scenes | Not read | Not read | Not seen",
      ]);
      expect(
        screen.getByText(
          `${e1} stays as a record. Its walk_nw is no longer on disk.`
        )
      ).toBeTruthy();
      expect(history()[0]).toContain("walk_nw · 2 files");
      expect(button("Back to Warden Walk NW")).toBeTruthy();
    });

    it("lets the user pick the directions", async () => {
      const godot = changed();
      godot.approve(walkOf("n", 2, 8));
      mount(godot);
      await title("Deliver to Godot");
      expect(button("Redeliver walk_n and walk_nw")).toBeTruthy();
      await openTab("Directions");
      expect(pickedCards()).toStrictEqual([
        "North-west, walk_nw, Changes",
        "North, walk_n, Changes",
      ]);
      press("North, walk_n, Changes");
      await screen.findByRole("button", { name: "North, walk_n, Still old" });
      expect(screen.getByText("walk_n has a newer approval")).toBeTruthy();
      press("Redeliver walk_nw");
      await title("Delivered to Godot");
      expect(godot.started[0]?.facings).toStrictEqual(["nw"]);
      // The receipt still tells about the one that was left out.
      expect(screen.getByText("walk_n has a newer approval")).toBeTruthy();
      press("Deliver walk_n");
      await screen.findByRole("button", { name: "Redeliver walk_n" });
    });

    it("can't deliver when nothing is picked", async () => {
      mount(changed());
      await title("Deliver to Godot");
      await openTab("Directions");
      press("North-west, walk_nw, Changes");
      await screen.findByText("No direction is picked");
      expect(blocked(button("Redeliver"))).toBeTruthy();
    });

    it("adds a direction that wasn't approved before", async () => {
      const godot = fakeGodotSet({ clips: walks.slice(0, 7) });
      godot.deliver();
      godot.approve(walkOf("nw"));
      mount(godot);
      await title("Deliver to Godot");
      expect(ledger()[0]).toBe(
        "art/warden/walk_nw.png | Nothing | R1 · 7 cells | New file"
      );
      expect(screen.getByText("walk_nw is not in Godot yet.")).toBeTruthy();
      press("Redeliver walk_nw");
      await title("Delivered to Godot");
      expect(ledger()[1]).toBe(
        "art/warden/warden_walk.tres | walk_nw 7 frames | 8 names · all pictures found | Verified"
      );
    });

    it("shows the receipt again on the next visit", async () => {
      const godot = changed();
      godot.deliver();
      mount(godot);
      await title("Delivered to Godot");
      expect(
        screen.getByRole("heading", { level: 2, name: `${e2} delivered` })
      ).toBeTruthy();
    });
  });

  describe("an edit in Godot", () => {
    it("asks which timing stays, and keeps the one from Godot", async () => {
      const godot = retimed();
      mount(godot);
      await title("Deliver to Godot");
      expect(ledger().slice(0, 3)).toStrictEqual([
        `art/warden/warden_walk.tres | ${e1} · walk_nw 720 ms | walk_nw 880 ms · 8 names | Edited`,
        `art/warden/walk_nw.png | ${e1} · 7 cells | Same as ${e1} | Same`,
        `7 other walk PNGs | ${e1} | Same as ${e1} | Same`,
      ]);
      await screen.findByText("Keep the edited timing · 960 ms");
      expect(screen.getByText("Use our timing · 800 ms")).toBeTruthy();
      press("Deliver, keep edited timing");
      await title("Delivered to Godot");
      expect(godot.started[0]?.timing).toBe("godot");
      expect(screen.getByText("Kept from Godot")).toBeTruthy();
    });

    it("can go back to our timing", async () => {
      const godot = retimed();
      mount(godot);
      await title("Deliver to Godot");
      press("Deliver with our timing");
      await title("Delivered to Godot");
      expect(godot.started[0]?.timing).toBe("clip");
    });

    it("leaves the timing of a direction that isn't picked", async () => {
      const godot = changed();
      godot.retime("e", { 1: 240 });
      mount(godot);
      await title("Deliver to Godot");
      expect(screen.getByText("walk_e keeps its edited timing.")).toBeTruthy();
      expect(button("Redeliver walk_nw")).toBeTruthy();
    });

    it("doesn't replace another edit unless the user says so", async () => {
      const godot = changed();
      godot.rework("e");
      mount(godot);
      await title("Deliver to Godot");
      expect(blocked(button("Redeliver walk_nw"))).toBeTruthy();
      expect(screen.getByText("walk_e was edited in Godot")).toBeTruthy();
      press("Also replace walk_e");
      await waitFor(() => {
        expect(blocked(button("Redeliver walk_e and walk_nw"))).toBeFalsy();
      });
      press("Redeliver walk_e and walk_nw");
      await title("Delivered to Godot");
      expect(new Set(godot.started[0]?.facings)).toStrictEqual(
        new Set(["e", "nw"])
      );
    });

    it("carries an edit it can read over", async () => {
      const godot = changed();
      godot.rework("s", { kept: true });
      mount(godot);
      await title("Deliver to Godot");
      expect(screen.getByText("walk_s keeps its edit.")).toBeTruthy();
      expect(
        screen.getByText(/can’t show the edit here. It stays as it is/u)
      ).toBeTruthy();
      press("Redeliver walk_nw");
      await title("Delivered to Godot");
      expect(godot.started[0]?.facings).toStrictEqual(["nw"]);
    });

    it("leaves a deleted animation deleted", async () => {
      const godot = changed();
      godot.remove("w");
      godot.approve(walkOf("w", 2, 8));
      mount(godot);
      await title("Deliver to Godot");
      expect(screen.getByText("walk_w is gone from the file")).toBeTruthy();
      expect(ledger()[0]).toBe(
        `art/warden/warden_walk.tres | ${e1} · 8 names | 7 names · walk_w is gone | Edited`
      );
      await openTab("Directions");
      expect(pickedCards()).toStrictEqual(["North-west, walk_nw, Changes"]);
      expect(cards()).toContain("West, walk_w, Deleted");
      press("Redeliver walk_nw");
      await title("Delivered to Godot");
      expect(godot.started[0]?.facings).toStrictEqual(["nw"]);
    });

    it("remembers a deleted animation and brings it back on request", async () => {
      const godot = changed();
      godot.remove("w");
      godot.deliver();
      godot.approve(walkOf("w", 2, 8));
      mount(godot);
      await title("Delivered to Godot");
      expect(screen.queryByText(/newer approval/u)).toBeNull();
      // The receipt has the way back as well.
      press("Bring walk_w back");
      await screen.findByRole("button", { name: "Redeliver walk_w" });

      cleanup();
      godot.approve(walkOf("nw", 3, 8));
      mount(godot);
      await screen.findByRole("button", { name: "Redeliver walk_nw" });
      expect(screen.getByText("walk_w is gone from the file")).toBeTruthy();
      press("Bring walk_w back");
      await waitFor(() => {
        expect(blocked(button("Redeliver walk_w and walk_nw"))).toBeFalsy();
      });
    });

    it("opens when a deleted animation is all that changed", async () => {
      const godot = fakeGodotSet();
      godot.deliver();
      godot.remove("w");
      mount(godot);
      await title("Deliver to Godot");
      expect(screen.getByText("walk_w is gone from the file")).toBeTruthy();
      expect(blocked(button("Redeliver"))).toBeTruthy();
    });

    it("keeps the picker when every animation is gone and none is picked", async () => {
      const godot = fakeGodotSet({ clips: walks.slice(0, 1) });
      godot.deliver();
      godot.remove("n");
      mount(godot);
      await title("Deliver to Godot");
      press("Bring walk_n back");
      await screen.findByRole("button", { name: "Redeliver walk_n" });
      await openTab("Directions");
      press(/^North, walk_n/u);
      await screen.findByText("No direction is picked");
      expect(blocked(button("Redeliver"))).toBeTruthy();
      expect(cards()).toContain("North, walk_n, Deleted");
    });

    it("says when a picture it leaves alone was changed", async () => {
      const godot = changed();
      godot.edit("walk_s.png", "edited");
      mount(godot);
      await title("Deliver to Godot");
      expect(
        screen.getByRole("heading", {
          level: 2,
          name: "walk_s.png was edited",
        })
      ).toBeTruthy();
      press("Redeliver walk_nw");
      await title("Delivered to Godot");
      expect(ledger()[2]).toBe(
        "7 other walk PNGs | Not written | Changed outside this app | Left alone"
      );
    });

    it("brings a missing picture back", async () => {
      const godot = fakeGodotSet();
      godot.deliver();
      godot.edit("walk_s.png", "missing");
      mount(godot);
      await title("Deliver to Godot");
      expect(
        screen.getByRole("heading", { level: 2, name: "walk_s.png is missing" })
      ).toBeTruthy();
      press("Redeliver walk_s");
      await title("Delivered to Godot");
      expect(godot.started[0]?.facings).toStrictEqual(["s"]);
    });
  });

  describe("on its way", () => {
    it("stops between two files and puts the old one back", async () => {
      const godot = changed();
      const held = Promise.withResolvers<null>();
      mount(godot, { step: async () => await held.promise });
      await title("Deliver to Godot");
      press("Redeliver walk_nw");
      await title("Delivering to Godot");
      expect(ledger().slice(0, 3)).toStrictEqual([
        "art/warden/walk_nw.png | 768 × 96 · 8 cells | Reading… | Checking",
        "art/warden/warden_walk.tres | walk_nw 8 frames | Not written yet | Waiting",
        "7 other walk PNGs | Not written | Not read | Left alone",
      ]);
      press("Stop delivery");
      await act(async () => {
        held.resolve(null);
        await held.promise;
      });
      await title("Delivery stopped");
      expect(ledger().slice(0, 3)).toStrictEqual([
        `art/warden/walk_nw.png | ${e1} · 672 × 96 · 7 cells | ${e1} · 672 × 96 · 7 cells | Put back`,
        `art/warden/warden_walk.tres | ${e1} · walk_nw 7 frames | ${e1} · walk_nw 7 frames | Left alone`,
        `7 other walk PNGs | ${e1} | Same as ${e1} | Left alone`,
      ]);
      expect(screen.getByText(`0 new · 9 same as ${e1}`)).toBeTruthy();
      press("Deliver again");
      await title("Delivered to Godot");
    });

    it("finishes a delivery that failed on its last file", async () => {
      const godot = changed();
      godot.failWrite(godot.resourceName, "READ_BACK_FAILED");
      mount(godot);
      await title("Deliver to Godot");
      press("Redeliver walk_nw");
      await title("Delivery not finished");
      expect(
        screen.getByText("1 new · 1 still old · 7 left alone")
      ).toBeTruthy();
      expect(ledger().slice(0, 2)).toStrictEqual([
        `art/warden/warden_walk.tres | ${e2} · walk_nw 8 frames | ${e1} · walk_nw 7 frames | Still old`,
        `art/warden/walk_nw.png | ${e2} · 768 × 96 · 8 cells | ${e2} · 768 × 96 · 8 cells | New`,
      ]);
      godot.failWrite(godot.resourceName);
      press("Finish: write warden_walk.tres");
      await title("Delivered to Godot");
    });

    it("tells where each direction of a first delivery stands", async () => {
      const godot = fakeGodotSet();
      godot.deliver(null, 3);
      mount(godot);
      await title("Delivery not finished");
      expect(summary()).toMatch(/^3 of 9 files are new/u);
      expect(
        screen.getByRole("group", { name: "East, walk_e, New" })
      ).toBeTruthy();
      expect(
        screen.getByRole("group", { name: "West, walk_w, Not written" })
      ).toBeTruthy();
      press("Go back");
      await title("Delivery stopped");
      expect(ledger().slice(0, 4)).toStrictEqual([
        "art/warden/walk_n.png | Nothing | Nothing | Removed",
        "art/warden/walk_ne.png | Nothing | Nothing | Removed",
        "art/warden/walk_e.png | Nothing | Nothing | Removed",
        "art/warden/walk_se.png | Nothing | Nothing | Left alone",
      ]);
      press("Deliver again");
      await title("Delivered to Godot");
    });

    it("tells why the core turned the start down", async () => {
      const godot = changed();
      godot.refuse("startGodotClipSet", "DELIVERY_CHANGED");
      mount(godot);
      await title("Deliver to Godot");
      press("Redeliver walk_nw");
      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toContain("The delivery didn’t start");
      expect(button("Redeliver walk_nw")).toBeTruthy();
    });
  });

  it("records what the user saw", async () => {
    const godot = changed();
    godot.deliver();
    mount(godot);
    await title("Delivered to Godot");
    press("Record my check");
    await title("Record my check");
    for (const name of ["Import", "Frame order", "Timing"]) {
      fireEvent.click(
        within(screen.getByRole("radiogroup", { name })).getByRole("radio", {
          name: "OK",
        })
      );
    }
    press("Save my check");
    await title("Checked in Godot");
    expect(ledger()[1]).toBe("Frame order | 8 frames | 8 frames | OK");
    expect(screen.getByText("3 of 5 checked")).toBeTruthy();
  });

  it("says when the files can't be read", async () => {
    const godot = changed();
    godot.refuse("godotClipSet", "HISTORY_UNREADABLE");
    mount(godot);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(
      "We can’t see what is in the Godot project"
    );
    godot.refuse("godotClipSet");
    press("Try again");
    await title("Deliver to Godot");
  });
});
