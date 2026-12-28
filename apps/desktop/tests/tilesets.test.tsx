// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PlatformReview } from "../src/renderer/features/tilesets/ui/components/platform-review";
import { ProgressScreen } from "../src/renderer/features/tilesets/ui/components/progress-screen";
import { TextureReview } from "../src/renderer/features/tilesets/ui/components/texture-review";
import { TilesetRail } from "../src/renderer/features/tilesets/ui/components/tileset-rail";
import { draftProblem } from "../src/renderer/features/tilesets/ui/tileset-draft";
import type {
  PlatformCandidate,
  PlatformReviewView,
  SetCheck,
  TextureCandidate,
  TextureReviewView,
  TileAtlas,
  TilesetDraft,
} from "../src/renderer/features/tilesets/ui/tileset-models";
import { NewTileset } from "../src/renderer/features/tilesets/ui/tilesets-area";

/** What a screen reader says after the control's name. */
const descriptionOf = (element: HTMLElement) =>
  (element.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.querySelector(`#${CSS.escape(id)}`)?.textContent)
    .join(" ");
const valueOf = (element: HTMLElement) =>
  element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement
    ? element.value
    : undefined;

const draft: TilesetDraft = {
  kind: "platform",
  platform: { surface: "Grass", inside: "Soil", build: "hills" },
  texture: { ground: "", repeats: "every" },
  output: {
    tileSize: "64",
    customSize: "48",
    artType: "pixelArt",
    styleId: "",
    candidates: 4,
  },
};

function Form({
  initial = draft,
  ...props
}: { initial?: TilesetDraft } & Partial<ComponentProps<typeof NewTileset>>) {
  const [value, setValue] = useState(initial);
  const [example, setExample] = useState<"example" | "tiles">("example");
  return (
    <NewTileset
      draft={value}
      problem={draftProblem(value)}
      styles={[{ id: "", label: "No style" }]}
      submit={{ state: "ready" }}
      example={example}
      onExample={setExample}
      onChange={setValue}
      onSubmit={vi.fn<() => void>()}
      {...props}
    />
  );
}

const generate = (name: RegExp | string = /^Generate/u) =>
  screen.getByRole("button", { name });

function Texture({
  leftover = 0,
  sourceJumps = 64,
  edge = 64,
  made,
  onAction = vi.fn<ComponentProps<typeof TextureReview>["onAction"]>(),
}: {
  leftover?: number;
  sourceJumps?: number;
  edge?: number;
  made?: TextureCandidate["made"];
  onAction?: ComponentProps<typeof TextureReview>["onAction"];
}) {
  const [view, setView] = useState<TextureReviewView>({
    mode: "single",
    layout: "three",
    outline: true,
  });
  const tile = { src: "data:,", width: edge, height: edge };
  const slot: TextureCandidate = {
    state: "ready",
    slot: "S1",
    id: "C-1",
    label: "C-1",
    source: tile,
    prepared: tile,
    seams: { leftToRight: { source: sourceJumps, prepared: leftover } },
    made,
  };
  return (
    <TextureReview
      model={{
        name: "Grass",
        size: { width: edge, height: edge },
        repeats: "sideways",
        slots: [slot],
        selectedId: "C-1",
      }}
      view={view}
      onView={setView}
      onSelect={vi.fn<(id: string) => void>()}
      onAction={onAction}
    />
  );
}

