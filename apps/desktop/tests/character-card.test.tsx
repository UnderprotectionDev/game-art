// @vitest-environment jsdom
import type {
  GenerationJob,
  CharacterCards,
  CharacterLink,
  ClipAsset,
  Gallery,
  LibraryRecord,
  Project,
  contract,
} from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PngImport } from "../src/renderer/features/candidates/ui/png-import";
import { CharacterCardSurface } from "../src/renderer/features/characters/ui/character-card";
import {
  cardOf,
  useCharacterPlace,
} from "../src/renderer/features/characters/ui/character-place";
import type { LibraryDetailActions } from "../src/renderer/features/library/ui/library-detail";
import { createLibraryStore } from "../src/renderer/features/library/ui/library-state";

type Client = ContractRouterClient<typeof contract>;
type Records = Project["generationRecords"];
type SurfaceProps = Parameters<typeof CharacterCardSurface>[0];

const projectId = "77777777-7777-4777-8777-777777777777";
const png = "data:image/png;base64,aW1hZ2U=";
const sha256 = "a".repeat(64);

const id = (first: string, last: number) =>
  `${first}-0000-4000-8000-${last.toString().padStart(12, "0")}`;

/** An approved Asset; `number` tells its records apart. */
function approved(
  number: number,
  assetName: string,
  { width, height }: { width: number; height: number }
) {
  const sourceId = id("50000000", number);
  const result = {
    resultId: id("e0000000", number),
    sourceId,
    imagePath: `assets/${number}/result.png`,
    recordPath: `assets/${number}/result.generation.json`,
    sha256,
    hasAlpha: true,
    width,
    height,
  };
  return {
    resultId: result.resultId,
    sourceId,
    imagePath: result.imagePath,
    recordPath: result.recordPath,
    assetName,
    approvedRevision: {
      assetId: id(`a${number.toString().padStart(3, "0")}0000`, number),
      revisionId: id("90000000", number),
      sourceId,
      sha256,
    },
    activeRevision: true as const,
    revisionResult: result,
  };
}

const square = { width: 64, height: 64 };
const knight = approved(1, "Knight", square);
const sword = approved(2, "Sword", { width: 28, height: 11 });
const portrait = approved(3, "Portrait", { width: 31, height: 40 });
const thrust = approved(4, "Thrust", square);
const back = approved(5, "Knight back", square);
const shield = approved(6, "Shield", { width: 22, height: 24 });
const ground = {
  ...approved(7, "Grass ground", square),
  tileset: true as const,
};
const images = [knight, ground, sword, portrait, thrust, back, shield];

const assetOf = (entry: typeof knight) => entry.approvedRevision.assetId;

const swordLink: CharacterLink = {
  assetId: assetOf(sword),
  kind: "equipment",
  note: "Right hand",
};
const portraitLink: CharacterLink = {
  assetId: assetOf(portrait),
  kind: "portrait",
};
const poseLink: CharacterLink = { assetId: assetOf(thrust), kind: "pose" };
const viewLink: CharacterLink = { assetId: assetOf(back), kind: "view" };
const allLinks = [swordLink, portraitLink, poseLink, viewLink];

function clipOf(
  number: number,
  name: string,
  reference: typeof knight
): ClipAsset {
  return {
    assetId: id(`c${number.toString().padStart(3, "0")}0000`, number),
    name,
    origin: {
      jobId: id("10000000", number),
      resultId: id("20000000", number),
      referenceRevisionId: reference.approvedRevision.revisionId,
    },
    separate: false,
    edited: false,
    editUnreadable: false,
    approvedResultIds: [],
    active: {
      revisionId: id("30000000", number),
      number: 1,
      frames: 6,
      lengthMs: 600,
    },
  };
}
const walk = clipOf(1, "Walk", knight);
const stab = clipOf(2, "Stab", thrust);
const slimeHop = clipOf(3, "Slime hop", shield);

