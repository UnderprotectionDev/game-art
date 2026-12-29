// @vitest-environment jsdom
import { clipMatchSchema } from "@gameartcraft/contracts";
import type { ClipMatch, contract } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import examples from "../../../packages/contracts/tests/fixtures/character-clips.json";
import { CharacterProvider } from "../src/renderer/features/characters/ui/character-env";
import type { CharacterModel } from "../src/renderer/features/characters/ui/character-model";
import { ClipPaletteMatch } from "../src/renderer/features/characters/ui/palette/clip-palette-match";
import { paperClip } from "./clip-editor-fake";

type Client = ContractRouterClient<typeof contract>;
type Characters = Client["characters"];

const png = "data:image/png;base64,AA==";
const [example] = examples.matches;
const teal: ClipMatch = clipMatchSchema.parse({
  ...example,
  pictures: example?.pictures.map((name) => ({ name, now: png, after: png })),
});
/** Only the teal group, as the design draws it. */
const cloak: ClipMatch = { ...teal, groups: teal.groups.slice(0, 1) };
const saved = { jobId: crypto.randomUUID(), resultId: crypto.randomUUID() };

const subject = {
  assetId: crypto.randomUUID(),
  name: "Knight",
  revision: "R1",
  label: "A-0001/R1",
  entry: {
    resultId: "knight",
    sourceId: "knight",
    imagePath: "knight.png",
    recordPath: "knight.json",
    approvedRevision: {
      assetId: "knight",
      revisionId: "knight",
      sourceId: "knight",
      sha256: "0".repeat(64),
    },
    revisionResult: {
      resultId: "knight",
      sourceId: "knight",
      imagePath: "knight.png",
      recordPath: "knight.json",
      sha256: "0".repeat(64),
      hasAlpha: true,
      width: 64,
      height: 64,
    },
  },
};

function mount({
  match = cloak,
  previewMatch = vi.fn<Characters["previewMatch"]>().mockResolvedValue(match),
  saveMatch = vi.fn<Characters["saveMatch"]>().mockResolvedValue(saved),
}: {
  match?: ClipMatch;
  previewMatch?: Characters["previewMatch"];
  saveMatch?: Characters["saveMatch"];
} = {}) {
  const unexpected = vi.fn<() => never>(() => {
    throw new Error("The match only previews and saves");
  });
  const clip = paperClip();
  const server: {
    clips: Client["clips"];
    library: Client["library"];
    assets: Pick<Client["assets"], "approvedRevisionPreview">;
    jobs: Pick<Client["jobs"], "list" | "preview">;
    characters: Pick<
      Characters,
      | "list"
      | "link"
      | "unlink"
      | "views"
      | "viewPreview"
      | "clips"
      | "previewMatch"
      | "saveMatch"
    >;
  } = {
    clips: {
      open: async () => await Promise.resolve(clip.open()),
      list: unexpected,
      edit: unexpected,
      approve: unexpected,
      spriteSheet: unexpected,
    },
    library: {
      catalogNeedsRebuild: unexpected,
      saveAssetTags: unexpected,
      list: unexpected,
      preview: unexpected,
      record: unexpected,
    },
    assets: { approvedRevisionPreview: unexpected },
    jobs: { list: unexpected, preview: unexpected },
    characters: {
      list: unexpected,
      link: unexpected,
      unlink: unexpected,
      views: unexpected,
      viewPreview: unexpected,
      clips: unexpected,
      previewMatch,
      saveMatch,
    },
  };
  const orpc = createTanstackQueryUtils(server);
  const onBack = vi.fn<() => void>();
  const onReview = vi.fn<(jobId: string, resultId: string) => void>();
  const model: CharacterModel = {
    subject,
    card: "read",
    links: [],
    clipsRead: true,
    animations: [],
    waiting: [],
  };
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CharacterProvider
        value={{ orpc, projectId: crypto.randomUUID(), model }}
      >
        <ClipPaletteMatch
          characterAssetId={subject.assetId}
          action="Walk"
          facing="nw"
          onBack={onBack}
          onReview={onReview}
        />
      </CharacterProvider>
    </QueryClientProvider>
  );
  return { user: userEvent.setup(), previewMatch, saveMatch, onBack, onReview };
}

