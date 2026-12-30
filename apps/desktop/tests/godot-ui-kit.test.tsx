// @vitest-environment jsdom
import { godotUiKitViewSchema } from "@gameartcraft/contracts";
import type {
  contract,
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
import type { CoreQueryUtils } from "../src/renderer/ipc/client";
import { fakeUiKitGodot, kitIds, kitPicture } from "./godot-ui-kit-fake";
import type { FakeUiKitGodot } from "./godot-ui-kit-fake";

type Client = ContractRouterClient<typeof contract>;

const handleBack = vi.fn<() => void>();
const handleLeave = vi.fn<() => void>();
const handleReview = vi.fn<(piece: UiKitPiece) => void>();
const openPicture = vi.fn<(input: GodotUiKitFileInput) => Promise<boolean>>();

const answer =
  <I, O>(run: (input: I) => O) =>
  async (input: I) => {
    await Promise.resolve();
    return run(input);
  };

function mount(godot: FakeUiKitGodot, opens = true) {
  openPicture.mockResolvedValue(opens);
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
const starts = ({ calls }: FakeUiKitGodot) =>
  calls
    .filter(({ name }) => name === "startGodotUiKit")
    .map(({ input }) => input);

const path = (piece: UiKitPiece) =>
  `res://gameartcraft/brass_ui_kit/ui_${piece}.png`;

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
    expect(["Ready", "Unavailable", "Waiting"].map(row)).toStrictEqual([
      [path("ready"), "Your game", "Found"],
      [path("unavailable"), "Your game", "Found"],
      [path("waiting"), "Your game", "Found"],
    ]);
    for (const piece of ["ready", "unavailable", "waiting"] as const) {
      button(`Open file ui_${piece}.png`).focus();
      // oxlint-disable-next-line eslint/no-await-in-loop -- A person opens one file after another.
      await userEvent.keyboard("{Enter}");
      expect(openPicture).toHaveBeenLastCalledWith({ ...kitIds, piece });
    }
    expect(screen.queryByRole("alert")).toBeNull();
    expect(document.body.textContent).not.toContain("Theme");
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

  it("says that nothing is there before the first delivery, then delivers all of it", async () => {
    const godot = fakeUiKitGodot();
    mount(godot);
    await manifest();
    expect(summary()).toBe("0 of 3 states have a file · 3 are missing");
    await userEvent.click(screen.getByRole("tab", { name: "Manifest file" }));
    expect(screen.getByText(/The first delivery writes it\./u)).toBeTruthy();
    await press("Deliver 3 pictures");
    await screen.findByText(
      "3 approved states · every path leads to a real file"
    );
    expect(starts(godot)).toStrictEqual([
      {
        ...kitIds,
        pieces: ["ready", "unavailable", "waiting"],
        replaces: null,
        seen: "seen-0",
      },
    ]);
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

  it("delivers the one approved state that has no file", async () => {
    const godot = fakeUiKitGodot({ approved: ["ready", "unavailable"] });
    const first = godot.deliver(["ready"]);
    mount(godot);
    await manifest();
    await press("Deliver Unavailable");
    await screen.findByText("2 of 3 states have a file · 1 is missing");
    expect(starts(godot)).toStrictEqual([
      expect.objectContaining({ pieces: ["unavailable"], replaces: first }),
    ]);
    // Nothing is left to deliver, so the review is the next step.
    expect(screen.queryByRole("button", { name: /^Deliver /u })).toBeNull();
  });

  it("redelivers one changed state and leaves the other rows alone", async () => {
    const godot = delivered();
    godot.approve("waiting");
    mount(godot);
    await manifest();
    expect(summary()).toBe("3 of 3 states have a file · 1 changed");
    expect(row("Waiting")).toStrictEqual([
      path("waiting"),
      "Your game",
      "Changed",
    ]);
    await press("Deliver Waiting");
    await title("Waiting updated");
    expect(starts(godot)).toStrictEqual([
      expect.objectContaining({ pieces: ["waiting"] }),
    ]);
    expect(rowNames()).toStrictEqual(["Waiting", "Ready", "Unavailable"]);
    expect(["Waiting", "Ready", "Unavailable"].map(row)).toStrictEqual([
      [path("waiting"), "E-0E12 · A-0A33/R2", "Updated"],
      [path("ready"), "E-0E10 · A-0A31/R1", "Same"],
      [path("unavailable"), "E-0E10 · A-0A32/R1", "Same"],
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
    const now = await screen.findByRole("img", { name: "Waiting on disk now" });
    expect(now.getAttribute("src")).toContain(
      kitPicture("waiting", 2).revision.revisionId
    );
    expect(
      screen.getByRole("img", { name: "Waiting before" }).getAttribute("src")
    ).toContain(kitPicture("waiting", 1).revision.revisionId);
    await press("Back to asset manifest");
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

  it("tells what happens to an edited file before it is replaced", async () => {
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
    await press("Replace edited Waiting");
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

  it("explains a refused start and stays on the manifest", async () => {
    const godot = fakeUiKitGodot();
    godot.refuse("startGodotUiKit", "FILE_OCCUPIED");
    mount(godot);
    await manifest();
    await press("Deliver 3 pictures");
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(
      "Other files already use this UI kit's names in the delivery folder."
    );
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