function generated({ origin, name }: ClipAsset): Records[number] {
  return {
    resultId: origin.resultId,
    sourceId: origin.resultId,
    imagePath: `${name}.png`,
    recordPath: `${name}.generation.json`,
    clip: {
      jobId: origin.jobId,
      title: name,
      referenceRevisionId: origin.referenceRevisionId,
      frames: 6,
      plays: "loop",
    },
  };
}

/** A Job whose clip finished after the project was opened. */
function finishedJob(
  { origin, name }: ClipAsset,
  motion: GenerationJob["request"]["motion"]
): GenerationJob {
  return {
    id: origin.jobId,
    request: {
      projectId,
      requestId: origin.jobId,
      prompt: name,
      candidateCount: 1,
      settings: null,
      referenceRevisionId: origin.referenceRevisionId,
      motion,
    },
    slots: [
      {
        id: origin.jobId,
        ordinal: 1,
        status: "succeeded",
        retryEligible: false,
        attempts: [
          {
            id: origin.jobId,
            threadId: null,
            turnId: null,
            toolId: null,
            candidate: { ...knight.revisionResult, resultId: origin.resultId },
            terminal: "completed",
            artifactInvalid: false,
            cleanupReason: null,
          },
        ],
      },
    ],
    verifiedCount: 1,
    succeededCount: 1,
    canCancel: false,
    cancelRequested: false,
    paused: false,
    persistenceFailure: null,
  };
}

function recordOf(entry: typeof knight): LibraryRecord {
  const step = {
    schemaVersion: 1 as const,
    result: entry.revisionResult,
    revision: null,
    correctionParent: null,
    targetSize: null,
  };
  return {
    source: { sourceId: entry.sourceId, imagePath: entry.imagePath, sha256 },
    origin: "local",
    steps: [
      {
        ...step,
        kind: "local",
        local: {
          selectionId: null,
          selectionSha256: null,
          operation: "paletteRemap",
          parameters: { palette: { name: "Ember 16", colors: ["#000000"] } },
          localSeed: null,
          algorithmVersion: "1",
        },
      },
      { ...step, kind: "import", local: null },
    ],
    generation: null,
    hasScaleInput: false,
  };
}

interface Setup {
  links?: CharacterLink[];
  records?: Records;
  clips?: ClipAsset[];
  damaged?: boolean;
  characters?: Partial<Client["characters"]>;
  listClips?: Client["clips"]["list"];
  jobs?: readonly GenerationJob[];
  setAside?: ReadonlySet<string>;
}

const cardWithLinks = (assetId: string, links: CharacterLink[]) => ({
  assetId,
  links,
  animationSourceAssetIds: [
    assetId,
    ...links
      .filter(({ kind }) => kind === "view" || kind === "pose")
      .map((link) => link.assetId),
  ],
});

