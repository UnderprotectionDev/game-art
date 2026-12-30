// @vitest-environment jsdom
import { onlineManager, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createDraftBoundary,
  DraftBoundary,
} from "../src/renderer/features/editor/ui/workspace/draft-guard";
import {
  aThirdLarger,
  defaultPanelWidth,
  fittingZoom,
  zoomWords,
} from "../src/renderer/features/ui-kits/store/nine-slice-store";
import type { SlicePiece } from "../src/renderer/features/ui-kits/store/nine-slice-store";
import { NineSlice } from "../src/renderer/features/ui-kits/ui/nine-slice/nine-slice";
import type { NineSliceProps } from "../src/renderer/features/ui-kits/ui/nine-slice/nine-slice";
import {
  dragBy,
  even,
  newQueries,
  olderRevision,
  projectId,
  revisions,
  sliceCore,
  sliceKit,
  stubTitles,
} from "./nine-slice-fake";

function open({
  core = sliceCore(),
  kit = sliceKit(),
  piece = "panel",
}: {
  core?: ReturnType<typeof sliceCore>;
  kit?: ReturnType<typeof sliceKit>;
  piece?: SlicePiece;
} = {}) {
  const drafts = createDraftBoundary();
  const onKit = vi.fn<() => void>();
  const onLibrary = vi.fn<() => void>();
  const onTool = vi.fn<NineSliceProps["onTool"]>();
  render(
    <QueryClientProvider client={newQueries()}>
      <DraftBoundary.Provider value={drafts}>
        <NineSlice
          kit={kit}
          uiKits={core.orpc.uiKits}
          assets={core.orpc.assets}
          projectId={projectId}
          piece={piece}
          onKit={onKit}
          onLibrary={onLibrary}
          onTool={onTool}
        />
      </DraftBoundary.Provider>
    </QueryClientProvider>
  );
  return { user: userEvent.setup(), core, drafts, onKit, onLibrary, onTool };
}

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const field = (name: string) =>
  screen.getByRole<HTMLInputElement>("textbox", { name });
const guide = (name: string) => screen.getByRole("slider", { name });
const at = (name: string) => guide(name).getAttribute("aria-valuenow");
const status = () =>
  screen.getByRole("status", { name: "Margins status" }).textContent;
const row = (name: string) => within(screen.getByRole("region", { name }));
const margins = () =>
  ["Left", "Right", "Top", "Bottom"].map((name) => field(name).value);
const locked = (element: HTMLElement) =>
  element.hasAttribute("disabled") ||
  element.getAttribute("aria-disabled") === "true";

async function type(
  user: ReturnType<typeof userEvent.setup>,
  input: HTMLElement,
  text: string
) {
  await user.clear(input);
  await user.type(input, text);
  await user.tab();
}

/** The width and the title's place in both rows. */
const places = () =>
  ["Narrow panel", "Wide panel"].map((name) => [
    row(name).getByRole<HTMLInputElement>("textbox", {
      name: "Panel width",
    }).value,
    row(name).getByText(/şyalar/u).style.left,
  ]);

/** Keeps every save running until `finish`. */
function holdSaves(core: ReturnType<typeof sliceCore>) {
  const running = Promise.withResolvers<undefined>();
  core.holds.saveMargins = running.promise;
  return {
    finish: () => {
      running.resolve(undefined);
    },
  };
}

async function openClashing() {
  const opened = open();
  await screen.findByRole("img", { name: "Wide panel, 112 × 64 px" });
  await opened.user.click(screen.getByRole("switch"));
  await type(opened.user, field("Left"), "20");
  await type(opened.user, field("Right"), "34");
  return opened;
}

/** jsdom has no FontFace. */
function stubFontFace(readable: boolean) {
  vi.stubGlobal(
    "FontFace",
    class {
      load = vi.fn<() => Promise<unknown>>(async () => {
        await Promise.resolve();
        if (!readable) {
          throw new Error("bad font");
        }
        return this;
      });
    }
  );
}

