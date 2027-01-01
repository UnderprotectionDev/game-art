// @vitest-environment jsdom
import type { ClipAction, contract } from "@gameartcraft/contracts";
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
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ClipSurface } from "../src/renderer/features/animations/ui/clip-editor/clip-surface";
import type { ClipView } from "../src/renderer/features/animations/ui/clip-editor/clip-surface";
import {
  DraftBoundary,
  createDraftBoundary,
} from "../src/renderer/features/editor/ui/workspace/draft-guard";
import { approvePaperEdit, clipIds, paperClip } from "./clip-editor-fake";
import type { FakeClip, FakeClipOptions } from "./clip-editor-fake";

type Clips = ContractRouterClient<typeof contract>["clips"];

const project = {
  id: "77777777-7777-4777-8777-777777777777",
  generationRecords: [],
};
const movedPivot = {
  type: "setPivot",
  frame: 2,
  pivot: { x: 47, y: 90 },
} as const satisfies ClipAction;

/** Paper's Walk: R2 without F5, and F2's pivot moved since. */
function paperSheet(options: Partial<FakeClipOptions> = {}) {
  const clip = approvePaperEdit(paperClip(options));
  clip.prepare(movedPivot);
  return clip;
}

function mount(
  clip: FakeClip,
  { sheet = true, ...client }: Partial<Clips> & { sheet?: boolean } = {}
) {
  const onBack = vi.fn<() => void>();
  const server: { clips: Clips } = {
    clips: {
      open: async () => await Promise.resolve(clip.open()),
      list: async () => await Promise.resolve({ clips: [], damaged: 0 }),
      edit: async (input) => await Promise.resolve(clip.edit(input)),
      approve: async (input) => await Promise.resolve(clip.approve(input)),
      // oxlint-disable-next-line require-await -- A refusal has to reject, not throw.
      spriteSheet: async (input) => clip.spriteSheet(input),
      ...client,
    },
  };
  const { clips } = createTanstackQueryUtils(server);
  function Host() {
    const [view, setView] = useState<ClipView>({
      target: clip.document().target,
      sheet,
      from: "library",
      browseVersion: 0,
    });
    return (
      <>
        <button
          type="button"
          onClick={() => {
            const { target } = clip.document();
            setView({ target, sheet: true, from: "jobs", browseVersion: 0 });
          }}
        >
          Sheet from Jobs
        </button>
        <ClipSurface
          {...{ clips, project, view, onBack }}
          hidden={false}
          onView={setView}
          onShowInLibrary={vi.fn<() => void>()}
          renderGodot={({ names, revision, onBack: back }) => (
            <button type="button" onClick={back}>
              Delivery of {names.clip} R{revision.number}
            </button>
          )}
        />
      </>
    );
  }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DraftBoundary value={createDraftBoundary()}>
        <Host />
      </DraftBoundary>
    </QueryClientProvider>
  );
  return { onBack };
}

async function openSheet(clip = paperSheet()) {
  const mounted = mount(clip);
  await screen.findByRole("heading", { name: "The PNG" });
  return { clip, ...mounted };
}

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const press = (name: string | RegExp) => {
  fireEvent.click(button(name));
};
const key = (name: string, code = name, target: Element = document.body) => {
  fireEvent.keyDown(target, { key: name, code });
};
const surface = () => screen.getByRole("region", { name: "Sprite sheet" });
const level = () =>
  screen.getByRole("status", { name: "Zoom level" }).textContent;
const shown = () =>
  within(screen.getByRole("region", { name: "Playing cell" })).getByRole(
    "heading"
  ).textContent;
const position = () =>
  screen.getByRole("status", { name: "Position" }).textContent;
/** The value beside a fact's name. */
const fact = (name: string) =>
  screen.getByText(name, { selector: "dt" }).nextElementSibling?.textContent;
const blocked = (element: HTMLElement) =>
  element.getAttribute("aria-disabled") === "true" ||
  element.hasAttribute("disabled");
const cellNames = () =>
  screen
    .getAllByRole("button", { name: /^Cell \d/u })
    .map((cell) => cell.getAttribute("aria-label"));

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