function fakeCore({
  links = [],
  records = images,
  clips = [],
  damaged = false,
  characters,
  listClips,
}: Setup) {
  let cards: CharacterCards = {
    cards:
      links.length === 0 || damaged
        ? []
        : [cardWithLinks(assetOf(knight), links)],
    damaged: damaged ? [assetOf(knight)] : [],
  };
  const save = (assetId: string, next: CharacterLink[]) => {
    const card = cardWithLinks(assetId, next);
    cards = { ...cards, cards: [card] };
    return card;
  };
  const current = () => cards.cards[0]?.links ?? [];
  const gallery: Gallery = {
    candidates: [],
    imports: [],
    previous: [],
    approved: images,
  };
  const server = {
    characters: {
      list: vi
        .fn<Client["characters"]["list"]>()
        .mockImplementation(async () => await Promise.resolve(cards)),
      link: vi
        .fn<Client["characters"]["link"]>()
        .mockImplementation(
          async ({ assetId, link }) =>
            await Promise.resolve(
              save(assetId, [
                ...current().filter((item) => item.assetId !== link.assetId),
                link,
              ])
            )
        ),
      unlink: vi.fn<Client["characters"]["unlink"]>().mockImplementation(
        async ({ assetId, linkedAssetId }) =>
          await Promise.resolve(
            save(
              assetId,
              current().filter((item) => item.assetId !== linkedAssetId)
            )
          )
      ),
      // These characters are too small to have views or clips by direction.
      views: vi
        .fn<Client["characters"]["views"]>()
        .mockRejectedValue(new ORPCError("CHARACTER_UNSUPPORTED")),
      clips: vi
        .fn<Client["characters"]["clips"]>()
        .mockRejectedValue(new ORPCError("CHARACTER_UNSUPPORTED")),
      viewPreview: vi.fn<Client["characters"]["viewPreview"]>(),
      previewMatch: vi.fn<Client["characters"]["previewMatch"]>(),
      saveMatch: vi.fn<Client["characters"]["saveMatch"]>(),
      ...characters,
    },
    assets: {
      approvedRevisionPreview:
        vi.fn<Client["assets"]["approvedRevisionPreview"]>(),
    },
    jobs: {
      list: vi.fn<Client["jobs"]["list"]>().mockResolvedValue([]),
      preview: vi.fn<Client["jobs"]["preview"]>(),
    },
    clips: {
      list:
        listClips ??
        vi
          .fn<Client["clips"]["list"]>()
          .mockResolvedValue({ clips, damaged: 0 }),
      open: vi
        .fn<Client["clips"]["open"]>()
        .mockReturnValue(Promise.withResolvers<never>().promise),
      edit: vi.fn<Client["clips"]["edit"]>(),
      approve: vi.fn<Client["clips"]["approve"]>(),
      spriteSheet: vi.fn<Client["clips"]["spriteSheet"]>(),
    },
    library: {
      catalogNeedsRebuild: vi
        .fn<Client["library"]["catalogNeedsRebuild"]>()
        .mockResolvedValue(false),
      saveAssetTags: vi.fn<Client["library"]["saveAssetTags"]>(),
      list: vi.fn<Client["library"]["list"]>().mockResolvedValue(gallery),
      preview: vi.fn<Client["library"]["preview"]>().mockResolvedValue(png),
      record: vi
        .fn<Client["library"]["record"]>()
        .mockImplementation(
          async ({ resultId }) =>
            await Promise.resolve(
              recordOf(
                images.find((entry) => entry.resultId === resultId) ?? knight
              )
            )
        ),
    },
  };
  return {
    server,
    orpc: createTanstackQueryUtils(server),
    project: { id: projectId, generationRecords: records },
  };
}

function setup(options: Setup = {}) {
  const { orpc, project } = fakeCore(options);
  const actions = {
    openClip: vi.fn<SurfaceProps["openClip"]>(),
    openSheet: vi.fn<SurfaceProps["openSheet"]>(),
    openGodot: vi.fn<SurfaceProps["openGodot"]>(),
    onMakeViews: vi.fn<SurfaceProps["onMakeViews"]>(),
    onMakeClips: vi.fn<SurfaceProps["onMakeClips"]>(),
    onNewAnimation: vi.fn<SurfaceProps["onNewAnimation"]>(),
    onReview: vi.fn<SurfaceProps["onReview"]>(),
    onOpenAsset: vi.fn<SurfaceProps["onOpenAsset"]>(),
    onBack: vi.fn<SurfaceProps["onBack"]>(),
  };
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CharacterCardSurface
        orpc={orpc}
        project={project}
        assetId={assetOf(knight)}
        hidden={false}
        jobs={options.jobs}
        setAside={options.setAside}
        {...actions}
      />
    </QueryClientProvider>
  );
  return { user: userEvent.setup(), ...actions };
}

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const findButton = async (name: string | RegExp) =>
  await screen.findByRole("button", { name });
const nav = async (name: string) =>
  await within(
    screen.getByRole("navigation", { name: "Character sections" })
  ).findByRole("button", { name });
const alertText = async () => {
  const alert = await screen.findByRole("alert");
  return alert.textContent;
};
const stage = () => screen.getByRole("region", { name: "Character stage" });
const selected = () =>
  screen.getByRole("complementary", { name: "Selected Asset" });

// jsdom does not lay out, so it can't scroll.
Object.defineProperty(Element.prototype, "scrollIntoView", {
  configurable: true,
  value: vi.fn<Element["scrollIntoView"]>(),
});

