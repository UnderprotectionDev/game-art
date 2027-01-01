// @vitest-environment jsdom
import { godotUiKitViewSchema } from "@gameartcraft/contracts";
import type {
  contract,
  DrawNineSliceInput,
  GodotUiKitFileInput,
  UiKitPiece,
} from "@gameartcraft/contracts";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { GodotUiKitDelivery } from "../src/renderer/features/exports/ui/godot/godot-ui-kit-delivery";
import type { KitCandidate } from "../src/renderer/features/ui-kits/ui/kit-library";
import type { CoreQueryUtils } from "../src/renderer/ipc/client";
import {
  fakeUiKitGodot,
  kitIds,
  kitMargins,
  kitPicture,
} from "./godot-ui-kit-fake";
import type { FakeUiKitGodot } from "./godot-ui-kit-fake";

type Client = ContractRouterClient<typeof contract>;

const handleBack = vi.fn<() => void>();
const handleLeave = vi.fn<() => void>();
const handleReview = vi.fn<(piece: UiKitPiece) => void>();
const handleNineSlice = vi.fn<(piece: "panel" | "button") => void>();
const draw =
  vi.fn<(input: DrawNineSliceInput) => { width: number; height: number }>();
const openPicture = vi.fn<(input: GodotUiKitFileInput) => Promise<boolean>>();

const answer =
  <I, O>(run: (input: I) => O) =>
  async (input: I) => {
    await Promise.resolve();
    return run(input);
  };

/** The one picture of a piece that waits in Jobs. */
interface Reviewed {
  piece: UiKitPiece;
  candidate: KitCandidate;
}

function mount(godot: FakeUiKitGodot, opens = true, reviewed?: Reviewed) {
  openPicture.mockResolvedValue(opens);
  draw.mockImplementation(({ width, height }) => ({
    width,
    height,
    image: `data:image/png;base64,${width}x${height}`,
  }));
  const { handlers } = godot;
  const server = {
    exports: {
      godotTarget: answer(handlers.godotTarget),
      godotUiKit: answer(handlers.godotUiKit),
      startGodotUiKit: answer(handlers.startGodotUiKit),
      advanceGodotUiKit: answer(handlers.advanceGodotUiKit),
      returnGodotUiKit: answer(handlers.returnGodotUiKit),
    },
    assets: {
      approvedRevisionPreview: answer(
        ({ revisionId }: { revisionId: string }) =>
          `data:image/png;base64,${revisionId}`
      ),
    },
    uiKits: { drawNineSlice: answer(draw) },
    jobs: {
      preview: answer(
        ({ resultId }: { resultId: string }) =>
          `data:image/png;base64,${resultId}`
      ),
    },
  };
  const orpc: CoreQueryUtils = createTanstackQueryUtils(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- These screens call no other procedure.
    server as unknown as Client
  );
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <GodotUiKitDelivery
        orpc={orpc}
        project={{
          id: kitIds.projectId,
          name: "Ormancı",
          folder: "/games/ormanci/art",
          generationRecords: [],
        }}
        place={{
          kitId: kitIds.kitId,
          name: "Brass UI Kit",
          assetId: kitPicture("ready", 1).assetId,
          approved: "",
          onLeave: handleLeave,
          onBack: handleBack,
          onNineSlice: handleNineSlice,
          candidate: (piece) =>
            piece === reviewed?.piece ? reviewed.candidate : null,
          missing: (piece) => ({
            label: `Review ${piece}`,
            handleOpen: () => {
              handleReview(piece);
            },
          }),
        }}
        chooseGodotRoot={async () => await Promise.resolve(null)}
        showDelivery={async () => await Promise.resolve(true)}
        openPicture={openPicture}
      />
    </QueryClientProvider>
  );
}

/** The title of the screen, once the files are compared. */
const title = async (name: string) =>
  await screen.findByRole("heading", { level: 1, name });
const manifest = async () => {
  await screen.findByRole("region", { name: "What the manifest lists" });
  return await title("Asset manifest");
};
/** The screen before a delivery. Nothing is written yet. */
const prepare = async () => {
  await screen.findByRole("region", { name: "What this delivery writes" });
  return await title("Deliver to Godot");
};
const askedTo = async (heading: string) =>
  await screen.findByRole("heading", { name: heading });