describe("nine-slice", () => {
  let fonts: ReturnType<typeof stubTitles>;
  beforeEach(() => {
    fonts = stubTitles();
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    onlineManager.setOnline(true);
  });

  it("starts from suggested margins and shows whether the titles fit", async () => {
    open();
    await screen.findByText("A guess. Check the four corners before you save.");
    expect(status()).toBe("Suggested margins, not saved");
    expect(margins()).toStrictEqual(["8", "8", "8", "8"]);
    await screen.findByText("48 × 48 px, shown 8×");
    expect(screen.getByText("A-FFFF · R-AAAA, approved")).toBeTruthy();
    await screen.findByRole("img", { name: "Narrow panel, 64 × 64 px" });
    await screen.findByRole("img", { name: "Wide panel, 112 × 64 px" });
    expect(row("Narrow panel").getByText("Fits, 10 px free")).toBeTruthy();
    expect(row("Wide panel").getByText("Fits, 21 px free")).toBeTruthy();
  });

  it("saves suggested margins for the approved panel", async () => {
    const { user, core, onKit } = open();
    await screen.findByRole("switch");
    await user.click(button("Save margins"));
    await user.click(
      await screen.findByRole("button", { name: "Back to Brass UI" })
    );
    expect(core.saves).toStrictEqual([
      { projectId, revisionIds: [revisions.panel], settings: even(8) },
    ]);
    expect(status()).toBe("Margins saved");
    expect(
      screen.getByText(
        "Saved for A-FFFF · R-AAAA. Godot export will use them. Not tried in Godot yet."
      )
    ).toBeTruthy();
    expect(onKit).toHaveBeenCalledOnce();
  });

  it("offers Save again after a change to saved margins", async () => {
    const { user } = open({ core: sliceCore({ saved: { panel: even(8) } }) });
    await screen.findByRole("button", { name: "Back to Brass UI" });
    guide("Left margin").focus();
    await user.keyboard("{ArrowRight}");
    expect(status()).toBe("Changes not saved");
    expect(button("Save margins")).toBeTruthy();
    await user.keyboard("{ArrowLeft}");
    expect(status()).toBe("Margins saved");
  });

  it("moves all four together until the switch is off", async () => {
    const { user } = open();
    await screen.findByRole("switch", { name: "Move all four together" });
    guide("Right margin").focus();
    // The right line moves left for a larger margin.
    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(margins()).toStrictEqual(["10", "10", "10", "10"]);
    await user.click(screen.getByRole("switch"));
    await type(user, field("Top"), "4");
    expect(margins()).toStrictEqual(["10", "10", "4", "10"]);
  });

  it("follows the pointer and puts the line back on Escape", async () => {
    const { user } = open();
    await screen.findByRole("slider", { name: "Left margin" });
    const drop = dragBy(guide("Left margin"), 16);
    await waitFor(() => {
      expect(at("Left margin")).toBe("10");
    });
    await user.keyboard("{Escape}");
    expect(at("Left margin")).toBe("8");
    drop();
    expect(at("Left margin")).toBe("8");
    dragBy(guide("Bottom margin"), 0, -24)();
    expect(margins()).toStrictEqual(["11", "11", "11", "11"]);
  });

  it("says which margins clash and does not save them", async () => {
    await openClashing();
    expect(screen.getByText("20 + 34 is more than 48")).toBeTruthy();
    expect(screen.getByText("Left and right overlap by 6 px")).toBeTruthy();
    expect(status()).toBe("Margins do not fit the PNG");
    expect(locked(button("Save margins"))).toBeTruthy();
    expect(field("Left").getAttribute("aria-invalid")).toBe("true");
  });

  it("holds the preview while margins clash and goes back to where they started", async () => {
    const { user, core } = await openClashing();
    expect(screen.getAllByText("On hold")).toHaveLength(2);
    // The last picture stays.
    expect(screen.getByRole("img", { name: /^Wide panel/u })).toBeTruthy();

    await user.click(button("Go back to 8 and 8"));
    expect(margins()).toStrictEqual(["8", "8", "8", "8"]);
    await waitFor(() => {
      expect(core.draws.at(-1)?.settings).toStrictEqual(even(8));
    });
    expect(
      core.draws.every(({ settings: { left, right } }) => left + right < 48)
    ).toBeTruthy();
  });

  it("keeps titles and widths where the held picture has them", async () => {
    const { user } = await openClashing();
    const held = places();
    expect(held[1]).toStrictEqual(["112", "24px"]);
    await user.click(button("Go back to 8 and 8"));
    expect(places()).toStrictEqual(held);
  });

  it("says that margins which meet leave nothing to stretch", async () => {
    const { user } = open();
    await screen.findByRole("switch");
    await type(user, field("Left"), "24");
    expect(screen.getAllByText("24 + 24 is all of 48")).toHaveLength(2);
    expect(
      screen.getByText("Left and right meet, so nothing is left between them")
    ).toBeTruthy();
    await user.click(button("Go back to 8 and 8"));
    expect(margins()).toStrictEqual(["8", "8", "8", "8"]);
  });

  it("shows how far a title runs over and widens the panel", async () => {
    const { user } = open();
    await screen.findByText("Fits, 21 px free");
    await type(user, row("Wide panel").getByLabelText("Panel width"), "80");
    expect(row("Wide panel").getByText("11 px too long")).toBeTruthy();
    expect(status()).toBe("Margins are fine, one title is too long");
    expect(locked(button("Save margins"))).toBeFalsy();
    await user.click(button("Widen to 91 px"));
    expect(row("Wide panel").getByText("Fits, 0 px free")).toBeTruthy();
    await screen.findByRole("img", { name: "Wide panel, 91 × 64 px" });
  });

  it("grows an untouched panel for its title and keeps a chosen width", async () => {
    const { user } = open();
    await screen.findByText("Fits, 10 px free");
    const narrow = row("Narrow panel");
    await type(user, narrow.getByLabelText("Title"), "Bütün eşyalar");
    expect(narrow.getByText("Fits, 0 px free")).toBeTruthy();
    const edge = narrow.getByRole("slider");
    expect(edge.getAttribute("aria-valuenow")).toBe("86");
    edge.focus();
    await user.keyboard("{ArrowLeft}");
    expect(narrow.getByText("1 px too long")).toBeTruthy();
  });

  it("keeps the zoom while an edge is dragged", async () => {
    open();
    await screen.findByText("Same PNG at two widths, shown 3×");
    const drop = dragBy(row("Wide panel").getByRole("slider"), 60);
    await waitFor(() => {
      expect(
        row("Wide panel").getByRole("slider").getAttribute("aria-valuenow")
      ).toBe("132");
    });
    expect(screen.getByText("Same PNG at two widths, shown 3×")).toBeTruthy();
    drop();
    await expect(
      screen.findByText("Same PNG at two widths, shown 2×")
    ).resolves.toBeTruthy();
  });

  it("saves one set of margins for the three button states", async () => {
    const { user, core } = open({ piece: "button" });
    await screen.findByText("3 states, approved");
    await screen.findByText("72 × 24 px, shown 5×");
    await screen.findByText("All three states at 96 px, shown 3×");
    await Promise.all(
      ["Ready", "Waiting", "Unavailable"].map(
        async (name) =>
          await screen.findByRole("img", { name: `${name}, 96 × 24 px` })
      )
    );
    expect(
      screen.getByText(
        "One set for Ready, Waiting and Unavailable, so the button never jumps."
      )
    ).toBeTruthy();
    await user.click(
      within(screen.getByRole("group", { name: "Across" })).getByRole(
        "button",
        { name: "Tile fit" }
      )
    );
    await user.click(button("Save margins"));
    await screen.findByText(
      "Godot export will use these margins. Not tried in Godot yet."
    );
    expect(core.saves).toStrictEqual([
      {
        projectId,
        revisionIds: [
          revisions.ready,
          revisions.waiting,
          revisions.unavailable,
        ],
        settings: even(8, { left: 10, right: 10, across: "tileFit" }),
      },
    ]);
  });

  it("keeps a piece's changes while the other one is on show", async () => {
    const { user } = open();
    await screen.findByRole("switch");
    await type(user, field("Left"), "9");
    await user.click(button("Button"));
    await screen.findByText("3 states, approved");
    expect(margins()).toStrictEqual(["10", "10", "8", "8"]);
    await user.click(button("Panel"));
    expect(margins()).toStrictEqual(["9", "9", "9", "9"]);
  });

  it("turns off the side without an approved picture", async () => {
    open({ kit: sliceKit(["ready"]) });
    await screen.findByText("1 state, approved");
    expect(locked(button("Panel"))).toBeTruthy();
    await expect(
      screen.findByText("The approved state at 96 px, shown 3×")
    ).resolves.toBeTruthy();
  });

  it("brings an older Revision's margins as a proposal", async () => {
    open({ core: sliceCore({ from: olderRevision }) });
    await screen.findByText("Proposal · Brought over from R-EEEE");
    expect(status()).toBe("Margins from R-EEEE, not saved for R-AAAA");
    expect(screen.getByText("Is every corner inside its lines?")).toBeTruthy();
    expect(
      screen.getByText(
        "R-EEEE keeps its own margins. Godot export needs margins saved for R-AAAA."
      )
    ).toBeTruthy();
  });

  it("reads, draws and saves without a connection", async () => {
    onlineManager.setOnline(false);
    const { user } = open();
    await screen.findByRole("img", { name: "Narrow panel, 64 × 64 px" });
    await user.click(button("Save margins"));
    await expect(
      screen.findByRole("button", { name: "Back to Brass UI" })
    ).resolves.toBeTruthy();
  });

  it("explains margins that cannot be read and tries again", async () => {
    const core = sliceCore();
    core.failures.margins = "Could not read the saved margins.";
    const { user } = open({ core });
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Could not read the saved margins.");
    core.failures.margins = undefined;
    await user.click(button("Try again"));
    await expect(
      screen.findByRole("button", { name: "Save margins" })
    ).resolves.toBeTruthy();
  });

  it("explains a preview that cannot be drawn", async () => {
    const core = sliceCore();
    core.failures.drawNineSlice = "This approved PNG can't be read.";
    open({ core });
    const [alert] = await screen.findAllByRole("alert");
    expect(alert?.textContent).toContain("The preview could not be drawn.");
    expect(alert?.textContent).toContain("This approved PNG can't be read.");
  });

  it("checks shared margins against the smallest state", async () => {
    const core = sliceCore({ sizes: { waiting: { width: 48, height: 24 } } });
    const { user } = open({ core, piece: "button" });
    await screen.findByRole("img", { name: /^Waiting/u });
    await type(user, field("Left"), "25");
    await type(user, field("Right"), "25");
    expect(screen.getByText("25 + 25 is more than 48")).toBeTruthy();
    expect(locked(button("Save margins"))).toBeTruthy();
    expect(
      core.draws.every(({ settings: { left, right } }) => left + right < 48)
    ).toBeTruthy();
  });

  it("keeps the changes when a save fails", async () => {
    const core = sliceCore();
    core.failures.saveMargins = "Could not save the margins.";
    const { user } = open({ core });
    await screen.findByRole("switch");
    await type(user, field("Left"), "9");
    await user.click(button("Save margins"));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Could not save the margins.");
    expect(status()).toBe("Changes not saved");
    expect(margins()).toStrictEqual(["9", "9", "9", "9"]);
  });

  it("asks before unsaved changes are lost", async () => {
    const { user, onKit } = open();
    await screen.findByRole("switch");
    await type(user, field("Left"), "9");
    await user.click(button("Brass UI"));
    const question = await screen.findByRole("alertdialog");
    expect(question.textContent).toContain("Your changes to the Panel margins");
    await user.click(button("Keep editing"));
    expect(onKit).not.toHaveBeenCalled();
    expect(field("Left").value).toBe("9");
    await user.click(button("Brass UI"));
    await user.click(
      await screen.findByRole("button", { name: "Discard changes" })
    );
    expect(onKit).toHaveBeenCalledOnce();
  });

  it("leaves once a running save has kept the changes", async () => {
    const core = sliceCore();
    const held = holdSaves(core);
    const { user, onLibrary } = open({ core });
    await screen.findByRole("switch");
    await type(user, field("Left"), "9");
    await user.click(button("Save margins"));
    await user.click(button("Library"));
    await screen.findByRole("alertdialog");
    expect(locked(button("Discard changes"))).toBeTruthy();

    held.finish();
    await waitFor(() => {
      expect(onLibrary).toHaveBeenCalledOnce();
    });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await type(user, field("Left"), "10");
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("shows a running save only on the piece being saved", async () => {
    const core = sliceCore();
    const held = holdSaves(core);
    const { user } = open({ core });
    await screen.findByRole("switch");
    await user.click(button("Save margins"));
    expect(button("Saving…")).toBeTruthy();
    await user.click(button("Button"));
    await screen.findByText("3 states, approved");
    expect(locked(button("Save margins"))).toBeFalsy();
    held.finish();
  });

  it("does not offer a width no panel can reach", async () => {
    open();
    await screen.findByText("Fits, 21 px free");
    fireEvent.change(row("Wide panel").getByLabelText("Title"), {
      target: { value: "a".repeat(800) },
    });
    expect(row("Wide panel").getByText(/px too long/u)).toBeTruthy();
    expect(
      row("Wide panel").queryByRole("button", { name: /^Widen to/u })
    ).toBeNull();
  });

  it("leaves an untouched proposal without asking", async () => {
    const { user, onLibrary } = open();
    await screen.findByRole("switch");
    await user.click(button("Library"));
    expect(onLibrary).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("opens another tool on the approved picture from the dock or its key", async () => {
    const kit = sliceKit();
    const { user, onTool } = open({ kit });
    await screen.findByRole("switch");
    const dock = within(screen.getByRole("toolbar", { name: "Editor tools" }));
    expect(
      dock
        .getByRole("button", { name: "Nine-slice" })
        .getAttribute("aria-pressed")
    ).toBe("true");
    await user.click(dock.getByRole("button", { name: "Palette" }));
    expect(onTool).toHaveBeenLastCalledWith(
      kit.approved.get("panel"),
      "palette"
    );
    await user.keyboard("e");
    expect(onTool).toHaveBeenLastCalledWith(
      kit.approved.get("panel"),
      "eraser"
    );
  });

  it("measures titles in the chosen font and size", async () => {
    const { user } = open();
    await user.click(
      await screen.findByRole("button", { name: "Font Open Sans, 16 px" })
    );
    await user.click(button("Mitr"));
    await type(user, field("Font size"), "10");
    expect(fonts.load).toHaveBeenCalledWith('600 16px "Mitr"');
    // 7 letters at 10 px take 24 px of the 48.
    await expect(screen.findByText("Fits, 24 px free")).resolves.toBeTruthy();
  });

  it("uses the game's own font file for this screen only", async () => {
    stubFontFace(true);
    const { user } = open();
    await user.click(
      await screen.findByRole("button", { name: "Font Open Sans, 16 px" })
    );
    await user.upload(
      screen.getByLabelText("Choose a font file…"),
      new File(["font"], "Forest.ttf")
    );
    await expect(screen.findByText("Forest.ttf")).resolves.toBeTruthy();
    expect(fonts.add).toHaveBeenCalledOnce();
    cleanup();
    expect(fonts.delete).toHaveBeenCalledOnce();
  });

  it("says when a font file cannot be read", async () => {
    stubFontFace(false);
    const { user } = open();
    await user.click(
      await screen.findByRole("button", { name: "Font Open Sans, 16 px" })
    );
    await user.upload(
      screen.getByLabelText("Choose a font file…"),
      new File(["text"], "Forest.ttf")
    );
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(
      "This font file could not be read. Choose a TTF, OTF or WOFF file."
    );
  });

  it("never asks for a picture larger than the core draws", () => {
    const large = { width: 2048, height: 3200 };
    expect(defaultPanelWidth("wide", large, even(8))).toBe(4096);
    expect(aThirdLarger(large.height)).toBe(4096);
  });

  it("keeps whole zooms and shrinks a picture larger than its room", () => {
    const room = { width: 336, height: 192 };
    expect(fittingZoom({ width: 112, height: 64 }, room)).toBe(3);
    expect(fittingZoom({ width: 48, height: 48 }, room, 3)).toBe(3);
    const zoom = fittingZoom({ width: 504, height: 192 }, room);
    expect(504 * zoom).toBeCloseTo(336);
    expect(zoomWords(zoom)).toBe("0.67");
  });
});