describe("Character Card overview", () => {
  afterEach(cleanup);

  it("counts every linked Asset under its section", async () => {
    setup({ links: allLinks, clips: [walk, stab, slimeHop] });
    await expect(nav("Overview 5")).resolves.toBeTruthy();
    expect(
      within(screen.getByRole("navigation", { name: "Character sections" }))
        .getAllByRole("button")
        .map((item) => item.textContent)
    ).toStrictEqual([
      "Overview 5",
      "Views 2",
      "Animations 2",
      "Portraits 1",
      "Equipment 1",
    ]);
    expect(screen.getByText("A-A001/R1")).toBeTruthy();
  });

  it("shows the first clip, then what is clicked", async () => {
    const { user } = setup({ links: allLinks, clips: [walk, stab] });
    const first = await findButton(/^Show Walk, A-/u);
    expect(first.getAttribute("aria-pressed")).toBe("true");
    expect(within(stage()).getByText("Walk")).toBeTruthy();
    await user.click(button(/^Show Knight back, A-/u));
    expect(within(stage()).getByText("Knight back")).toBeTruthy();
    expect(first.getAttribute("aria-pressed")).toBe("false");
    await user.keyboard("{ArrowLeft}{Enter}");
    expect(button("Show Knight, A-A001/R1").getAttribute("aria-pressed")).toBe(
      "true"
    );
  });

  it("offers the first steps for a character with one image", async () => {
    const { user, onNewAnimation } = setup();
    await expect(findButton("Add portrait")).resolves.toBeTruthy();
    expect(
      within(stage()).getByText("Knight, one approved image")
    ).toBeTruthy();
    expect(screen.getAllByText("None yet")).toHaveLength(3);
    await user.click(button("New animation"));
    expect(onNewAnimation).toHaveBeenCalledWith(
      knight.approvedRevision.revisionId
    );
    await user.click(button("Add portrait"));
    await expect(
      screen.findByRole("button", { name: "Portrait", pressed: true })
    ).resolves.toBeTruthy();
  });

  it("exports nothing before a clip is approved", async () => {
    setup();
    await expect(
      screen.findByText("No approved clips yet.")
    ).resolves.toBeTruthy();
    expect(button("Deliver to Godot…")).toHaveProperty("disabled", true);
  });

  it("asks for a look at a clip that finished while the project is open", async () => {
    const repaired = {
      replacement: {
        clipJobId: stab.origin.jobId,
        clipResultId: projectId,
        pose: 0,
      },
    };
    const { user, onReview } = setup({
      clips: [walk],
      jobs: [
        finishedJob(walk, "walk"),
        finishedJob(stab, repaired),
        finishedJob(
          {
            ...slimeHop,
            name: "Hop",
            origin: {
              ...slimeHop.origin,
              referenceRevisionId: walk.origin.referenceRevisionId,
            },
          },
          "custom"
        ),
      ],
    });
    await expect(findButton("Review Hop")).resolves.toBeTruthy();
    expect(screen.getByText("Hop waits for approval")).toBeTruthy();
    expect(
      screen.getByText("It joins the card once you approve it.")
    ).toBeTruthy();
    await user.click(button("Review Hop"));
    expect(onReview).toHaveBeenCalledWith(slimeHop.origin.jobId);
  });

  it("asks for a look at a clip that waits, unless it was set aside", async () => {
    const records = [...images, generated(stab), generated(slimeHop)];
    const waiting = setup({ links: [poseLink], records });
    await waiting.user.click(await findButton("Review Stab"));
    expect(waiting.onReview).toHaveBeenCalledWith(stab.origin.jobId);
    cleanup();
    setup({
      links: [poseLink],
      records,
      setAside: new Set([stab.origin.resultId]),
    });
    await expect(nav("Overview 1")).resolves.toBeTruthy();
    expect(screen.queryByRole("region", { name: "Needs you" })).toBeNull();
  });

  it("exports the clip on the stage", async () => {
    const { user, openGodot } = setup({
      links: [poseLink],
      clips: [walk, stab],
    });
    await user.click(await findButton(/^Show Stab, A-/u));
    await user.click(button("Deliver to Godot…"));
    expect(openGodot).toHaveBeenCalledWith({
      kind: "asset",
      assetId: stab.assetId,
    });
  });

  it("exports the only clip while an image is on the stage", async () => {
    const { user, openGodot } = setup({ clips: [walk] });
    await user.click(await findButton("Show Knight, A-A001/R1"));
    await user.click(button("Deliver to Godot…"));
    expect(openGodot).toHaveBeenCalledWith({
      kind: "asset",
      assetId: walk.assetId,
    });
  });

  it("shows the clips before it exports one of several nobody chose", async () => {
    const { user, openGodot } = setup({
      links: [swordLink, poseLink],
      clips: [walk, stab],
    });
    const animations = await nav("Animations 2");
    await user.click(button("Show Knight, A-A001/R1"));
    await user.click(button("Deliver to Godot…"));
    expect(openGodot).not.toHaveBeenCalled();
    expect(animations.getAttribute("aria-current")).toBe("page");
    expect(within(stage()).getByText("Walk")).toBeTruthy();
    await user.click(button("Deliver to Godot…"));
    expect(openGodot).toHaveBeenCalledWith({
      kind: "asset",
      assetId: walk.assetId,
    });
  });

  it("exports no clip from the inspection, which has no stage", async () => {
    const { user, openGodot } = setup({
      links: [swordLink, poseLink],
      clips: [walk, stab],
    });
    await user.click(await findButton(/^Show Stab, A-/u));
    await user.click(button("Inspect Sword, A-A002/R1"));
    await user.click(button("Deliver to Godot…"));
    expect(openGodot).not.toHaveBeenCalled();
    expect(within(stage()).getByText("Stab")).toBeTruthy();
  });

  it("gives the linked Assets one Tab stop", async () => {
    const { user } = setup({ links: allLinks });
    const first = await findButton("Inspect Sword, A-A002/R1");
    act(() => {
      first.focus();
    });
    await user.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(button("Inspect Portrait, A-A003/R1"));
    await user.tab();
    expect(document.activeElement).toBe(button("Link an Asset"));
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(button("Inspect Portrait, A-A003/R1"));
  });

  it("moves between the rows of a wrapped grid", async () => {
    // jsdom does not lay out: two tiles in the first row, one below.
    vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(
      function offsetTop(this: HTMLElement) {
        return this.title === "Sword" ? 100 : 0;
      }
    );
    const { user } = setup({ links: allLinks });
    const first = await findButton("Inspect Thrust, A-A004/R1");
    act(() => {
      first.focus();
    });
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(button("Inspect Sword, A-A002/R1"));
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(button("Inspect Sword, A-A002/R1"));
    await user.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(first);
    vi.restoreAllMocks();
  });

  it("lists the approved clips with their editors", async () => {
    const { user, openClip, openSheet } = setup({ clips: [walk] });
    await user.click(await nav("Animations 1"));
    expect(screen.getByText("6 frames · 600 ms")).toBeTruthy();
    await user.click(button(/^Edit clip Walk/u));
    await user.click(button(/^Sprite sheet of Walk/u));
    const target = { kind: "asset", assetId: walk.assetId };
    expect(openClip).toHaveBeenCalledWith(target);
    expect(openSheet).toHaveBeenCalledWith(target);
  });

  it("leaves with Escape", async () => {
    const { user, onBack } = setup();
    await findButton("Add portrait");
    await user.keyboard("{Escape}");
    expect(onBack).toHaveBeenCalledOnce();
  });
});

