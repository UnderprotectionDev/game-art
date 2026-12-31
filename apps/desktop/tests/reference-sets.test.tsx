// @vitest-environment jsdom
import type {
  Candidate,
  Gallery,
  ReferenceSet,
  ReferenceSetList,
  SaveReferenceSetInput,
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
import { createLibraryStore } from "../src/renderer/features/library/ui/library-state";

type Client = ContractRouterClient<typeof contract>;

const png = "data:image/png;base64,aW1hZ2U=";
const projectId = "7f3c2a10-5b1e-4c2d-9a8e-1d2c3b4a5f60";
const uuid = (digit: number) =>
  `${String(digit).repeat(8)}-0000-4000-8000-000000000000`;

function picture(digit: number): Candidate {
  return {
    resultId: uuid(digit),
    sourceId: `00000000-0000-4000-8000-00000000000${digit}`,
    imagePath: `images/${digit}.png`,
    recordPath: `images/${digit}.json`,
    sha256: String(digit).repeat(64),
    width: 64,
    height: 48,
    hasAlpha: true,
  };
}

function asset(digit: number, assetName: string) {
  const { imagePath, recordPath, ...result } = picture(digit);
  return {
    resultId: result.resultId,
    sourceId: result.sourceId,
    imagePath,
    recordPath,
    assetName,
    activeRevision: true as const,
    approvedRevision: {
      assetId: uuid(digit),
      revisionId: uuid(digit),
      sourceId: result.sourceId,
      sha256: result.sha256,
    },
    revisionResult: picture(digit),
  };
}

const knight = asset(1, "Knight");
const thrust = asset(2, "Knight, thrust");
const spirit = picture(3);
const disk = picture(4);
const gallery: Gallery = {
  approved: [knight, thrust],
  previous: [],
  imports: [],
  candidates: [
    {
      result: spirit,
      origin: "import",
      fileName: "Forest spirit.png",
      targetSize: null,
      artType: "pixelArt",
    },
  ],
};
const revisions = new Map(
  [knight, thrust].map((entry) => [entry.resultId, entry.approvedRevision])
);
const saved = new Map(
  [picture(1), picture(2), spirit, disk].map((entry) => [entry.resultId, entry])
);

function item(
  resultId: string,
  purpose: "character" | "pose" | "style",
  available = true
): ReferenceSet["items"][number] {
  const { sourceId, sha256, width, height } = saved.get(resultId) ?? spirit;
  return {
    resultId,
    purpose,
    sourceId,
    sha256,
    width,
    height,
    revision: revisions.get(resultId) ?? null,
    available,
  };
}

const forest: ReferenceSet = {
  id: uuid(7),
  name: "Forest cast",
  items: [item(knight.resultId, "character"), item(spirit.resultId, "style")],
};
const cave: ReferenceSet = {
  id: uuid(8),
  name: "Cave props",
  items: [item(knight.resultId, "style")],
};
const newId = uuid(9);

/** Saves like the core does, from what the client sent. */
async function store(input: SaveReferenceSetInput): Promise<ReferenceSet> {
  return await Promise.resolve({
    id: input.editingId ?? newId,
    name: input.name,
    items: input.items.map(({ resultId, purpose, part }) => ({
      ...item(resultId, purpose),
      part,
    })),
  });
}

function open(
  sets: Partial<ReferenceSetList> = {},
  { existing = false, unreadable = false } = {}
) {
  Object.defineProperties(Element.prototype, {
    scrollIntoView: {
      configurable: true,
      value: vi.fn<Element["scrollIntoView"]>(),
    },
    scrollTo: { configurable: true, value: vi.fn<Element["scrollTo"]>() },
  });
  const listSets = vi
    .fn<Client["references"]["listSets"]>()
    .mockResolvedValue({ sets: [cave, forest], damaged: [], ...sets });
  if (unreadable) {
    listSets.mockRejectedValueOnce(new ORPCError("READ_FAILED"));
  }
  const saveSet = vi
    .fn<Client["references"]["saveSet"]>()
    .mockImplementation(store);
  const deleteSet = vi
    .fn<Client["references"]["deleteSet"]>()
    .mockResolvedValue(null);
  const importPng = vi
    .fn<Client["assets"]["importPng"]>()
    .mockResolvedValue(disk);
  const client = createTanstackQueryUtils({
    assets: {
      importPng,
      inspectImport: vi
        .fn<Client["assets"]["inspectImport"]>()
        .mockResolvedValue({
          file: "/art/Boss.png",
          selectionId: uuid(5),
          preview: png,
          sha256: disk.sha256,
          byteLength: 1024,
          width: 64,
          height: 48,
          pixelArtEligible: true,
          ...(existing && { existing: { result: spirit } }),
        }),
      discardImport: vi
        .fn<Client["assets"]["discardImport"]>()
        .mockResolvedValue(null),
      discardCandidates: vi.fn<Client["assets"]["discardCandidates"]>(),
      restoreDiscarded: vi.fn<Client["assets"]["restoreDiscarded"]>(),
      importedSourcePreview: vi.fn<Client["assets"]["importedSourcePreview"]>(),
    },
    library: {
      catalogNeedsRebuild: vi
        .fn<Client["library"]["catalogNeedsRebuild"]>()
        .mockResolvedValue(false),
      saveAssetTags: vi.fn<Client["library"]["saveAssetTags"]>(),
      record: vi.fn<Client["library"]["record"]>(),
      list: vi.fn<Client["library"]["list"]>().mockResolvedValue(gallery),
      preview: vi.fn<Client["library"]["preview"]>().mockResolvedValue(png),
    },
    references: { listSets, saveSet, deleteSet },
  });
  const library = createLibraryStore();
  const onUse = vi.fn<(setId: string) => void>();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PngImport
        library={library}
        assets={client.assets}
        catalog={client.library}
        references={client.references}
        projectId={projectId}
        choosePng={async () => await Promise.resolve("/art/Boss.png")}
        onUseReferenceSet={onUse}
      />
    </QueryClientProvider>
  );
  return {
    user: userEvent.setup(),
    library,
    saveSet,
    deleteSet,
    importPng,
    onUse,
  };
}