describe("Sprite sheet", () => {
  beforeEach(() => {
    frames = [];
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe("opening and leaving", () => {
    it("opens from Make sheet and hands the focus back", async () => {
      mount(approvePaperEdit(paperClip()), { sheet: false });
      fireEvent.click(
        await screen.findByRole("button", { name: "Make sheet" })
      );
      await screen.findByRole("heading", { name: "The PNG" });
      expect(document.activeElement?.tagName).toBe("H1");
      expect(surface().contains(document.activeElement)).toBeTruthy();
      press("Back to clip");
      expect(document.activeElement).toBe(button("Make sheet"));
    });

    it("leaves for the Library from the breadcrumb", async () => {
      const { onBack } = await openSheet();
      press("‹ Library");
      expect(onBack).toHaveBeenCalledOnce();
    });

    it("asks before it leaves an edit that isn't saved", async () => {
      const clip = paperSheet();
      clip.failWrites("DISK_FULL");
      clip.prepare({ type: "setDuration", frame: 2, durationMs: 160 });
      const { onBack } = mount(clip);
      await screen.findByRole("region", { name: "Sprite sheet" });
      press("‹ Library");
      await screen.findByRole("alertdialog", {
        name: "Leave without your last change?",
      });
      expect(onBack).not.toHaveBeenCalled();
    });

    it("packs the new Revision after another approval", async () => {
      const clip = approvePaperEdit(paperClip());
      mount(clip, { sheet: false });
      const make = { name: "Make sheet" };
      fireEvent.click(await screen.findByRole("button", make));
      await screen.findByText("Sprite sheet from R2");
      press("Back to clip");
      press("3× 240");
      fireEvent.click(
        await screen.findByRole("button", { name: /^Approve as/u })
      );
      fireEvent.click(
        await screen.findByRole("button", { name: "Approve new Revision" })
      );
      fireEvent.click(await screen.findByRole("button", make));
      await screen.findByText("Sprite sheet from R3");
      await expect(screen.findByText("0 / 800 ms")).resolves.toBeTruthy();
    });
  });

  describe("cells", () => {
    it("shows every visible frame in order and marks the hidden one", async () => {
      await openSheet();
      expect(cellNames()).toStrictEqual([
        "Cell 0, F1",
        "Cell 1, F2",
        "Cell 2, F3",
        "Cell 3, F4",
        "Cell 4, F6",
        "Cell 5, F7",
        "Cell 6, F8",
      ]);
      expect(screen.getByTitle("F5 hidden, no cell")).toBeTruthy();
      expect(screen.getByText("F5 has no cell")).toBeTruthy();
      expect(
        screen.getByText("It is hidden in R2, so F6 follows F4.")
      ).toBeTruthy();
      expect(screen.getByText("All 7 cells, stacked")).toBeTruthy();
    });

    it("puts a picked cell on the stage", async () => {
      await openSheet();
      press("Cell 4, F6");
      expect(shown()).toBe("Cell 4 · F6");
      expect(screen.getByText("x 384–479 · stays 160 ms")).toBeTruthy();
      expect(position()).toBe("400 / 720 ms");
      expect(button("Cell 4, F6").getAttribute("aria-current")).toBe("true");
    });

    it("steps around both ends with the buttons and the arrows", async () => {
      await openSheet();
      press("Previous cell");
      expect(shown()).toBe("Cell 6 · F8");
      press("Next cell");
      expect(shown()).toBe("Cell 0 · F1");
      key("ArrowRight");
      expect(shown()).toBe("Cell 1 · F2");
      key("ArrowLeft");
      expect(shown()).toBe("Cell 0 · F1");
    });

    it("takes the focus along the strip with the arrows", async () => {
      await openSheet();
      button("Cell 0, F1").focus();
      key("ArrowRight", "ArrowRight", button("Cell 0, F1"));
      expect(document.activeElement).toBe(button("Cell 1, F2"));
    });

    it("draws from the PNG only", async () => {
      await openSheet();
      const sources = [...surface().querySelectorAll("img")].map(
        ({ src }) => src
      );
      expect(sources).toStrictEqual(["data:image/png;base64,sheet"]);
    });
  });

  describe("playback", () => {
    beforeEach(holdClock);

    it("holds each cell for its own time and starts over", async () => {
      await openSheet();
      key(" ", "Space");
      run(150);
      expect(shown()).toBe("Cell 0 · F1");
      run(20);
      expect(shown()).toBe("Cell 1 · F2");
      // F6 starts at 400, right after F4.
      run(240);
      expect(shown()).toBe("Cell 4 · F6");
      run(330);
      expect(shown()).toBe("Cell 0 · F1");
      key(" ", "Space");
      expect(button("Play")).toBeTruthy();
    });

    it("rests on the last cell of a clip that plays once", async () => {
      const clip = paperClip();
      clip.prepare({ type: "setPlays", plays: "once" });
      await openSheet(approvePaperEdit(clip));
      press("Play");
      expect(button("Pause")).toBeTruthy();
      run(900);
      expect(shown()).toBe("Cell 6 · F8");
      expect(position()).toBe("720 / 720 ms");
      press("Play");
      expect(shown()).toBe("Cell 0 · F1");
    });

    it("plays with Space from the cell that was just picked", async () => {
      await openSheet();
      press("Cell 2, F3");
      key(" ", "Space", button("Cell 2, F3"));
      expect(button("Pause")).toBeTruthy();
    });
  });

  describe("true size", () => {
    it("shows the PNG on four grounds and nothing to play", async () => {
      await openSheet();
      key("1");
      expect(
        screen.getByRole("heading", { name: "The PNG, true size" })
      ).toBeTruthy();
      const pictures = screen.getAllByRole<HTMLImageElement>("img");
      expect(pictures).toHaveLength(4);
      for (const { src, style } of pictures) {
        expect(src).toBe("data:image/png;base64,sheet");
        expect(style.width).toBe("672px");
      }
      expect(screen.queryByRole("radiogroup")).toBeNull();
      expect(screen.queryByRole("button", { name: "Play" })).toBeNull();
      key("0");
      expect(button("Play")).toBeTruthy();
    });

    it("comes back to the cell and one zoom step on", async () => {
      await openSheet();
      press("Cell 2, F3");
      press("Zoom in");
      expect(level()).toBe("2×");
      press("Actual pixels");
      expect(level()).toBe("2×");
      press("Zoom in");
      expect(level()).toBe("3×");
      expect(shown()).toBe("Cell 2 · F3");
    });
  });

  it("names the only cell when frames on both sides of it are hidden", async () => {
    const clip = paperSheet();
    mount(clip, {
      // oxlint-disable-next-line require-await -- The client answers with a promise.
      spriteSheet: async (input) => {
        const sheet = clip.spriteSheet(input);
        const only = sheet.track.frames.map((frame) => ({
          ...frame,
          hidden: frame.id !== 3,
        }));
        return { ...sheet, track: { ...sheet.track, frames: only } };
      },
    });
    await expect(
      screen.findByText("They are hidden in R2, so F3 is the only cell.")
    ).resolves.toBeTruthy();
  });

  it("says where the ground line is when it lies outside the cell", async () => {
    const clip = paperSheet();
    mount(clip, {
      // oxlint-disable-next-line require-await -- The client answers with a promise.
      spriteSheet: async (input) => {
        const sheet = clip.spriteSheet(input);
        return {
          ...sheet,
          track: { ...sheet.track, root: { x: 48, y: 256 } },
        };
      },
    });
    await expect(
      screen.findByText("ground line, 160 px below the cell")
    ).resolves.toBeTruthy();
    expect(surface().querySelector(".sheet-ground-line")).toBeNull();
    expect(surface().querySelector(".sheet-pivot")).toBeNull();
  });

  it("shows no line for feet in an effect", async () => {
    const clip = paperSheet();
    mount(clip, {
      // oxlint-disable-next-line require-await -- The client answers with a promise.
      spriteSheet: async (input) => ({
        ...clip.spriteSheet(input),
        referenceRevisionId: undefined,
      }),
    });
    await screen.findByRole("heading", { name: "The PNG" });
    expect(surface().textContent).not.toContain("ground line");
    expect(surface().querySelector(".sheet-ground-line")).toBeNull();
    expect(surface().querySelectorAll(".sheet-pivot")).toHaveLength(2);
  });

  it("keeps the ground line on the pivot when a jump makes the cells taller", async () => {
    const clip = paperSheet();
    mount(clip, {
      // oxlint-disable-next-line require-await -- The client answers with a promise.
      spriteSheet: async (input) => {
        const sheet = clip.spriteSheet(input);
        // 14 rows above the picture: the ground line moves down with them.
        const track = {
          ...sheet.track,
          canvas: { width: 96, height: 110 },
          root: { x: 48, y: 104 },
        };
        return { ...sheet, track, height: 110 };
      },
    });
    await screen.findByRole("heading", { name: "The PNG" });
    const lines = surface().querySelectorAll<HTMLElement>(".sheet-ground-line");
    expect(lines).toHaveLength(2);
    for (const line of lines) {
      expect(Number(line.style.top.replace("%", ""))).toBeCloseTo(
        (104 / 110) * 100
      );
    }
  });

  it("changes the ground behind the cell", async () => {
    const user = userEvent.setup();
    await openSheet();
    const grounds = screen.getByRole("radiogroup", { name: "Preview ground" });
    expect(
      within(grounds)
        .getAllByRole("radio")
        .map((radio) => radio.getAttribute("aria-label"))
    ).toStrictEqual(["Checker", "Dark", "Light", "Grass"]);
    await user.click(within(grounds).getByRole("radio", { name: "Light" }));
    expect(
      within(grounds)
        .getByRole("radio", { name: "Light" })
        .getAttribute("aria-checked")
    ).toBe("true");
    await user.keyboard("{ArrowRight}");
    expect(shown()).toBe("Cell 0 · F1");
  });

  describe("details", () => {
    it("states what is in the sheet and in the file", async () => {
      await openSheet();
      expect(
        Object.fromEntries(
          [
            "Cells",
            "Order",
            "Left out",
            "Pivot",
            "Name",
            "Size",
            "Colours",
            "Edges",
          ].map((name) => [name, fact(name)])
        )
      ).toStrictEqual({
        Cells: "7 × 96×96 px",
        Order: "F1–F4, F6–F8",
        "Left out": "F5, hidden",
        Pivot: "48, 90 in each",
        Name: "warden_walk.png",
        Size: "672 × 96 px",
        Colours: "28, RGBA",
        Edges: "fully clear or solid",
      });
      expect(screen.getByText("warden_walk.png").title).toBe(
        `sprite-sheets/${clipIds.assetId}.${clipIds.secondRevisionId}/warden_walk.png`
      );
    });

    it("goes on to Godot with the Revision it shows, and comes back", async () => {
      const user = userEvent.setup();
      await openSheet();
      await user.click(screen.getByRole("combobox", { name: "Revision" }));
      await user.click(await screen.findByRole("option", { name: /\/R1$/u }));
      await screen.findByText("Sprite sheet from R1");
      await user.click(
        await screen.findByRole("button", { name: "Continue to Godot…" })
      );
      expect(screen.queryByRole("region", { name: "Sprite sheet" })).toBeNull();
      await user.click(button("Delivery of Walk R1"));
      expect(document.activeElement?.tagName).toBe("H1");
      expect(surface().contains(document.activeElement)).toBeTruthy();
      expect(screen.getByText("Sprite sheet from R1")).toBeTruthy();
    });

    it("shows the sheet, not its open delivery, when it is opened again", async () => {
      const user = userEvent.setup();
      await openSheet();
      await user.click(button("Continue to Godot…"));
      expect(button("Delivery of Walk R2")).toBeTruthy();
      await user.click(button("Sheet from Jobs"));
      expect(surface()).toBeTruthy();
    });

    it("says so when no frame is hidden and nothing changed since", async () => {
      await openSheet(paperClip());
      expect(fact("Left out")).toBe("none");
      expect(screen.getByText("Every frame has a cell")).toBeTruthy();
      expect(screen.queryByText("NOT IN THIS SHEET")).toBeNull();
    });

    it("says when some pixels are partly clear", async () => {
      const clip = paperSheet();
      mount(clip, {
        spriteSheet: async (input) =>
          await Promise.resolve({
            ...clip.spriteSheet(input),
            hardEdges: false,
          }),
      });
      await expect(
        screen.findByText("some pixels are partly clear")
      ).resolves.toBeTruthy();
    });

    it("names the change that isn't in the sheet and opens its frame", async () => {
      await openSheet();
      const pending = within(
        screen.getByRole("region", { name: "Not in this sheet" })
      );
      expect(pending.getByText("Working edit · 1 change")).toBeTruthy();
      expect(
        pending.getByText(
          "F2 pivot moved after R2. Approve it as R3 to get a sheet with it."
        )
      ).toBeTruthy();
      press("Open F2 in the clip →");
      expect(
        screen
          .getByRole("option", { name: /^F2,/u })
          .getAttribute("aria-selected")
      ).toBe("true");
    });

    it("counts further changes and offers the first frame that is left", async () => {
      const clip = approvePaperEdit(paperClip());
      clip.prepare(
        { type: "delete", frame: 1 },
        { type: "setDuration", frame: 3, durationMs: 90 },
        { type: "setHidden", frame: 4, hidden: true },
        { type: "setPlays", plays: "once" }
      );
      await openSheet(clip);
      expect(screen.getByText("Working edit · 4 changes")).toBeTruthy();
      expect(
        screen.getByText(
          "F3 time changed, F4 hidden, F1 deleted and 1 more after R2. Approve them as R3 to get a sheet with them."
        )
      ).toBeTruthy();
      expect(button("Open F3 in the clip →")).toBeTruthy();
    });

    it("packs an older Revision on request", async () => {
      const user = userEvent.setup();
      const { clip } = await openSheet();
      const select = screen.getByRole("combobox", { name: "Revision" });
      expect(select.textContent).toContain("/R2 active");
      await user.click(select);
      const options = await screen.findAllByRole("option");
      expect(options.map(({ textContent }) => textContent)).toStrictEqual([
        expect.stringMatching(/\/R2 active$/u),
        expect.stringMatching(/\/R1$/u),
      ]);
      await user.click(screen.getByRole("option", { name: /\/R1$/u }));
      await screen.findByText("Sprite sheet from R1");
      await screen.findByText("8 × 96×96 px");
      expect(clip.sheets.at(-1)?.revisionId).toBe(clipIds.revisionId);
      expect(
        screen.getByText(/moved after R2\. Approve it as R3/u)
      ).toBeTruthy();
    });
  });

  describe("failures", () => {
    it("says the disk is full, and shows the sheet once it is written", async () => {
      const clip = paperSheet();
      clip.failWrites("DISK_FULL");
      mount(clip);
      await screen.findByRole("heading", {
        name: "The PNG couldn’t be written",
      });
      expect(screen.getByRole("alert").textContent).toContain(
        "The disk is full. Free up some space, then try again. R2 and your working edit are unchanged."
      );
      expect(fact("PNG")).toBe("not prepared yet");
      expect(blocked(button(/^Continue to Godot…/u))).toBeTruthy();
      expect(screen.queryByRole("heading", { name: "The PNG" })).toBeNull();
      clip.failWrites();
      press("Try again");
      await screen.findByRole("heading", { name: "The PNG" });
      expect(fact("Name")).toBe("warden_walk.png");
      await waitFor(() => {
        expect(document.activeElement?.tagName).toBe("H1");
      });
    });

    it("says the folder can't be written, without an edit to mention", async () => {
      const clip = approvePaperEdit(paperClip());
      clip.failWrites("WRITE_FAILED");
      mount(clip);
      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toContain(
        "Check that the sprite sheet folder is writable and the PNG isn’t locked, then try again. R2 is unchanged."
      );
    });

    it("copies the reason and IDs, and nothing of the image", async () => {
      const user = userEvent.setup();
      const clip = paperSheet();
      clip.failWrites("DISK_FULL");
      mount(clip);
      await user.click(
        await screen.findByRole("button", { name: "Copy details" })
      );
      await screen.findByRole("button", { name: "Details copied" });
      await expect(navigator.clipboard.readText()).resolves.toBe(
        [
          "Sprite sheet · DISK_FULL",
          `Project ${project.id}`,
          `Clip ${clipIds.assetId}`,
          `Revision ${clipIds.secondRevisionId}`,
          "PNG 672 × 96 px",
        ].join("\n")
      );
    });

    it("replaces a write failure when retry finds an unreadable clip", async () => {
      const clip = paperSheet();
      clip.failWrites("DISK_FULL");
      let unreadable = false;
      mount(clip, {
        spriteSheet: async (input) =>
          await (unreadable
            ? Promise.reject(new ORPCError("CLIP_UNAVAILABLE"))
            : Promise.resolve(clip.spriteSheet(input))),
      });
      const writeFailure = await screen.findByRole("alert");
      expect(writeFailure.textContent).toContain("The disk is full.");
      unreadable = true;
      press("Try again");
      await screen.findByRole("heading", { name: "This sheet can’t be made" });
      expect(screen.getByRole("alert").textContent).toContain(
        "This clip can't be read."
      );
    });

    it("offers another try when the sheet can't be read", async () => {
      const clip = paperSheet();
      let broken = true;
      mount(clip, {
        spriteSheet: async (input) =>
          await (broken
            ? Promise.reject(new ORPCError("CLIP_UNAVAILABLE"))
            : Promise.resolve(clip.spriteSheet(input))),
      });
      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toContain("This clip can't be read.");
      expect(button("Back to clip")).toBeTruthy();
      broken = false;
      press("Try again");
      await expect(
        screen.findByRole("heading", { name: "The PNG" })
      ).resolves.toBeTruthy();
    });
  });
});