describe("Linked Assets up close", () => {
  afterEach(cleanup);

  it("compares a linked Asset with the character and opens it", async () => {
    const { user, onOpenAsset } = setup({ links: allLinks });
    await user.click(await findButton("Inspect Sword, A-A002/R1"));
    expect(
      screen.getByRole("heading", { name: "Linked to Knight" })
    ).toBeTruthy();
    const side = within(selected());
    await expect(side.findByText("Ember 16")).resolves.toBeTruthy();
    for (const fact of [
      "A-A002/R1",
      "In hand",
      "28 × 11",
      "Right hand",
      "Imported PNG",
    ]) {
      side.getByText(fact);
    }
    await user.click(side.getByRole("button", { name: "Open Sword" }));
    expect(onOpenAsset).toHaveBeenCalledWith(sword);
  });

  it("keeps the keyboard on the picked tile", async () => {
    const { user } = setup({ links: allLinks });
    const inspect = await findButton("Inspect Portrait, A-A003/R1");
    act(() => {
      inspect.focus();
    });
    await user.keyboard("{Enter}");
    await waitFor(() => {
      expect(document.activeElement).toBe(button(/^Portrait A-/u));
    });
  });

  it("keeps the keyboard on the rail between sections", async () => {
    const { user } = setup({ links: allLinks });
    const equipment = await nav("Equipment 1");
    await user.click(equipment);
    expect(button(/^Sword A-/u)).toBeTruthy();
    expect(document.activeElement).toBe(equipment);
  });

  it("starts at the top of what opens", async () => {
    const { user } = setup({ links: allLinks });
    const card = screen.getByRole("region", { name: "Character Card" });
    card.scrollTop = 300;
    await user.click(await findButton("Inspect Sword, A-A002/R1"));
    expect(card.scrollTop).toBe(0);
  });

  it("picks the next Asset with the arrow keys", async () => {
    const { user } = setup({ links: allLinks });
    await user.click(await findButton("Inspect Sword, A-A002/R1"));
    await user.click(button(/^Sword A-/u));
    await user.keyboard("{ArrowRight}{Enter}");
    expect(
      within(selected()).getByRole("heading", { name: "Portrait" })
    ).toBeTruthy();
  });

  it("lists one kind in its own section and says when it has none", async () => {
    const { user } = setup({ links: [swordLink] });
    await user.click(await nav("Equipment 1"));
    expect(button(/^Sword A-/u).getAttribute("aria-pressed")).toBe("true");
    await user.click(await nav("Portraits 0"));
    expect(
      screen.getByText("Link an approved image for dialogue boxes.")
    ).toBeTruthy();
    expect(
      screen.queryByRole("complementary", { name: "Selected Asset" })
    ).toBeNull();
  });

  it("unlinks an Asset", async () => {
    const { user } = setup({ links: [swordLink, portraitLink] });
    await user.click(await findButton("Inspect Sword, A-A002/R1"));
    await user.click(button("Link options for Sword"));
    await user.click(await screen.findByRole("menuitem", { name: "Unlink" }));
    await expect(nav("Equipment 0")).resolves.toBeTruthy();
    expect(
      within(selected()).getByRole("heading", { name: "Portrait" })
    ).toBeTruthy();
    await waitFor(() => {
      expect(document.activeElement?.getAttribute("aria-pressed")).toBe("true");
    });
    expect(document.activeElement?.textContent).toMatch(/^Portrait/u);
  });

  it("returns focus to Overview after unlinking its last Asset", async () => {
    const { user } = setup({ links: [swordLink] });
    const inspect = await findButton("Inspect Sword, A-A002/R1");
    inspect.focus();
    await user.keyboard("{Enter}");
    // The inspection moves focus to the selected tile on the next frame.
    const tile = await findButton(/^Sword A-/u);
    await waitFor(() => {
      expect(document.activeElement).toBe(tile);
    });
    const options = await findButton("Link options for Sword");
    options.focus();
    await user.keyboard("{Enter}");
    const unlink = await screen.findByRole("menuitem", { name: "Unlink" });
    unlink.focus();
    await user.keyboard("{Enter}");
    const overview = await nav("Overview 1");
    await waitFor(() => {
      expect(document.activeElement).toBe(overview);
    });
  });

  it("keeps a link whose Asset can't be read and can remove it", async () => {
    const { user } = setup({
      links: [swordLink],
      records: images.filter((entry) => entry !== sword),
    });
    await user.click(await findButton("A-A002 can’t be read"));
    expect(within(selected()).getByRole("alert").textContent).toMatch(
      /The link is kept/u
    );
    await user.click(button("Unlink A-A002"));
    await expect(nav("Equipment 0")).resolves.toBeTruthy();
  });
});