describe("tilesets area", () => {
  afterEach(cleanup);

  describe("new tileset", () => {
    it("says what is missing until both materials are described", async () => {
      const user = userEvent.setup();
      const submit = vi.fn<() => void>();
      render(
        <Form
          initial={{ ...draft, platform: { ...draft.platform, surface: "" } }}
          onSubmit={submit}
        />
      );
      expect(descriptionOf(generate())).toBe(
        "Describe the surface to turn on Generate."
      );
      await user.type(
        screen.getByRole("textbox", { name: "Inside" }),
        " and stones{Enter}"
      );
      expect(submit).not.toHaveBeenCalled();

      await user.type(screen.getByRole("textbox", { name: "Surface" }), "Moss");
      await user.click(generate("Generate 4 tilesets"));
      expect(submit).toHaveBeenCalledOnce();
    });

    it("keeps Terrain visible but not selectable, with the reason", async () => {
      const user = userEvent.setup();
      render(<Form />);
      const terrain = screen.getByRole("button", { name: /^Terrain/u });
      expect(terrain.getAttribute("aria-disabled")).toBe("true");
      expect(terrain.textContent).toMatch(/Terrain is not available yet/u);
      await user.click(terrain);
      expect(
        screen
          .getByRole("button", { name: /^Platform/u })
          .getAttribute("aria-pressed")
      ).toBe("true");
    });

    it("keeps the words of each kind while the other one is open", async () => {
      const user = userEvent.setup();
      render(<Form />);
      await user.click(screen.getByRole("button", { name: /^Texture/u }));
      await user.type(
        screen.getByRole("textbox", { name: "Describe the ground" }),
        "Sand"
      );
      expect(
        generate("Generate 4 textures").getAttribute("aria-disabled")
      ).not.toBe("true");
      await user.click(screen.getByRole("button", { name: /^Platform/u }));
      expect(valueOf(screen.getByRole("textbox", { name: "Surface" }))).toBe(
        "Grass"
      );
      await user.click(screen.getByRole("button", { name: /^Texture/u }));
      expect(
        valueOf(screen.getByRole("textbox", { name: "Describe the ground" }))
      ).toBe("Sand");
    });

    it("switches the example to 47 tiles when thin pieces are added", async () => {
      const user = userEvent.setup();
      render(<Form />);
      await user.click(
        screen.getByRole("button", { name: "Add thin pieces · 47 tiles" })
      );
      expect(screen.getByText(/47 tiles, 64 × 64 local/u)).toBeTruthy();
      await user.click(screen.getByRole("button", { name: "47 tiles" }));
      expect(
        screen.getByRole("heading", { name: "The 47 tiles you get" })
      ).toBeTruthy();
    });

    it("refuses a custom size the core can't make", async () => {
      const user = userEvent.setup();
      render(<Form />);
      await user.click(screen.getByRole("button", { name: "Custom" }));
      const size = screen.getByRole("textbox", { name: "Custom size" });
      await user.clear(size);
      await user.type(size, "300");
      expect(size.getAttribute("aria-invalid")).toBe("true");
      expect(descriptionOf(generate())).toBe(
        "Enter a tile size from 16 to 128."
      );
      await user.clear(size);
      await user.type(size, "48");
      expect(size.getAttribute("aria-invalid")).toBeNull();
      expect(screen.getByText(/48 × 48 local/u)).toBeTruthy();
    });

    it("explains a blocked send and a failed one", () => {
      render(
        <Form
          submit={{ state: "blocked", reason: "You are offline." }}
          error="The requests could not start."
        />
      );
      expect(generate().getAttribute("aria-disabled")).toBe("true");
      expect(descriptionOf(generate())).toBe("You are offline.");
      expect(screen.getByRole("alert").textContent).toContain(
        "The requests could not start."
      );
    });
  });

  describe("tileset list", () => {
    it("offers a retry when the list can't be read", async () => {
      const user = userEvent.setup();
      const onRetry = vi.fn<() => void>();
      render(
        <TilesetRail
          model={{ state: "failed", onRetry }}
          drafting={false}
          onSelect={vi.fn<(id: string) => void>()}
          onCreate={vi.fn<() => void>()}
        />
      );
      expect(screen.getByRole("alert").textContent).toContain(
        "could not be read"
      );
      await user.click(screen.getByRole("button", { name: "Try again" }));
      expect(onRetry).toHaveBeenCalledOnce();
    });

    it("marks the open tileset and opens another from the keyboard", async () => {
      const user = userEvent.setup();
      const onSelect = vi.fn<(id: string) => void>();
      const size = { width: 64, height: 64 };
      render(
        <TilesetRail
          model={{
            state: "ready",
            selectedId: "a",
            items: ["a", "b"].map((id) => ({
              id,
              name: `Grass ${id}`,
              kind: "texture",
              size,
              thumbnail: null,
              status: { state: "approved" },
            })),
          }}
          drafting
          onSelect={onSelect}
          onCreate={vi.fn<() => void>()}
        />
      );
      expect(
        screen
          .getByRole("button", { name: /Grass a/u })
          .getAttribute("aria-current")
      ).toBe("true");
      expect(
        descriptionOf(screen.getByRole("button", { name: "New tileset" }))
      ).toBe("The new tileset is already open.");
      screen.getByRole("button", { name: /Grass b/u }).focus();
      await user.keyboard("{Enter}");
      expect(onSelect).toHaveBeenCalledWith("b");
    });
  });

  const atlas: TileAtlas = {
    src: "data:,",
    width: 136,
    height: 64,
    tile: { width: 64, height: 64 },
    pitch: 68,
    columns: 2,
  };
  const passes: SetCheck = { state: "complete", joins: 4 };
  const candidate = (
    slot: string,
    label: string,
    check: SetCheck = passes
  ): PlatformCandidate => ({
    state: "ready",
    slot,
    id: label,
    label,
    atlas,
    cover: 1,
    check,
  });
  const breaks: SetCheck = {
    state: "breaks",
    joins: 4,
    breaks: [{ tile: 1, neighbour: 2, side: "right" }],
  };
  const gap: SetCheck = {
    state: "missing",
    missing: [{ tile: 2, reason: "Walls need it.", fillable: true }],
  };

  type Review = ComponentProps<typeof PlatformReview>;
  const reviewSlots: Review["model"]["slots"] = [
    candidate("S1", "C-1"),
    candidate("S2", "C-2", breaks),
    candidate("S3", "C-3", gap),
    { slot: "S4", state: "failed", reason: "No picture." },
  ];
  function Platform({
    selected = "C-1",
    slots = reviewSlots,
    replacement,
    ...props
  }: {
    selected?: string;
    slots?: Review["model"]["slots"];
    replacement?: Review["model"]["replacement"];
  } & Pick<Partial<Review>, "status" | "onAction" | "onProgress">) {
    const [view, setView] = useState<PlatformReviewView>({
      mode: "single",
      ground: "sample",
      extra: "split",
      selection: { tile: 1, place: 0 },
    });
    const [selectedId, setSelectedId] = useState(selected);
    return (
      <PlatformReview
        model={{
          name: "Hills",
          tiles: [
            { number: 1, description: "Open on the left" },
            { number: 2, description: "Open on the right" },
          ],
          sample: [
            [1, 2, null, 1],
            [null, null, null, 2],
          ],
          shuffled: [[1, 2]],
          slots,
          replacement,
          selectedId,
        }}
        view={view}
        onView={setView}
        onSelect={setSelectedId}
        onAction={vi.fn<Review["onAction"]>()}
        {...props}
      />
    );
  }

  describe("platform review", () => {
    it("lets the keyboard pick each tile and walk through its places", async () => {
      const user = userEvent.setup();
      render(<Platform />);
      const dock = screen.getByRole("group", { name: "Tiles in the set" });
      within(dock)
        .getByRole("button", { name: "Tile 1, open on the left" })
        .focus();
      await user.keyboard("{ArrowRight}{Enter}");
      const subject = screen.getByRole("region", { name: "Selected tile" });
      expect(subject.textContent).toContain("Tile 2");
      expect(subject.textContent).toContain("Place 1 of 2");
      await user.keyboard("{Enter}");
      expect(subject.textContent).toContain("Place 2 of 2");
    });

    it("counts places again on the shuffled ground", async () => {
      const user = userEvent.setup();
      render(<Platform />);
      expect(screen.getByText("Place 1 of 2")).toBeTruthy();
      await user.click(screen.getByRole("button", { name: "Shuffled" }));
      expect(screen.getByText("Place 1 of 1")).toBeTruthy();
      expect(screen.getByText("All 2 tiles are on this ground")).toBeTruthy();
    });

    it("offers a fill, not an approval, while a tile is missing", async () => {
      const user = userEvent.setup();
      const onAction = vi.fn<Review["onAction"]>();
      render(
        <Platform
          selected="C-3"
          status={{ aiUnavailable: "You are offline." }}
          onAction={onAction}
        />
      );
      expect(screen.queryByRole("button", { name: /^Approve/u })).toBeNull();
      expect(
        screen.getByText("1 tile missing, needed in 2 places")
      ).toBeTruthy();
      expect(
        descriptionOf(
          screen.getByRole("button", { name: "Make this candidate again" })
        )
      ).toBe("You are offline.");
      await user.click(screen.getByRole("button", { name: "Fill tile 2" }));
      expect(onAction).toHaveBeenCalledWith(
        "fill",
        expect.objectContaining({ id: "C-3" })
      );
    });

    it("asks for a new candidate when no other tile holds a missing one", () => {
      render(
        <Platform
          selected="C-3"
          slots={[
            candidate("S1", "C-3", {
              state: "missing",
              missing: [
                { tile: 1, reason: "Half of tile 2.", fillable: true },
                { tile: 2, reason: "Nobody has it.", fillable: false },
              ],
            }),
          ]}
        />
      );
      expect(screen.queryByRole("button", { name: /^Fill/u })).toBeNull();
      expect(
        screen.getByRole("button", { name: "Make this candidate again" })
      ).toBeTruthy();
      expect(
        screen.getByText(/No other tile holds the parts of tile 2/u)
      ).toBeTruthy();
    });

    it("goes to the place where a broken join is, on the ground that has it", async () => {
      const user = userEvent.setup();
      render(
        <Platform
          slots={[
            candidate("S1", "C-1", {
              state: "breaks",
              joins: 4,
              breaks: [{ tile: 1, neighbour: 2, side: "below" }],
            }),
          ]}
        />
      );
      const broken = { name: "Tile 1 above tile 2" };
      await user.click(screen.getByRole("button", broken));
      expect(screen.getByText("Place 2 of 2")).toBeTruthy();
      await user.click(screen.getByRole("button", { name: "Shuffled" }));
      expect(
        screen.getByText("The joins that break are not on this ground")
      ).toBeTruthy();
      await user.click(screen.getByRole("button", broken));
      expect(
        screen
          .getByRole("button", { name: "Sample ground" })
          .getAttribute("aria-pressed")
      ).toBe("true");
      expect(screen.getByText("Place 2 of 2")).toBeTruthy();
    });

    it("shows the ground around a broken join that neither ground has", async () => {
      const user = userEvent.setup();
      render(
        <Platform
          slots={[
            candidate("S1", "C-1", {
              state: "breaks",
              joins: 4,
              breaks: [{ tile: 9, neighbour: 14, side: "below" }],
            }),
            candidate("S2", "C-2"),
          ]}
        />
      );
      const around = { name: "Around tiles 9 and 14" };
      await user.click(
        screen.getByRole("button", { name: "Tile 9 above tile 14" })
      );
      expect(
        screen.getByRole("button", around).getAttribute("aria-pressed")
      ).toBe("true");
      expect(screen.getByText("A line shows in 1 place")).toBeTruthy();
      expect(
        document.querySelectorAll('.tilesets-sample-break[data-side="below"]')
      ).toHaveLength(1);
      await user.click(screen.getByRole("button", { name: "Sample ground" }));
      expect(screen.queryByRole("button", around)).toBeNull();
      expect(
        screen.getByText("The joins that break are not on this ground")
      ).toBeTruthy();
    });

    it.each([
      [undefined, "Make this candidate again", "remake"],
      [{ step: "edit", from: "C-1" }, "Undo the edits", "undo"],
      [{ step: "extraTiles", from: "C-1" }, "Remove extra tiles", "undo"],
    ] as const)(
      "offers a way out of a broken join that works (%o)",
      async (made, name, action) => {
        const user = userEvent.setup();
        const onAction = vi.fn<Review["onAction"]>();
        render(
          <Platform
            slots={[{ ...candidate("S1", "C-9", breaks), made }]}
            onAction={onAction}
          />
        );
        // The Editor can only erase, and a hole is a break too.
        expect(
          screen.queryByRole("button", { name: "Open in Editor" })
        ).toBeNull();
        await user.click(screen.getByRole("button", { name }));
        expect(onAction).toHaveBeenCalledWith(
          action,
          expect.objectContaining({ id: "C-9" })
        );
      }
    );

    it("takes back an edit that left a tile no one can fill", () => {
      render(
        <Platform
          replacement={{ current: "R1", next: "R2" }}
          slots={[
            {
              ...candidate("S1", "C-9", {
                state: "missing",
                missing: [{ tile: 2, reason: "Nobody.", fillable: false }],
              }),
              made: { step: "edit", from: "R1" },
            },
          ]}
        />
      );
      expect(
        screen.getByRole("button", { name: "Undo the edits" })
      ).toBeTruthy();
      expect(screen.queryByText(/Editor/u)).toBeNull();
    });

    it("counts thin pieces as added, not as filled", () => {
      const thin = Array.from({ length: 24 }, (_, index) => ({
        tile: 24 + index,
        origin: "Copied from tile 1",
      }));
      const { unmount } = render(
        <Platform
          slots={[
            candidate("S1", "C-1", {
              state: "filled",
              joins: 338,
              tiles: [],
              thin,
            }),
          ]}
        />
      );
      expect(screen.getByText("24 thin pieces added")).toBeTruthy();
      expect(screen.getByText("24 thin pieces")).toBeTruthy();
      expect(screen.queryByText(/tiles? filled/u)).toBeNull();
      unmount();
      render(
        <Platform
          slots={[
            candidate("S1", "C-1", {
              state: "filled",
              joins: 338,
              tiles: [{ tile: 2, origin: "Copied from tile 1" }],
              thin,
            }),
          ]}
        />
      );
      expect(screen.getByText("Tile 2 filled")).toBeTruthy();
      expect(screen.getByText("Tile 2 filled in 2 places")).toBeTruthy();
    });

    it("lists the tiles with art on an open side and goes to them", async () => {
      const user = userEvent.setup();
      render(
        <Platform
          slots={[
            candidate("S1", "C-1", {
              state: "breaks",
              joins: 4,
              breaks: [],
              blockedSides: [2],
            }),
          ]}
        />
      );
      const list = screen.getByRole("region", {
        name: "Sides that are not clear",
      });
      await user.click(within(list).getByRole("button", { name: /Tile 2/u }));
      expect(
        screen.getByRole("region", { name: "Selected tile" }).textContent
      ).toContain("Tile 2");
      expect(
        within(
          screen.getByRole("group", { name: "Tiles in the set" })
        ).getByRole("button", { name: /open side is not clear/u })
      ).toBeTruthy();
    });

    it("names the sides that are blocked and approves them as they are", () => {
      render(
        <Platform
          slots={[
            candidate("S1", "C-1", {
              state: "breaks",
              joins: 4,
              breaks: [],
              blockedSides: [1, 2],
            }),
          ]}
          replacement={{ current: "R1", next: "R2" }}
        />
      );
      expect(screen.getByText("2 blocked")).toBeTruthy();
      expect(screen.getByText("4 of 4")).toBeTruthy();
      expect(
        screen.getByRole("button", { name: "Approve C-1 as it is" })
      ).toBeTruthy();
      expect(
        screen.getByText(
          "Replaces R1 as R2. Saves all 2 tiles as one set, with the 2 tiles with art on an open side."
        )
      ).toBeTruthy();
    });

    it("offers a new request for a picture that can't be cut", async () => {
      const user = userEvent.setup();
      const onAction = vi.fn<Review["onAction"]>();
      render(
        <Platform
          slots={[
            { slot: "S1", state: "unreadable", id: "C-9", label: "C-9" },
            candidate("S2", "C-1"),
          ]}
          selected="C-9"
          onAction={onAction}
        />
      );
      expect(screen.getByRole("alert").textContent).toContain(
        "Can't be cut into tiles"
      );
      expect(screen.queryByRole("button", { name: /^Approve/u })).toBeNull();
      await user.click(
        screen.getByRole("button", { name: "Make this candidate again" })
      );
      expect(onAction).toHaveBeenCalledWith(
        "remake",
        expect.objectContaining({ id: "C-9" })
      );
    });

    it("lists the joins that break and jumps to their tile", async () => {
      const user = userEvent.setup();
      render(<Platform selected="C-2" />);
      expect(screen.getByText("3 of 4")).toBeTruthy();
      await user.click(
        screen.getByRole("button", { name: "Tile 1 beside tile 2" })
      );
      expect(
        screen.getByRole("region", { name: "Selected tile" }).textContent
      ).toContain("Tile 1");
    });

    it("compares ready candidates and ignores a failed slot", async () => {
      const user = userEvent.setup();
      render(<Platform />);
      const strip = screen.getByRole("group", { name: "Candidate" });
      await user.click(within(strip).getByRole("button", { name: /S4/u }));
      expect(screen.getByRole("heading", { name: "Review C-1" })).toBeTruthy();
      await user.click(screen.getByRole("button", { name: "Compare" }));
      await user.click(
        within(
          screen.getByRole("list", { name: "Compare candidates" })
        ).getByRole("button", {
          name: /C-2/u,
        })
      );
      expect(
        screen.getByRole("complementary", { name: "S2 · C-2 · Set check" })
      ).toBeTruthy();
    });

    it("shows why approving failed", () => {
      render(<Platform status={{ error: "The set could not be saved." }} />);
      expect(screen.getByRole("alert").textContent).toContain(
        "The set could not be saved."
      );
    });
  });

  const picture = { src: "data:,", width: 64, height: 64 };
  describe("texture review", () => {
    it("reports source seams from the edge measurements", () => {
      const view = render(<Texture sourceJumps={0} />);
      expect(screen.getByText("Copies meet without edge jumps")).toBeTruthy();
      view.rerender(<Texture sourceJumps={12} />);
      expect(
        screen.getByText("Edge pixels jump where copies meet")
      ).toBeTruthy();
    });

    it("switches layouts and only offers the outline on repeated copies", async () => {
      const user = userEvent.setup();
      render(<Texture />);
      const outline = screen.getByRole("switch", { name: "Outline one tile" });
      expect(outline.getAttribute("aria-checked")).toBe("true");
      outline.focus();
      await user.keyboard(" ");
      expect(outline.getAttribute("aria-checked")).toBe("false");
      await user.click(screen.getByRole("button", { name: "1 tile" }));
      expect(screen.queryByRole("switch")).toBeNull();
      expect(screen.getByText("6×")).toBeTruthy();
      expect(screen.queryByText("Top to bottom")).toBeNull();
    });

    it.each([
      [16, ["24×", "8×", "4×"], ["8×", "4×", "4×"]],
      [48, ["8×", "2×", "1:1"], ["2×", "1:1", "1:1"]],
      [64, ["6×", "2×", "1:1"], ["2×", "1:1", "1:1"]],
      [97, ["3×", "1:1", "1:1"], ["1:1", "1:1", "1:1"]],
      [128, ["3×", "1:1", "1:1"], ["1:1", "1/2×", "1:1"]],
      [512, ["1/2×", "1/4×", "1/4×"], ["1/4×", "1/8×", "1/4×"]],
    ])(
      "draws a %i px tile at a whole zoom and names it",
      async (edge, single, compared) => {
        const user = userEvent.setup();
        render(<Texture edge={edge} />);
        const zooms = async () => {
          const shown: (string | undefined)[] = [];
          for (const name of ["1 tile", "3 × 3", "Fill"]) {
            // oxlint-disable-next-line no-await-in-loop -- One layout is open at a time.
            await user.click(screen.getByRole("button", { name }));
            shown.push(
              screen.getByRole("group", { name: "Tile layout" })
                .nextElementSibling?.firstElementChild?.textContent ?? undefined
            );
          }
          return shown;
        };
        await expect(zooms()).resolves.toStrictEqual(single);
        await user.click(screen.getByRole("button", { name: "Compare" }));
        await expect(zooms()).resolves.toStrictEqual(compared);
      }
    );

    it.each([
      [undefined, "Make this candidate again", "remake"],
      [{ step: "edit", from: "C-1" }, "Undo the edits", "undo"],
    ] as const)(
      "offers a way out of a line that works (%o)",
      async (made, name, action) => {
        const user = userEvent.setup();
        const onAction =
          vi.fn<ComponentProps<typeof TextureReview>["onAction"]>();
        render(<Texture leftover={12} made={made} onAction={onAction} />);
        expect(
          screen.queryByRole("button", { name: "Open in Editor" })
        ).toBeNull();
        await user.click(screen.getByRole("button", { name }));
        expect(onAction).toHaveBeenCalledWith(
          action,
          expect.objectContaining({ id: "C-1" })
        );
      }
    );

    it("approves a tile that still shows a line only as it is", async () => {
      const user = userEvent.setup();
      const onAction =
        vi.fn<ComponentProps<typeof TextureReview>["onAction"]>();
      render(<Texture leftover={12} onAction={onAction} />);
      expect(
        screen.queryByRole("button", { name: "Approve prepared C-1" })
      ).toBeNull();
      await user.click(
        screen.getByRole("button", { name: "Approve C-1 as it is" })
      );
      expect(onAction).toHaveBeenCalledWith(
        "approve",
        expect.objectContaining({ id: "C-1" })
      );
      expect(
        screen.getByText(/with the 12 pixels that still jump/u)
      ).toBeTruthy();
    });
  });

  describe("candidates in progress", () => {
    it("stops what is open, reviews what is ready and retries a failure", async () => {
      const user = userEvent.setup();
      const onReview = vi.fn<(id: string) => void>();
      const onStop = vi.fn<() => void>();
      const onRetry = vi.fn<() => void>();
      render(
        <ProgressScreen
          model={{
            name: "Grass",
            kind: "texture",
            slots: [
              {
                slot: "S1",
                state: "ready",
                id: "C-1",
                label: "C-1",
                picture: { kind: "texture", picture },
              },
              {
                slot: "S2",
                state: "failed",
                reason: "No picture.",
                retry: { handleRetry: onRetry },
              },
              { slot: "S3", state: "drawing", startedAt: "14:06" },
              { slot: "S4", state: "waiting", after: "S3" },
            ],
            facts: [],
          }}
          onSelect={vi.fn<(id: string) => void>()}
          onReview={onReview}
          onStop={onStop}
        />
      );
      await user.click(screen.getByRole("button", { name: "Review C-1" }));
      await user.click(screen.getByRole("button", { name: "Stop S3 and S4" }));
      await user.click(screen.getByRole("button", { name: "Try S2 again" }));
      expect(onReview).toHaveBeenCalledWith("C-1");
      expect(onStop).toHaveBeenCalledOnce();
      expect(onRetry).toHaveBeenCalledOnce();
    });
  });
});