const summary = () =>
  screen
    .getByRole("heading", { level: 1 })
    .parentElement?.querySelector("output")?.textContent;
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const press = async (name: string | RegExp) => {
  await userEvent.click(button(name));
};
const row = (name: string) =>
  within(screen.getByRole("rowheader", { name }).closest("tr") ?? document.body)
    .getAllByRole("cell")
    .map(({ textContent }) => textContent);
const rowNames = () =>
  screen.getAllByRole("rowheader").map(({ textContent }) => textContent);
/** Every row of the ledger, as a person reads it. */
const ledger = () =>
  rowNames().map((name) => [name, ...row(name ?? "")].join(" | "));
const tile = (name: string) => screen.getByRole("region", { name }).textContent;
const starts = ({ calls }: FakeUiKitGodot) =>
  calls
    .filter(({ name }) => name === "startGodotUiKit")
    .map(({ input }) => input);

const path = (piece: UiKitPiece) =>
  `res://gameartcraft/brass_ui_kit/ui_${piece}.png`;

/** The paths of this kit are too long for the list of the manifest. */
const listedPath = (piece: UiKitPiece) =>
  `res://…/brass_ui_kit/ui_${piece}.png`;

/** The ledger has room for the kit's folder and the file. */
const shortPath = (piece: UiKitPiece) =>
  path(piece).slice("res://gameartcraft/".length);

/** All three states were delivered earlier. */
function delivered() {
  const godot = fakeUiKitGodot();
  godot.deliver();
  return godot;
}