describe("Link dialog", () => {
  afterEach(cleanup);

  it("finds an approved image and links it", async () => {
    const { user } = setup({ links: [portraitLink] });
    await user.click(await findButton("Link an Asset"));
    const list = await screen.findByRole("list", { name: "Approved Assets" });
    await user.type(
      screen.getByRole("searchbox", { name: "Search approved Assets" }),
      "shi"
    );
    expect(within(list).getAllByRole("listitem")).toHaveLength(1);
    expect(button("Link to Knight")).toHaveProperty("disabled", true);
    await user.click(within(list).getByRole("button", { name: /^Shield/u }));
    await user.click(button("Equipment"));
    await user.type(
      screen.getByRole("textbox", { name: "Held in (optional)" }),
      "Left arm"
    );
    await user.click(button("Link to Knight"));
    await expect(findButton("Inspect Shield, A-A006/R1")).resolves.toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("goes to the section the new link belongs to", async () => {
    const { user } = setup({ links: [portraitLink] });
    await user.click(await nav("Portraits 1"));
    await user.click(button("Link an Asset"));
    await user.click(await findButton(/^Shield/u));
    await user.click(button("Equipment"));
    await user.click(button("Link to Knight"));
    await expect(
      screen.findByRole("heading", { name: "Equipment of Knight" })
    ).resolves.toBeTruthy();
  });

  it("explains how to make room without offering an unsavable link", async () => {
    const links = Array.from({ length: 64 }, (_, i) => ({
      ...poseLink,
      assetId: id("ab000000", i),
    }));
    const { user } = setup({ links });
    await user.click(await findButton("Link an Asset"));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByRole("alert").textContent).toContain("64 linked Assets");
    expect(dialog.queryByRole("searchbox")).toBeNull();
    await user.click(dialog.getByRole("button", { name: "Back to card" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("lists what can still be linked", async () => {
    const { user } = setup({ links: [portraitLink] });
    await user.click(await findButton("Link an Asset"));
    const list = within(
      await screen.findByRole("list", { name: "Approved Assets" })
    );
    expect(list.queryByText("Knight")).toBeNull();
    expect(list.queryByText("Grass ground")).toBeNull();
    expect(
      list.getByRole("button", { name: /Linked as Portrait$/u })
    ).toHaveProperty("disabled", true);
  });

  it("keeps what was typed when the link can't be saved", async () => {
    const link = vi
      .fn<Client["characters"]["link"]>()
      .mockRejectedValue(new ORPCError("WRITE_FAILED"));
    const { user } = setup({ links: [swordLink], characters: { link } });
    await user.click(await nav("Equipment 1"));
    await user.click(button("Link options for Sword"));
    await user.click(
      await screen.findByRole("menuitem", { name: "Edit link" })
    );
    const note = await screen.findByRole<HTMLInputElement>("textbox", {
      name: "Held in (optional)",
    });
    expect(note.value).toBe("Right hand");
    await user.clear(note);
    await user.type(note, "Belt");
    await user.click(button("Save link"));
    await expect(alertText()).resolves.toMatch(
      /^Could not save the character card/u
    );
    expect(note.value).toBe("Belt");
    expect(link.mock.lastCall?.[0]).toMatchObject({
      link: { ...swordLink, note: "Belt" },
    });
  });
});

describe("Character Card problems", () => {
  afterEach(cleanup);

  it("keeps a damaged card's file and links nothing to it", async () => {
    setup({ damaged: true, clips: [walk] });
    await expect(alertText()).resolves.toMatch(/Its file is kept/u);
    expect(button("Link an Asset")).toHaveProperty("disabled", true);
    expect(within(stage()).getByText("Walk")).toBeTruthy();
  });

  it("reads the lists again on Retry", async () => {
    const list = vi
      .fn<Client["characters"]["list"]>()
      .mockRejectedValueOnce(new Error("unreadable"))
      .mockResolvedValue({
        cards: [cardWithLinks(assetOf(knight), [swordLink])],
        damaged: [],
      });
    const { user } = setup({ characters: { list } });
    await expect(alertText()).resolves.toMatch(
      /^The linked Assets can’t be listed/u
    );
    await user.click(button("Retry"));
    await expect(findButton("Inspect Sword, A-A002/R1")).resolves.toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

const ignore = () => {
  // This action has its own tests.
};

/** The Library tab, with the card in place of the gallery. */
function LibraryTab({
  fake: { server, orpc, project },
  library,
}: {
  fake: ReturnType<typeof fakeCore>;
  library: ReturnType<typeof createLibraryStore>;
}) {
  const { place, open, openAsset, leave } = useCharacterPlace(library);
  const covered = place?.away === false;
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only the actions these pages read are needed.
  const detailActions = {
    exports: createTanstackQueryUtils({
      list: async () => await Promise.resolve({ entries: [], issues: [] }),
    }),
    renderExport: () => null,
    renderExportAgain: () => null,
    onCharacterCard: open,
  } as unknown as LibraryDetailActions;
  return (
    <>
      {place && (
        <CharacterCardSurface
          key={place.assetId}
          orpc={orpc}
          project={project}
          assetId={place.assetId}
          hidden={!covered}
          openClip={ignore}
          openSheet={ignore}
          openGodot={ignore}
          onMakeViews={ignore}
          onMakeClips={ignore}
          onNewAnimation={ignore}
          onReview={ignore}
          onOpenAsset={openAsset}
          onBack={leave}
        />
      )}
      <div hidden={covered}>
        <PngImport
          library={library}
          // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- These tests import nothing.
          assets={{} as never}
          catalog={createTanstackQueryUtils(server.library)}
          projectId={projectId}
          choosePng={async () => await Promise.resolve(null)}
          detailActions={detailActions}
        />
      </div>
    </>
  );
}

function setupLibrary(options: Setup = {}) {
  const library = createLibraryStore();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <LibraryTab fake={fakeCore(options)} library={library} />
    </QueryClientProvider>
  );
  return { user: userEvent.setup(), library };
}

const card = () => screen.queryByRole("region", { name: "Character Card" });

describe("Character Card in the Library", () => {
  afterEach(cleanup);

  it("belongs to the character of a direction view", () => {
    const view = {
      ...back,
      view: {
        characterAssetId: assetOf(knight),
        characterName: "Knight",
        facing: "n" as const,
      },
    };
    expect(cardOf([knight, view], view)).toStrictEqual([knight, "views"]);
    expect(cardOf([view], view)).toStrictEqual([view]);
    expect(cardOf([knight, sword], sword)).toStrictEqual([sword]);
  });

  it("opens from an approved image and returns to it", async () => {
    const { user, library } = setupLibrary({ links: [swordLink] });
    act(() => {
      library.actions.search("Kni");
    });
    await user.click(await findButton(/^Knight(?! back)/u));
    await user.click(await findButton("Character card"));
    expect(card()).toBeTruthy();
    await user.click(button(/^All assets/u));
    expect(card()).toBeNull();
    await expect(findButton(/^Knight(?! back)/u)).resolves.toBeTruthy();
    expect(library.state.search).toBe("Kni");
  });

  it("comes back from a linked Asset's page", async () => {
    const { user, library } = setupLibrary({ links: [swordLink] });
    await user.click(await findButton(/^Knight(?! back)/u));
    await user.click(await findButton("Character card"));
    await user.click(await findButton("Inspect Sword, A-A002/R1"));
    await user.click(button("Open Sword"));
    await expect(
      screen.findByRole("heading", { name: /Sword/u })
    ).resolves.toBeTruthy();
    expect(card()).toBeNull();
    act(() => {
      library.setState((state) => ({ ...state, detail: undefined }));
    });
    expect(card()).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "Linked to Knight" })
    ).toBeTruthy();
  });

  it("is not offered for a tileset", async () => {
    const { user } = setupLibrary();
    await user.click(await findButton(/^Knight(?! back)/u));
    await expect(findButton("Character card")).resolves.toBeTruthy();
    await user.click(await findButton(/^Grass ground/u));
    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: "Character card" })
      ).toBeNull();
    });
  });
});