const sidebar = () =>
  screen.getByRole("navigation", { name: "Reference Sets" });
const openSet = async (
  user: ReturnType<typeof userEvent.setup>,
  name = /^Forest cast/u
) => {
  await user.click(await screen.findByRole("button", { name }));
  return await screen.findByRole("list", { name: /^Images in/u });
};
const inspector = () =>
  screen.getByRole("complementary", { name: "Selected image" });

describe("Reference Sets", () => {
  afterEach(cleanup);

  it("lists each set with its count and creates one from the keyboard", async () => {
    const { user, saveSet } = open();
    await expect(
      screen.findByRole("button", { name: /^Forest cast 2$/u })
    ).resolves.toBeTruthy();

    screen.getByRole("button", { name: "New Reference Set" }).focus();
    await user.keyboard("{Enter}");
    await user.keyboard("{Enter}");
    expect(within(sidebar()).getByRole("alert").textContent).toBe(
      "Enter a set name of 1 to 80 characters."
    );
    await user.keyboard("  Boss ideas {Enter}");

    await expect(
      screen.findByRole("heading", { name: "Boss ideas", level: 1 })
    ).resolves.toBeTruthy();
    expect(screen.getByText("This set is empty")).toBeTruthy();
    expect(saveSet.mock.calls[0]?.[0]).toStrictEqual({
      projectId,
      name: "Boss ideas",
      items: [],
    });
  });

  it("keeps the typed name when the set cannot be created", async () => {
    const { user, saveSet } = open();
    saveSet.mockRejectedValueOnce(new ORPCError("WRITE_FAILED"));
    await screen.findByRole("button", { name: /^Forest cast/u });
    await user.click(screen.getByRole("button", { name: "New Reference Set" }));
    await user.keyboard("Boss ideas{Enter}");
    const failure = await within(sidebar()).findByRole("alert");
    expect(failure.textContent).toContain("Check storage and permissions");
    await user.click(screen.getByRole("button", { name: "Create" }));
    await expect(
      screen.findByRole("heading", { name: "Boss ideas", level: 1 })
    ).resolves.toBeTruthy();
  });

  it("shows what each image is, its real size and where else it is kept", async () => {
    const { user } = open();
    const images = await openSet(user);
    expect(
      screen.getByText("2 images to draw from. Each one has a job.")
    ).toBeTruthy();
    expect(images.textContent).toContain("KnightA-1111/R1");
    expect(images.textContent).toContain("Forest spiritNot an Asset");
    expect(inspector().textContent).toContain(
      "Real size64 × 48In other setsCave propsRemove from setThe Asset stays in your Library."
    );

    await user.click(
      within(images).getByRole("button", { name: "Forest spirit" })
    );
    expect(inspector().textContent).toContain(
      "In other setsNoneRemove from setThe imported PNG stays in your Library."
    );
  });

  it("keeps the effect role of a picture when its purpose changes", async () => {
    const { user, saveSet } = open({
      sets: [
        {
          ...forest,
          items: forest.items.map((entry) => ({ ...entry, part: "glow" })),
        },
      ],
    });
    await openSet(user);
    await user.click(
      screen.getByRole("button", { name: "Purpose of Knight: Character" })
    );
    await user.click(
      await screen.findByRole("menuitemradio", { name: "Pose" })
    );
    await waitFor(() => {
      expect(saveSet).toHaveBeenCalledOnce();
    });
    expect(saveSet.mock.calls[0]?.[0].items).toStrictEqual([
      { resultId: knight.resultId, purpose: "pose", part: "glow" },
      { resultId: spirit.resultId, purpose: "style", part: "glow" },
    ]);
  });

  it("saves a purpose at once from the card and the inspector", async () => {
    const { user, saveSet } = open();
    await openSet(user);
    await user.click(
      screen.getByRole("button", { name: "Purpose of Knight: Character" })
    );
    await user.click(
      await screen.findByRole("menuitemradio", { name: "Pose" })
    );
    await screen.findByRole("button", { name: "Purpose of Knight: Pose" });
    expect(saveSet.mock.calls[0]?.[0]).toStrictEqual({
      projectId,
      editingId: forest.id,
      name: "Forest cast",
      items: [
        { resultId: knight.resultId, purpose: "pose" },
        { resultId: spirit.resultId, purpose: "style" },
      ],
    });

    await user.click(within(inspector()).getByRole("radio", { name: "Style" }));
    await expect(
      screen.findByRole("button", { name: "Purpose of Knight: Style" })
    ).resolves.toBeTruthy();
  });

  it("keeps both changes when the second is made before the first is saved", async () => {
    const { user, saveSet } = open();
    const first = Promise.withResolvers<null>();
    saveSet.mockImplementationOnce(async (input) => {
      await first.promise;
      return await store(input);
    });
    const images = await openSet(user);
    await user.click(within(inspector()).getByRole("radio", { name: "Pose" }));
    await user.click(
      within(images).getByRole("button", { name: "Forest spirit" })
    );
    await user.click(
      within(inspector()).getByRole("radio", { name: "Character" })
    );
    act(() => {
      first.resolve(null);
    });
    await waitFor(() => {
      expect(saveSet).toHaveBeenCalledTimes(2);
    });
    expect(saveSet.mock.calls[1]?.[0].items).toStrictEqual([
      { resultId: knight.resultId, purpose: "pose" },
      { resultId: spirit.resultId, purpose: "character" },
    ]);
  });

  it("goes back to the saved set when a save fails, and retries it", async () => {
    const { user, saveSet } = open();
    saveSet.mockRejectedValueOnce(new ORPCError("WRITE_FAILED"));
    await openSet(user);
    await user.click(within(inspector()).getByRole("radio", { name: "Pose" }));
    const failure = await screen.findByRole("alert");
    expect(failure.textContent).toContain("Check storage and permissions");
    expect(
      screen.getByRole("button", { name: "Purpose of Knight: Character" })
    ).toBeTruthy();

    await user.click(within(failure).getByRole("button", { name: "Retry" }));
    await screen.findByRole("button", { name: "Purpose of Knight: Pose" });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("adds Library images once and makes no Asset of them", async () => {
    const { user, saveSet, importPng } = open();
    const images = await openSet(user);
    await user.click(screen.getByRole("button", { name: "Add image" }));
    const dialog = await screen.findByRole("dialog");
    const held = within(dialog).getByRole("button", {
      name: /Forest spirit In this set/u,
    });
    expect(held.getAttribute("aria-disabled")).toBe("true");
    await user.click(held);
    await user.click(
      within(dialog).getByRole("button", { name: "Knight, thrust" })
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Add 1 image" })
    );

    await within(images).findByRole("button", { name: "Knight, thrust" });
    expect(saveSet.mock.calls[0]?.[0].items).toStrictEqual([
      { resultId: knight.resultId, purpose: "character" },
      { resultId: spirit.resultId, purpose: "style" },
      { resultId: thrust.resultId, purpose: "style" },
    ]);
    expect(importPng).not.toHaveBeenCalled();
    expect(
      within(inspector()).getByRole("heading", { name: "Knight, thrust" })
    ).toBeTruthy();
  });

  it("imports a PNG from disk into the open set", async () => {
    const { user, saveSet, importPng } = open();
    await openSet(user);
    await user.click(screen.getByRole("button", { name: "Add image" }));
    await user.click(
      await screen.findByRole("button", { name: "PNG from disk…" })
    );
    await user.click(
      await screen.findByRole("button", { name: "Import and add" })
    );
    await user.click(
      await screen.findByRole("button", { name: "Opening Forest cast…" })
    );
    await screen.findByRole("heading", { name: "Forest cast", level: 1 });
    expect(importPng).toHaveBeenCalledOnce();
    expect(saveSet.mock.calls[0]?.[0].items.at(-1)).toStrictEqual({
      resultId: disk.resultId,
      purpose: "style",
    });
    await expect(
      screen.findByText("3 images to draw from. Each one has a job.")
    ).resolves.toBeTruthy();
  });

  it("does not add an already imported PNG a second time", async () => {
    const { user, saveSet, importPng } = open({}, { existing: true });
    await openSet(user);
    await user.click(screen.getByRole("button", { name: "Add image" }));
    await user.click(
      await screen.findByRole("button", { name: "PNG from disk…" })
    );
    const add = await screen.findByRole("button", {
      name: "Add to Forest cast",
    });
    await waitFor(() => {
      expect(add).toHaveProperty("disabled", false);
    });
    await user.click(add);
    await screen.findByRole("heading", { name: "Forest cast", level: 1 });
    expect(saveSet).not.toHaveBeenCalled();
    expect(importPng).not.toHaveBeenCalled();
    expect(
      within(inspector()).getByRole("heading", { name: "Forest spirit" })
    ).toBeTruthy();
  });

  it("removes an image from the set only", async () => {
    const { user, saveSet } = open();
    await openSet(user);
    await user.click(screen.getByRole("button", { name: "Remove from set" }));
    await screen.findByText("1 image to draw from. It has a job.");
    expect(saveSet.mock.calls[0]?.[0].items).toStrictEqual([
      { resultId: spirit.resultId, purpose: "style" },
    ]);
    await user.click(screen.getByRole("button", { name: "Remove from set" }));
    await expect(screen.findByText("This set is empty")).resolves.toBeTruthy();
  });

  it("renames a set and keeps its images", async () => {
    const { user, saveSet } = open();
    await openSet(user);
    await user.click(
      screen.getByRole("button", { name: "Actions for Forest cast" })
    );
    await user.click(await screen.findByRole("menuitem", { name: "Rename…" }));
    const field = await screen.findByRole("textbox", {
      name: "New name for Forest cast",
    });
    await user.clear(field);
    await user.type(field, "Deep forest{Enter}");
    await screen.findByRole("heading", { name: "Deep forest", level: 1 });
    expect(saveSet.mock.calls[0]?.[0]).toMatchObject({
      editingId: forest.id,
      name: "Deep forest",
      items: [{ purpose: "character" }, { purpose: "style" }],
    });
  });

  it("asks before deleting a set and says the images stay", async () => {
    const { user, deleteSet } = open();
    await openSet(user);
    const ask = async () => {
      await user.click(
        screen.getByRole("button", { name: "Actions for Forest cast" })
      );
      await user.click(
        await screen.findByRole("menuitem", { name: "Delete…" })
      );
      return await screen.findByRole("alertdialog", {
        name: "Delete Forest cast?",
      });
    };
    const first = await ask();
    expect(first.textContent).toContain("Its 2 images stay in your project.");
    await user.click(within(first).getByRole("button", { name: "Cancel" }));
    expect(deleteSet).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).toBeNull();
    });

    await user.click(
      within(await ask()).getByRole("button", { name: "Delete set" })
    );
    await screen.findByRole("heading", { name: "All assets" });
    expect(deleteSet.mock.calls[0]?.[0]).toStrictEqual({
      projectId,
      setId: forest.id,
    });
    expect(screen.queryByRole("button", { name: /^Forest cast/u })).toBeNull();
  });

  it("marks a missing image and does not offer an unusable set to Generate", async () => {
    const lost = {
      ...forest,
      items: [item(knight.resultId, "character", false)],
    };
    const { user, onUse } = open({ sets: [lost, cave] });
    const images = await openSet(user);
    expect(
      within(images).getByRole("button", { name: "Knight, unavailable" })
    ).toBeTruthy();
    const use = screen.getByRole("button", { name: "Use in Generate" });
    expect(use.getAttribute("aria-disabled")).toBe("true");

    await openSet(user, /^Cave props/u);
    await user.click(screen.getByRole("button", { name: "Use in Generate" }));
    expect(onUse).toHaveBeenCalledExactlyOnceWith(cave.id);
  });

  it("names damaged set files and keeps the readable sets", async () => {
    open({ damaged: [uuid(6)] });
    const damaged = await screen.findByRole("list", {
      name: "Damaged Reference Sets",
    });
    expect(damaged.textContent).toContain("Damaged set S-6666");
    expect(damaged.textContent).toContain("It stays unchanged.");
    expect(screen.getByRole("button", { name: /^Forest cast/u })).toBeTruthy();
  });

  it("reads the sets again after a failure", async () => {
    const { user } = open({}, { unreadable: true });
    const failure = await within(sidebar()).findByRole("alert");
    expect(failure.textContent).toContain("Could not read the Reference Sets");
    await user.click(
      within(failure).getByRole("button", { name: "Try again" })
    );
    await expect(
      screen.findByRole("button", { name: /^Forest cast/u })
    ).resolves.toBeTruthy();
  });

  it("explains an empty list of sets", async () => {
    open({ sets: [] });
    await expect(
      screen.findByText("Keep images you like and say what each one is for.")
    ).resolves.toBeTruthy();
  });

  it("narrows the open set to a search and clears it", async () => {
    const { user, library } = open();
    await openSet(user);
    act(() => {
      library.actions.search("dragon");
    });
    await user.click(
      await screen.findByRole("button", { name: "Clear search" })
    );
    await expect(
      screen.findByRole("list", { name: "Images in Forest cast" })
    ).resolves.toBeTruthy();
  });
});