describe("Godot UI kit delivery", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("answers in the shape of the contract", () => {
    const godot = delivered();
    godot.approve("waiting");
    godot.deliver(["waiting"], 1);
    expect(() => godotUiKitViewSchema.parse(godot.view())).not.toThrow();
  });

  it("lists three delivered states and opens each file by keyboard", async () => {
    mount(delivered());
    await manifest();
    expect(summary()).toBe(
      "3 approved states · every path leads to a real file"
    );
    expect(tile("In your scene")).toContain("ui_waiting.png yourself");
    expect(["Ready", "Unavailable", "Waiting"].map(row)).toStrictEqual([
      [listedPath("ready"), "Theme · Button normal", "Found"],
      [listedPath("unavailable"), "Theme · Button disabled", "Found"],
      [listedPath("waiting"), "Your game", "Found"],
    ]);
    for (const piece of ["ready", "unavailable", "waiting"] as const) {
      button(`Open file ui_${piece}.png`).focus();
      // oxlint-disable-next-line eslint/no-await-in-loop -- A person opens one file after another.
      await userEvent.keyboard("{Enter}");
      expect(openPicture).toHaveBeenLastCalledWith({ ...kitIds, piece });
    }
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says so when a file doesn't open", async () => {
    mount(delivered(), false);
    await manifest();
    await press("Open file ui_waiting.png");
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(
      "ui_waiting.png didn’t open. It may have changed or moved."
    );
  });

  it("shows the manifest as it is on disk", async () => {
    const godot = delivered();
    mount(godot);
    await manifest();
    await userEvent.click(screen.getByRole("tab", { name: "Manifest file" }));
    expect(
      screen.getByLabelText("ui_manifest.json", { selector: "pre" }).textContent
    ).toBe(godot.view().manifest.text);
  });

  it("shows what the first delivery writes, then delivers all of it", async () => {
    const godot = fakeUiKitGodot({
      plan: ["panel", "frame", "ready", "waiting", "unavailable"],
    });
    mount(godot);
    await prepare();
    await askedTo("Deliver Brass UI Kit");
    expect(summary()).toBe(
      "First delivery · Theme and 5 pictures · nothing written yet"
    );
    expect(ledger()).toStrictEqual([
      "brass_ui_kit/brass_ui_kit.tres | Nothing | Theme · normal, disabled, panel | New file",
      `${shortPath("ready")} | Nothing | Button normal | New file`,
      `${shortPath("unavailable")} | Nothing | Button disabled | New file`,
      `${shortPath("waiting")} | Nothing | Not in the Theme · used by your game | New file`,
      `${shortPath("panel")} | Nothing | Panel and PanelContainer | New file`,
      `${shortPath("frame")} | Nothing | Not in the Theme · used by your game | New file`,
      "brass_ui_kit/ui_manifest.json | Nothing | Manifest · 5 pictures | New file",
    ]);
    expect(starts(godot)).toStrictEqual([]);
    await press("Deliver 7 files");
    await screen.findByText(
      "3 approved states · every path leads to a real file"
    );
    expect(starts(godot)).toStrictEqual([
      {
        ...kitIds,
        pieces: ["panel", "frame", "ready", "waiting", "unavailable"],
        replaces: null,
        seen: "seen-0",
      },
    ]);
  });

  it("shows the margins and what to do in the scene", async () => {
    mount(fakeUiKitGodot({ plan: ["panel", "ready"] }));
    await prepare();
    expect(tile("Approved together")).toContain("Panel 8 px · Button 10, 8 px");
    expect(tile("In your scene")).toContain(
      "Set brass_ui_kit.tres as the Theme of your root Control."
    );
    expect(
      screen.getByText(/^Edges stay 8 px\./u, { selector: "p" })
    ).toBeTruthy();
  });

  it("draws the panel at two sizes with the core, by keyboard", async () => {
    mount(fakeUiKitGodot({ plan: ["panel", "ready"] }));
    await prepare();
    screen.getByRole("tab", { name: "State mapping" }).focus();
    await userEvent.keyboard("{ArrowRight}{Enter}");
    expect(
      screen
        .getByRole("tab", { name: "Panel sizes" })
        .getAttribute("aria-selected")
    ).toBe("true");
    const panel = kitPicture("panel", 1).revision.revisionId;
    expect(draw).toHaveBeenCalledWith(
      expect.objectContaining({
        revisionId: panel,
        settings: kitMargins(8),
      })
    );
    expect(
      draw.mock.calls.every(([{ revisionId }]) => revisionId === panel)
    ).toBeTruthy();
  });

  it("says so when the sizes can't be drawn", async () => {
    mount(fakeUiKitGodot({ plan: ["panel"] }));
    draw.mockImplementation(() => {
      throw new Error("The PNG can't be read");
    });
    await prepare();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(
      "The sizes couldn’t be drawn here. The delivery is not affected."
    );
    expect(button("Deliver 3 files")).toBeTruthy();
  });

  it("delivers a frame without a Theme and without a second look for sizes", async () => {
    mount(fakeUiKitGodot({ plan: ["frame"] }));
    await prepare();
    expect(summary()).toBe("First delivery · 1 picture · nothing written yet");
    expect(screen.queryByRole("tab")).toBeNull();
    expect(rowNames()).toStrictEqual([
      shortPath("frame"),
      "brass_ui_kit/ui_manifest.json",
    ]);
  });

  it("goes back to the kit from the first delivery", async () => {
    const godot = fakeUiKitGodot();
    mount(godot);
    await prepare();
    await press("Cancel");
    expect(handleBack).toHaveBeenCalledOnce();
    expect(starts(godot)).toStrictEqual([]);
  });

  it("keeps a piece without margins out of the Theme and leads to Nine-slice", async () => {
    mount(
      fakeUiKitGodot({
        plan: ["panel", "ready", "unavailable"],
        unsliced: ["panel"],
      })
    );
    await prepare();
    expect(tile("Not in the Theme")).toContain(
      "Panel has no saved margins, so it stays out of the Theme. Its PNG is delivered as usual."
    );
    expect(row(shortPath("panel"))[1]).toBe("No margins · not in the Theme");
    await press("Set panel margins");
    expect(handleNineSlice).toHaveBeenCalledExactlyOnceWith("panel");
  });

  it("tells about the texture filter only when the project smooths pictures", async () => {
    const { unmount } = mount(fakeUiKitGodot());
    await prepare();
    expect(tile("In your scene")).not.toContain("Nearest");
    unmount();
    mount(fakeUiKitGodot({ nearestFilter: false }));
    await prepare();
    expect(tile("In your scene")).toContain(
      "set the root Control’s Texture Filter to Nearest"
    );
  });

  it("names what is missing and leads to the review of the state without an approval", async () => {
    const godot = fakeUiKitGodot({ approved: ["ready", "unavailable"] });
    godot.deliver(["ready"]);
    mount(godot);
    await manifest();
    expect(summary()).toBe("1 of 3 states has a file · 2 are missing");
    expect(
      screen.getByRole("region", { name: "What is missing" }).textContent
    ).toContain(
      "Unavailable is approved but has no file yet. Waiting needs your approval first. The manifest lists a state only after it is delivered."
    );
    expect(["Unavailable", "Waiting"].map(row)).toStrictEqual([
      ["No file yet", "Your game", "Not delivered"],
      ["No file yet", "Your game", "Not approved"],
    ]);
    expect(screen.getAllByRole("button", { name: /^Open file/u })).toHaveLength(
      1
    );
    await press("Review waiting");
    expect(handleReview).toHaveBeenCalledExactlyOnceWith("waiting");
  });

  it("shows the picture that waits for its review", async () => {
    const godot = fakeUiKitGodot({ approved: ["ready", "unavailable"] });
    godot.deliver(["ready"]);
    const result = { resultId: "a-result", width: 72, height: 24 };
    mount(godot, true, {
      piece: "waiting",
      candidate: {
        jobId: "a-job",
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only the fields a picture needs are there.
        result: result as KitCandidate["result"],
      },
    });
    await manifest();
    const waiting = await screen.findByRole("img", {
      name: "Waiting, not approved yet",
    });
    expect(waiting.getAttribute("src")).toContain("a-result");
    expect(screen.queryByRole("button", { name: /ui_waiting/u })).toBeNull();
  });

  it("shows only the states until the panel needs something", async () => {
    const godot = fakeUiKitGodot({ plan: ["panel", "ready", "waiting"] });
    godot.deliver();
    const { unmount } = mount(godot);
    await manifest();
    expect(screen.getByRole("tab", { name: "States" })).toBeTruthy();
    expect(rowNames()).toContain("Panel");
    expect(screen.queryByRole("button", { name: /ui_panel/u })).toBeNull();
    unmount();
    godot.approve("panel");
    mount(godot);
    await manifest();
    expect(screen.getByRole("tab", { name: "Pictures" })).toBeTruthy();
    expect(button("Open file ui_panel.png")).toBeTruthy();
  });

  it("delivers the one approved state that has no file", async () => {
    const godot = fakeUiKitGodot({ approved: ["ready", "unavailable"] });
    const first = godot.deliver(["ready"]);
    mount(godot);
    await manifest();
    await press("Deliver Unavailable");
    await askedTo("Deliver Unavailable?");
    expect(summary()).toBe(
      "Adds Unavailable and changes the Theme · 1 picture stays as it is · nothing written yet"
    );
    await press("Deliver Unavailable");
    await screen.findByText("2 of 3 states have a file · 1 is missing");
    expect(starts(godot)).toStrictEqual([
      expect.objectContaining({ pieces: ["unavailable"], replaces: first }),
    ]);
    // Nothing is left to deliver, so the review is the next step.
    expect(screen.queryByRole("button", { name: /^Deliver /u })).toBeNull();
  });

  it("shows what one changed state writes before it is written", async () => {
    const godot = delivered();
    godot.approve("waiting");
    mount(godot);
    await manifest();
    await press("Deliver Waiting");
    await askedTo("Redeliver Waiting?");
    expect(summary()).toBe(
      "Only Waiting changes · 2 other pictures stay as they are · nothing written yet"
    );
    expect(ledger()).toStrictEqual([
      `${shortPath("waiting")} | E-0E10 · A-0A33/R1 | A-0A33/R2 | Changes`,
      "brass_ui_kit/ui_manifest.json | 3 pictures | 3 pictures · Waiting is new | Changes",
      "brass_ui_kit/brass_ui_kit.tres | Theme · normal, disabled | Not written | Left alone",
      "2 other pictures | As we delivered them | Not written | Left alone",
      "Your game | Not read | Not read | Not seen",
    ]);
    expect(
      screen.getByRole("img", { name: "Waiting on disk now" })
    ).toBeTruthy();
    expect(
      screen.getByRole("img", { name: "Waiting after this delivery" })
    ).toBeTruthy();
  });

  it("redelivers one changed state and leaves the other rows alone", async () => {
    const godot = delivered();
    godot.approve("waiting");
    mount(godot);
    await manifest();
    await press("Deliver Waiting");
    await askedTo("Redeliver Waiting?");
    expect(starts(godot)).toStrictEqual([]);
    await press("Redeliver Waiting");
    await title("Waiting updated");
    expect(starts(godot)).toStrictEqual([
      expect.objectContaining({ pieces: ["waiting"] }),
    ]);
    expect(tile("Waiting is not in the Theme")).toContain(
      "So the Theme did not need a change"
    );
    expect(rowNames()).toStrictEqual(["Waiting", "Ready", "Unavailable"]);
    expect(["Waiting", "Ready", "Unavailable"].map(row)).toStrictEqual([
      [listedPath("waiting"), "E-0E12 · A-0A33/R2", "Updated"],
      [listedPath("ready"), "E-0E10 · A-0A31/R1", "Same"],
      [listedPath("unavailable"), "E-0E10 · A-0A32/R1", "Same"],
    ]);
  });

  it("delivers one of two changed states and leaves the edited one alone", async () => {
    const godot = delivered();
    godot.edit("ready");
    godot.approve("waiting");
    mount(godot);
    await manifest();
    expect(button("Replace only Ready")).toBeTruthy();
    await press("Deliver only Waiting");
    await askedTo("Redeliver Waiting?");
    await press("Redeliver Waiting");
    await title("Waiting updated");
    expect(starts(godot)).toStrictEqual([
      expect.objectContaining({ pieces: ["waiting"] }),
    ]);
    // The receipt doesn't call the edited file verified.
    expect(row("Ready").at(-1)).toBe("Edited");
    expect(screen.getByText("ui_ready.png was edited")).toBeTruthy();
    expect(screen.queryByText("Written and verified on disk")).toBeNull();
  });

  it("compares a redelivered state with what it replaced, then leads back", async () => {
    const godot = delivered();
    godot.approve("waiting");
    mount(godot);
    await manifest();
    await press("Deliver Waiting");
    await askedTo("Redeliver Waiting?");
    await press("Redeliver Waiting");
    await title("Waiting updated");
    const now = await screen.findByRole("img", { name: "Waiting on disk now" });
    expect(now.getAttribute("src")).toContain(
      kitPicture("waiting", 2).revision.revisionId
    );
    expect(
      screen.getByRole("img", { name: "Waiting before" }).getAttribute("src")
    ).toContain(kitPicture("waiting", 1).revision.revisionId);
    expect(
      screen.queryByRole("button", { name: /asset manifest/u })
    ).toBeNull();
    await press("Brass UI Kit");
    expect(handleBack).not.toHaveBeenCalled();
    await manifest();
    expect(summary()).toBe(
      "3 approved states · every path leads to a real file"
    );
  });

  it("opens an older redelivery from its row without calling it current", async () => {
    const godot = delivered();
    godot.approve("waiting");
    godot.deliver(["waiting"]);
    godot.approve("waiting");
    godot.deliver(["waiting"]);
    mount(godot);
    await manifest();
    button("Show E-0E12, Waiting · R2").focus();
    await userEvent.keyboard("{Enter}");
    await title("Waiting updated");
    expect(
      screen.getByRole("img", { name: "Waiting as delivered" })
    ).toBeTruthy();
    expect(screen.queryByText("On disk now")).toBeNull();
    expect(screen.getByText("A later delivery replaced this")).toBeTruthy();
    // The first delivery replaced nothing.
    expect(screen.queryByRole("button", { name: /^Show E-0E10/u })).toBeNull();
  });

  it("marks an edited file and does not open it", async () => {
    const godot = delivered();
    godot.edit("waiting");
    mount(godot);
    await manifest();
    expect(summary()).toBe("3 of 3 states have a file · 1 edited");
    expect(row("Waiting").at(-1)).toBe("Edited");
    expect(
      screen.queryByRole("button", { name: "Open file ui_waiting.png" })
    ).toBeNull();
    expect(
      screen.getByText(/We keep a copy of the edited file/u).textContent
    ).toContain("ui_waiting.png was edited outside this app.");
  });

  it("tells what happens to an edited file before it is replaced", async () => {
    const godot = delivered();
    godot.edit("waiting");
    mount(godot);
    await manifest();
    await press("Replace edited Waiting");
    await askedTo("Redeliver Waiting?");
    expect(
      screen.getByText(/We keep a copy of the edited file/u).textContent
    ).toContain("ui_waiting.png was edited outside this app.");
    expect(row(shortPath("waiting"))[0]).toBe("Edited outside this app");
    // The same Revision is put back, so nothing in the manifest is new.
    expect(row("brass_ui_kit/ui_manifest.json")[1]).toBe("The same 3 pictures");
    await press("Redeliver Waiting");
    await title("Waiting updated");
    expect(screen.getByText(/then edited/u)).toBeTruthy();
  });

  it("offers to deliver a deleted file again", async () => {
    const godot = delivered();
    godot.edit("ready", "missing");
    mount(godot);
    await manifest();
    expect(summary()).toBe("2 of 3 states have a file · 1 is missing");
    expect(row("Ready").at(-1)).toBe("Missing");
    expect(button("Deliver Ready")).toBeTruthy();
  });

  it("writes a deleted manifest again", async () => {
    const godot = delivered();
    godot.edit("manifest", "missing");
    mount(godot);
    await manifest();
    expect(summary()).toBe(
      "3 of 3 states have a file · ui_manifest.json is gone"
    );
    await press("Deliver ui_manifest.json");
    await askedTo("Deliver ui_manifest.json?");
    expect(summary()).toBe(
      "Only ui_manifest.json changes · 3 pictures stay as they are · nothing written yet"
    );
    await press("Deliver ui_manifest.json");
    await screen.findByText(
      "3 approved states · every path leads to a real file"
    );
  });

  it("finishes a delivery that stopped halfway", async () => {
    const godot = delivered();
    godot.approve("ready");
    godot.approve("waiting");
    godot.deliver(["ready", "waiting"], 1);
    mount(godot);
    await title("Delivery not finished");
    expect(
      screen.getByText(/so it doesn’t describe the new pictures/u)
    ).toBeTruthy();
    expect(document.body.textContent).not.toContain("animation");
    await press("Finish: write 2 files");
    await title("2 pictures updated");
  });

  it("puts a stopped delivery back and can deliver it again", async () => {
    const godot = delivered();
    godot.approve("waiting");
    godot.deliver(["waiting"], 1);
    mount(godot);
    await title("Delivery not finished");
    await press("Go back to E-0E10");
    await title("Delivery stopped");
    await press("Deliver again");
    await expect(title("Waiting updated")).resolves.toBeTruthy();
  });

  it("cancels a redelivery without writing", async () => {
    const godot = delivered();
    godot.approve("waiting");
    mount(godot);
    await manifest();
    await press("Deliver Waiting");
    await askedTo("Redeliver Waiting?");
    button("Cancel").focus();
    await userEvent.keyboard("{Enter}");
    await manifest();
    expect(starts(godot)).toStrictEqual([]);
  });

  it("says that the Theme did not change with a newer Ready", async () => {
    const godot = delivered();
    godot.approve("ready");
    mount(godot);
    await manifest();
    await press("Deliver Ready");
    await askedTo("Redeliver Ready?");
    expect(tile("Older margins")).toContain(
      "The new Ready has no saved margins, so the Theme keeps the earlier ones: 10, 8 px."
    );
    await press("Redeliver Ready");
    await title("Ready updated");
    expect(tile("The Theme did not change")).toContain("ui_ready.png");
  });

  it("delivers new margins without touching a picture", async () => {
    const godot = delivered();
    godot.slice("ready", kitMargins(12, 9));
    mount(godot);
    await manifest();
    expect(summary()).toBe("3 of 3 states have a file · 1 with new margins");
    expect(tile("What changed")).toContain(
      "The Theme does not have the saved margins of Ready yet. The picture stays as it is."
    );
    await press("Deliver new margins");
    await askedTo("Update the Theme?");
    expect(screen.queryByRole("tab", { name: "Compare" })).toBeNull();
    expect(row("brass_ui_kit/brass_ui_kit.tres")).toStrictEqual([
      "Theme · normal, disabled",
      "Ready 12, 9 px",
      "Changes",
    ]);
    await press("Update the Theme");
    await screen.findByText(
      "3 approved states · every path leads to a real file"
    );
    expect(
      godot.deliveries()[0]?.files.map(({ name, before }) => [name, before])
    ).toStrictEqual([
      ["ui_ready.png", "same"],
      ["brass_ui_kit.tres", "delivered"],
      ["ui_manifest.json", "delivered"],
    ]);
  });

  it("replaces an edited Theme only after it says what is lost", async () => {
    const godot = delivered();
    godot.edit("theme");
    mount(godot);
    await manifest();
    expect(summary()).toBe(
      "3 of 3 states have a file · brass_ui_kit.tres was edited"
    );
    await press("Replace edited brass_ui_kit.tres");
    await askedTo("Replace edited brass_ui_kit.tres?");
    expect(document.body.textContent).toContain(
      "A style that this replaces in brass_ui_kit.tres is then only in that copy."
    );
    await press("Replace edited brass_ui_kit.tres");
    await screen.findByText(
      "3 approved states · every path leads to a real file"
    );
    expect(starts(godot)).toStrictEqual([
      expect.objectContaining({ pieces: ["ready", "unavailable"] }),
    ]);
  });

  it("warns before it replaces a Theme that has more from Godot", async () => {
    const godot = delivered();
    godot.extendTheme();
    godot.slice("ready", kitMargins(12, 9));
    mount(godot);
    await manifest();
    await press("Deliver new margins");
    await askedTo("Update the Theme?");
    expect(document.body.textContent).toContain(
      "We keep a copy of the edited file"
    );
  });

  it("delivers a deleted Theme again", async () => {
    const godot = delivered();
    godot.edit("theme", "missing");
    mount(godot);
    await manifest();
    expect(row("Ready")[1]).toBe("Theme missing");
    expect(row("Unavailable")[1]).toBe("Theme missing");
    await press("Deliver brass_ui_kit.tres");
    await askedTo("Deliver brass_ui_kit.tres?");
    await press("Deliver brass_ui_kit.tres");
    await expect(
      screen.findByText("3 approved states · every path leads to a real file")
    ).resolves.toBeTruthy();
  });

  it("calls the Theme a Theme when a delivery stops at it", async () => {
    const godot = fakeUiKitGodot();
    godot.deliver(["ready", "waiting", "unavailable"], 3);
    mount(godot);
    await title("Delivery not finished");
    expect(rowNames()).toContain("brass_ui_kit/brass_ui_kit.tres");
    await press("Finish: write 2 files");
    await manifest();
  });

  it("explains a refused start and stays before the delivery", async () => {
    const godot = fakeUiKitGodot();
    godot.refuse("startGodotUiKit", "FILE_OCCUPIED");
    mount(godot);
    await prepare();
    await press("Deliver 5 files");
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(
      "Other files already use this UI kit's names in the delivery folder."
    );
    expect(button("Deliver 5 files")).toBeTruthy();
  });

  it("stays on the redelivery when the files changed meanwhile", async () => {
    const godot = delivered();
    godot.approve("waiting");
    mount(godot);
    await manifest();
    await press("Deliver Waiting");
    await askedTo("Redeliver Waiting?");
    godot.refuse("startGodotUiKit", "DELIVERY_CHANGED");
    await press("Redeliver Waiting");
    await screen.findByRole("alert");
    expect(button("Redeliver Waiting")).toBeTruthy();
  });

  it("leads back to the kit and the Library", async () => {
    mount(delivered());
    await manifest();
    await press("Brass UI Kit");
    expect(handleBack).toHaveBeenCalledOnce();
    await press("Library");
    expect(handleLeave).toHaveBeenCalledOnce();
  });
});