const saveButton = () =>
  screen.getByRole("button", { name: "Save as new candidate" });
const seedNote = (description: string) =>
  screen.getByRole("textbox", { name: "Local Seed", description });
const disabled = (button: HTMLElement) =>
  button.getAttribute("aria-disabled") === "true";
const fail = (code: string) =>
  new ORPCError(code, { defined: true, message: code });

describe("Clip palette match", () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("shows the clip as it is and matched, with what the core compared", async () => {
    mount();
    const heading = await screen.findByRole("heading", {
      name: "Match the teal colour",
    });
    expect(document.activeElement).toBe(heading);
    expect(
      screen
        .getAllByRole("img", { name: /North-west walk, frame/u })
        .map((picture) => picture.getAttribute("aria-label")?.split(",")[0])
    ).toStrictEqual(["Now", "After"]);
    const side = screen.getByRole("complementary", { name: "Colour match" });
    expect(side.textContent).toContain("all 8 frames");
    expect(side.textContent).toContain("Red, greyAlready match");
    expect(
      within(side)
        .getAllByRole("definition")
        .map((check) => check.textContent)
    ).toStrictEqual(["Same", "Same", "Untouched"]);
  });

  it("names the approved directions the colours come from", async () => {
    mount();
    const sources = await screen.findByRole("region", {
      name: "Approved directions",
    });
    expect(sources.textContent).toContain(
      "Colours come from these two approved walks"
    );
    expect(
      within(sources)
        .getAllByRole("listitem")
        .map((source) => source.textContent)
    ).toStrictEqual(["N", "NE"]);
  });

  it("saves the shown match under the user's name and opens its review", async () => {
    const { user, saveMatch, onReview } = mount();
    await user.type(
      await screen.findByRole("textbox", { name: "Name of the teal colours" }),
      "Cloak"
    );
    expect(
      screen.getByRole("heading", { name: "Match the cloak colour" })
    ).toBeTruthy();
    expect(screen.getByText("Teal cloak")).toBeTruthy();
    await user.click(saveButton());
    expect(saveMatch).toHaveBeenCalledWith(
      expect.objectContaining({
        expectedSha256: cloak.sha256,
        names: [{ family: "teal", name: "Cloak" }],
      }),
      expect.anything()
    );
    expect(onReview).toHaveBeenCalledWith(saved.jobId, saved.resultId);
  });

  it("lets the user pick a colour the other directions share", async () => {
    const { user, previewMatch } = mount({ match: teal });
    const tan = await screen.findByRole("checkbox", {
      name: "Match the tan colours",
    });
    expect(tan.getAttribute("aria-checked")).toBe("false");
    tan.focus();
    await user.keyboard(" ");
    const found = await screen.findByRole("heading", {
      name: "Match two colours",
    });
    expect(found).toBeTruthy();
    expect(previewMatch).toHaveBeenLastCalledWith(
      expect.objectContaining({ families: ["teal", "tan"] }),
      expect.anything()
    );
  });

  it("can't save without a picked colour", async () => {
    const { user, saveMatch } = mount();
    await user.click(
      await screen.findByRole("checkbox", { name: "Match the teal colours" })
    );
    const found = await screen.findByText("Pick a colour to match.");
    expect(found).toBeTruthy();
    expect(disabled(saveButton())).toBeTruthy();
    await user.click(saveButton());
    expect(saveMatch).not.toHaveBeenCalled();
  });

  it("previews every valid Local Seed and refuses other text", async () => {
    const { user, previewMatch } = mount({
      match: { ...cloak, seedMatters: true },
    });
    const seed = await screen.findByRole("textbox", { name: "Local Seed" });
    expect(seedNote("Same number, same result.")).toBe(seed);
    await user.click(
      screen.getByRole("button", { name: "Try another number" })
    );
    expect(previewMatch).toHaveBeenLastCalledWith(
      expect.objectContaining({ seed: "2" }),
      expect.anything()
    );
    await user.type(seed, "x");
    expect(seedNote("Type a whole number.")).toBe(seed);
    expect(disabled(saveButton())).toBeTruthy();
  });

  it("says when every number gives the same result", async () => {
    mount();
    await screen.findByRole("textbox", { name: "Local Seed" });
    expect(seedNote("Every number gives this result.")).toBeTruthy();
  });

  it("has nothing to do when every colour is approved already", async () => {
    mount({ match: { ...cloak, groups: [] } });
    const found = await screen.findByText(
      "Nothing to change. The approved directions have all of these colours."
    );
    expect(found).toBeTruthy();
    expect(disabled(saveButton())).toBeTruthy();
  });

  it("asks for another approved direction first", async () => {
    mount({ match: { ...cloak, groups: [], references: [] } });
    const found = await screen.findByRole("heading", {
      name: "No other approved walk yet",
    });
    expect(found).toBeTruthy();
    expect(disabled(saveButton())).toBeTruthy();
  });

  it("never saves a match that failed a check", async () => {
    const checks = { ...cloak.checks, shape: false };
    mount({ match: { ...cloak, checks } });
    const found = await screen.findByText("Changed");
    expect(found).toBeTruthy();
    expect(disabled(saveButton())).toBeTruthy();
  });

  it("reads the comparison again after an error", async () => {
    const { user } = mount({
      previewMatch: vi
        .fn<Characters["previewMatch"]>()
        .mockRejectedValueOnce(fail("CLIP_BEING_MADE"))
        .mockResolvedValue(cloak),
    });
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("This direction is being made again.");
    await user.click(screen.getByRole("button", { name: "Retry" }));
    const found = await screen.findByText("Blue, like the others");
    expect(found).toBeTruthy();
  });

  it("repeats a failed save as the same action", async () => {
    const saveMatch = vi
      .fn<Characters["saveMatch"]>()
      .mockRejectedValueOnce(fail("DISK_FULL"))
      .mockResolvedValue(saved);
    const { user, onReview } = mount({ saveMatch });
    await screen.findByText("Blue, like the others");
    await user.click(saveButton());
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("The disk is full.");
    await user.click(saveButton());
    const [first, second] = saveMatch.mock.calls.map(([input]) => input);
    expect(second).toStrictEqual(first);
    expect(onReview).toHaveBeenCalledOnce();
  });

  it("shows the new preview when the clip changed before the save", async () => {
    const changed = { ...cloak, sha256: "cd".repeat(32) };
    const previewMatch = vi
      .fn<Characters["previewMatch"]>()
      .mockResolvedValueOnce(cloak)
      .mockResolvedValue(changed);
    const saveMatch = vi
      .fn<Characters["saveMatch"]>()
      .mockRejectedValueOnce(fail("CLIP_CHANGED"))
      .mockResolvedValue(saved);
    const { user } = mount({ previewMatch, saveMatch });
    await screen.findByText("Blue, like the others");
    await user.click(saveButton());
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(
      "The clip changed. Check the new preview, then save again."
    );
    await user.click(saveButton());
    expect(saveMatch).toHaveBeenLastCalledWith(
      expect.objectContaining({ expectedSha256: changed.sha256 }),
      expect.anything()
    );
  });

  it("waits for a running save", async () => {
    const running = Promise.withResolvers<typeof saved>();
    const { user } = mount({
      saveMatch: vi
        .fn<Characters["saveMatch"]>()
        .mockReturnValue(running.promise),
    });
    await screen.findByText("Blue, like the others");
    await user.click(saveButton());
    expect(
      disabled(screen.getByRole("button", { name: "Saving…" }))
    ).toBeTruthy();
  });

  it("leaves with Escape, but not out of a field", async () => {
    const { user, onBack } = mount();
    const name = await screen.findByRole("textbox", {
      name: "Name of the teal colours",
    });
    name.focus();
    await user.keyboard("{Escape}");
    expect(onBack).not.toHaveBeenCalled();
    screen.getByRole("heading", { name: "Match the teal colour" }).focus();
    await user.keyboard("{Escape}");
    expect(onBack).toHaveBeenCalledOnce();
  });
});
