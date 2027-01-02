// @vitest-environment jsdom
import type {
  CodexDiagnosis,
  GenerationJob,
  Project,
  ReferenceSet,
  ReferenceSetList,
  StyleProfile,
  contract,
} from "@gameartcraft/contracts";
import { jobErrors, jobSchema } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import examples from "../../../packages/contracts/tests/fixtures/jobs.json";
import { JobQueue } from "../src/renderer/features/jobs/ui/job-queue";

type Client = ContractRouterClient<typeof contract>;

const projectId = "77777777-7777-4777-8777-777777777777";
const setId = "5e700000-0000-4000-8000-000000000001";
const uuid = (head: string, tail: number) =>
  `${head.padEnd(8, "0")}-0000-4000-8000-${String(tail).padStart(12, "0")}`;

function approved(number: number, name: string) {
  const revision = {
    assetId: uuid(`a0${number}`, 1),
    revisionId: uuid(`e0${number}`, 1),
    sourceId: uuid(`50${number}`, 1),
    sha256: String(number).repeat(64),
  };
  const result = {
    resultId: uuid(`c0${number}`, 1),
    sourceId: revision.sourceId,
    imagePath: `assets/${number}/revision.png`,
    recordPath: `assets/${number}/revision.json`,
  };
  return {
    ...result,
    approvedRevision: revision,
    activeRevision: true,
    assetName: name,
    revisionResult: {
      ...result,
      sha256: revision.sha256,
      width: 64,
      height: 64,
      hasAlpha: true,
    },
  } satisfies Project["generationRecords"][number];
}

const knight = approved(1, "Knight");
const thrust = approved(2, "Knight, thrust");
const ranger = approved(3, "Ranger");
const records = [knight, thrust, ranger];
const item = (
  entry: ReturnType<typeof approved>,
  purpose: ReferenceSet["items"][number]["purpose"],
  available = true
): ReferenceSet["items"][number] => ({
  resultId: entry.resultId,
  purpose,
  sourceId: entry.sourceId,
  sha256: entry.revisionResult.sha256,
  width: 64,
  height: 64,
  revision: entry.approvedRevision,
  available,
});
const forestCast: ReferenceSet = {
  id: setId,
  name: "Forest cast",
  // Saved in another order than the one a request sends.
  items: [
    item(ranger, "style"),
    item(thrust, "pose"),
    item(knight, "character"),
  ],
};
const sentKnight = {
  resultId: knight.resultId,
  purpose: "character",
  expectedSha256: knight.revisionResult.sha256,
};
const sentThrust = {
  resultId: thrust.resultId,
  purpose: "pose",
  expectedSha256: thrust.revisionResult.sha256,
};
const sentRanger = {
  resultId: ranger.resultId,
  purpose: "style",
  expectedSha256: ranger.revisionResult.sha256,
};

const verified: CodexDiagnosis = {
  diagnosticId: "11111111-1111-4111-8111-111111111111",
  canSignIn: false,
  capabilityCheckFailed: false,
  status: "chatgptSession",
  executable: "/fixture/codex",
  version: "0.174.0",
  imageGenerationCapability: true,
  imageToolStatus: "verified",
};

const profile: StyleProfile = {
  id: uuid("9f", 1),
  name: "Alevli",
  rules: "Thick outlines",
  artType: "pixelArt",
  paletteId: null,
  paletteLock: false,
  reference: ranger.approvedRevision,
};

function referenceJob(
  references: NonNullable<GenerationJob["request"]["references"]>
) {
  return jobSchema.parse({
    ...examples.job,
    canCancel: false,
    request: {
      projectId,
      requestId: uuid("4e", 1),
      prompt: "Knight thrusts",
      candidateCount: 2,
      settings: examples.editInput.settings,
      references,
    },
  });
}

const png = async () => await Promise.resolve("data:image/png;base64,AAAA");

function renderGenerate({
  list = { sets: [forestCast], damaged: [] },
  launch = { referenceSetId: setId },
  limit,
  jobs = [],
  generationRecords = records,
  savedProfile = null,
  start = vi.fn<Client["jobs"]["start"]>(
    // The request stays open.
    async () => await Promise.withResolvers<GenerationJob>().promise
  ),
  view = "generate",
  listSets,
}: {
  list?: ReferenceSetList;
  launch?: { referenceSetId: string } | null;
  limit?: number;
  jobs?: GenerationJob[];
  generationRecords?: Project["generationRecords"];
  savedProfile?: StyleProfile | null;
  start?: ReturnType<typeof vi.fn<Client["jobs"]["start"]>>;
  view?: "generate" | "jobs";
  listSets?: Client["references"]["listSets"];
} = {}) {
  const saveSet = vi.fn<Client["references"]["saveSet"]>();
  const unused = {
    cancel: vi.fn<Client["jobs"]["cancel"]>(),
    recheckUsageLimit: vi.fn<Client["jobs"]["recheckUsageLimit"]>(),
    continueAfterLimit: vi.fn<Client["jobs"]["continueAfterLimit"]>(),
    retry: vi.fn<Client["jobs"]["retry"]>(),
    clipPreview: vi.fn<Client["jobs"]["clipPreview"]>(),
    editClipReview: vi.fn<Client["jobs"]["editClipReview"]>(),
    setJournalAside: vi.fn<Client["jobs"]["setJournalAside"]>(),
  };
  const client: Pick<Client, "jobs" | "references"> & {
    library: Pick<Client["library"], "list" | "preview">;
    styles: Pick<Client["styles"], "getStyleProfile" | "listPalettes">;
    editing: Pick<
      Client["editing"],
      "previewGridTarget" | "inspectPixelGrid" | "previewPixelGrid"
    >;
  } = {
    jobs: {
      ...unused,
      start,
      preview: png,
      referencePreview: png,
      list: async () => await Promise.resolve(jobs),
      usageLimit: async () => await Promise.resolve({ state: "available" }),
      journal: async () =>
        await Promise.resolve({ state: "available", damagedJobIds: [] }),
    },
    references: {
      listSets: listSets ?? (async () => await Promise.resolve(list)),
      saveSet,
      deleteSet: vi.fn<Client["references"]["deleteSet"]>(),
      checks: vi.fn<Client["references"]["checks"]>(),
      answerCheck: vi.fn<Client["references"]["answerCheck"]>(),
    },
    library: {
      preview: png,
      list: async () =>
        await Promise.resolve({
          candidates: [],
          approved: [],
          previous: [],
          imports: [],
        }),
    },
    styles: {
      getStyleProfile: async () => await Promise.resolve(savedProfile),
      listPalettes: async () =>
        await Promise.resolve({ palettes: [], damaged: [] }),
    },
    editing: {
      inspectPixelGrid: vi.fn<Client["editing"]["inspectPixelGrid"]>(),
      previewGridTarget: vi.fn<Client["editing"]["previewGridTarget"]>(),
      previewPixelGrid: vi.fn<Client["editing"]["previewPixelGrid"]>(),
    },
  };
  const utils = createTanstackQueryUtils(client);
  const queries = new QueryClient();
  const element = (current: "generate" | "jobs", capacity = limit) => (
    <QueryClientProvider client={queries}>
      <JobQueue
        view={current}
        jobs={utils.jobs}
        catalog={utils.library}
        references={utils.references}
        referenceLaunch={launch ?? undefined}
        styles={utils.styles}
        editing={utils.editing}
        projectId={projectId}
        diagnosis={{ ...verified, referenceLimit: capacity }}
        generationRecords={generationRecords}
        openComposer={() => {
          rerender(element("generate"));
        }}
      />
    </QueryClientProvider>
  );
  const { rerender } = render(element(view));
  return {
    start,
    saveSet,
    setLimit: (capacity: number) => {
      rerender(element(view, capacity));
    },
  };
}

const stage = async () =>
  await screen.findByRole("region", { name: "Images for Codex" });
const prompt = () => screen.getByRole("textbox", { name: "Prompt" });
const generate = () => screen.getByRole("button", { name: /^Generate/u });
const enabled = async () => {
  await waitFor(() => {
    expect(generate()).toHaveProperty("disabled", false);
  });
};

/** The pictures the only request named. */
async function submitted(start: ReturnType<typeof renderGenerate>["start"]) {
  await waitFor(() => {
    expect(start).toHaveBeenCalledOnce();
  });
  return start.mock.calls[0]?.[0].references;
}

async function openSwapMenu(name: string) {
  await userEvent.click(
    await screen.findByRole("button", { name: new RegExp(`, ${name}$`, "u") })
  );
}

async function pickThird() {
  await openSwapMenu("Ranger");
  await userEvent.click(
    await screen.findByRole("menuitem", { name: "Add without swapping" })
  );
}

describe("Generate with a Reference Set", () => {
  afterEach(cleanup);

  it("shows the default pictures of a launched set and sends exactly those", async () => {
    const { start } = renderGenerate();
    const images = await stage();
    await within(images).findByRole("heading", { name: "Will go to Codex" });
    within(images).getByText("2 of 2 images");
    expect(within(images).getAllByText("Will go")).toHaveLength(2);
    within(images).getByText("A-A010/R1");
    expect(generate()).toHaveProperty("disabled", true);
    await userEvent.type(prompt(), "Thrusts forward");
    await enabled();
    expect(screen.getByText("4 requests, 2 images")).toBeDefined();
    await userEvent.click(generate());
    await expect(submitted(start)).resolves.toStrictEqual({
      sent: [sentKnight, sentThrust],
      kept: [],
    });
    expect(start.mock.calls[0]?.[0].referenceRevisionId).toBeUndefined();
  });

  it("shows what came of the request and asks to review it before sending more", async () => {
    const start = vi.fn<Client["jobs"]["start"]>(async (request) => {
      const { slots } = examples.job;
      return await Promise.resolve(
        jobSchema.parse({ ...examples.job, slots, canCancel: false, request })
      );
    });
    renderGenerate({ start });
    const images = await stage();
    await userEvent.type(prompt(), "Thrusts");
    await enabled();
    await userEvent.click(generate());
    await within(images).findByRole("button", { name: "Review candidates" });
    within(images).getByText(/^\d of \d ready$/u);
    expect(screen.getByText(/Pressing again sends/u)).toBeTruthy();
  });

  it("sends with the keyboard shortcut from the description", async () => {
    const { start } = renderGenerate();
    await stage();
    await userEvent.type(prompt(), "Thrusts");
    await enabled();
    await userEvent.keyboard("{Control>}{Enter}{/Control}");
    await expect(submitted(start)).resolves.toBeDefined();
  });

  it("changes a purpose and takes a picture out without saving the set", async () => {
    const { start, saveSet } = renderGenerate();
    await stage();
    await userEvent.click(
      await screen.findByRole("button", { name: "Take out Knight" })
    );
    expect(screen.getByText("1 of 2 images")).toBeDefined();
    await userEvent.click(
      screen.getByRole("button", { name: "Pose: purpose of Knight, thrust" })
    );
    await userEvent.click(
      await screen.findByRole("menuitemradio", { name: "Style" })
    );
    await userEvent.type(prompt(), "A goblin");
    await enabled();
    await userEvent.click(generate());
    // Room was free, so the picture taken out was not left behind.
    await expect(submitted(start)).resolves.toStrictEqual({
      sent: [{ ...sentThrust, purpose: "style" }],
      kept: [],
    });
    expect(saveSet).not.toHaveBeenCalled();
  });

  it("swaps a picture within capacity by keyboard", async () => {
    const { start } = renderGenerate();
    await stage();
    const swap = await screen.findByRole("button", { name: /, Ranger$/u });
    swap.focus();
    await userEvent.keyboard("{Enter}");
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Swap for Knight, thrust" })
    );
    await userEvent.type(prompt(), "A goblin");
    await enabled();
    await userEvent.click(generate());
    await expect(submitted(start)).resolves.toStrictEqual({
      sent: [sentKnight, sentRanger],
      kept: [],
    });
  });

  it("blocks a third picture until the user keeps two", async () => {
    const { start } = renderGenerate();
    await stage();
    await userEvent.type(prompt(), "Thrusts");
    await pickThird();
    await screen.findByRole("heading", { name: "Take one image out" });
    screen.getByText("3 images picked, 2 can go");
    expect(screen.getByText("One image too many")).toBeDefined();
    expect(generate()).toHaveProperty("disabled", true);
    await userEvent.type(prompt(), "{Control>}{Enter}{/Control}");
    expect(start).not.toHaveBeenCalled();
    const keep = within(screen.getByRole("group", { name: "Keep" }));
    expect(
      keep.getAllByRole("button").map((button) => button.textContent)
    ).toStrictEqual(["Knight + thrust", "Knight + Ranger", "Thrust + Ranger"]);
    await userEvent.click(
      keep.getByRole("button", { name: "Knight + Ranger" })
    );
    await enabled();
    await userEvent.click(generate());
    await expect(submitted(start)).resolves.toStrictEqual({
      sent: [sentKnight, sentRanger],
      kept: [sentThrust],
    });
  });

  it("suggests the character when Codex takes one image", async () => {
    const imported = {
      ...item(ranger, "character"),
      resultId: uuid("c1", 1),
      sourceId: uuid("c2", 1),
      revision: null,
    };
    const { start } = renderGenerate({
      limit: 1,
      generationRecords: [knight, thrust],
      list: {
        sets: [{ ...forestCast, items: [imported, ...forestCast.items] }],
        damaged: [],
      },
    });
    await screen.findByRole("heading", {
      name: "Codex takes 1 image this time. Which one goes?",
    });
    expect(screen.getByText("Suggested. Keeps Knight the same.")).toBeDefined();
    expect(screen.queryByText(/last time/u)).toBeNull();
    await waitFor(() => {
      expect(document.activeElement).toBe(prompt());
    });
    await userEvent.keyboard("Right arm fully out");
    await enabled();
    await userEvent.click(
      screen.getByRole("button", { name: "Generate with Knight only" })
    );
    await expect(submitted(start)).resolves.toStrictEqual({
      sent: [sentKnight],
      kept: [sentThrust],
    });
  });

  it("sends the other picture when the user picks it", async () => {
    const { start } = renderGenerate({
      limit: 1,
      jobs: [
        referenceJob({
          sent: [
            { resultId: knight.resultId, purpose: "character" },
            { resultId: thrust.resultId, purpose: "pose" },
          ],
          kept: [],
        }),
      ],
    });
    await screen.findByText(
      "Pick one, then describe what the other one showed."
    );
    const other = await screen.findByRole("button", {
      name: "Send Knight, thrust",
    });
    await userEvent.click(other);
    expect(other.getAttribute("aria-pressed")).toBe("true");
    await userEvent.type(prompt(), "Red plume");
    await enabled();
    await userEvent.click(
      screen.getByRole("button", { name: "Generate with Knight, thrust only" })
    );
    await expect(submitted(start)).resolves.toStrictEqual({
      sent: [sentThrust],
      kept: [sentKnight],
    });
  });

  it("uses the current diagnosis after a refusal and restores two images after recheck", async () => {
    const start = vi
      .fn<Client["jobs"]["start"]>()
      .mockRejectedValue(new ORPCError("REFERENCE_LIMIT_EXCEEDED"));
    const { setLimit } = renderGenerate({ start });
    await stage();
    await userEvent.type(prompt(), "Thrusts");
    await enabled();
    await userEvent.click(generate());
    await screen.findByText(jobErrors.REFERENCE_LIMIT_EXCEEDED.message);
    expect(screen.getByText("2 of 2 images")).toBeDefined();
    setLimit(1);
    expect(
      screen.getByRole("heading", {
        name: "Codex takes 1 image this time. Which one goes?",
      })
    ).toBeDefined();
    expect(prompt()).toHaveProperty("value", "Thrusts");
    setLimit(2);
    await screen.findByText("2 of 2 images");
    await userEvent.click(generate());
    await waitFor(() => {
      expect(start).toHaveBeenCalledTimes(2);
    });
    expect(start.mock.calls[1]?.[0].references).toStrictEqual({
      sent: [sentKnight, sentThrust],
      kept: [],
    });
  });

  it("lists every picture sent and what stays on this device", async () => {
    renderGenerate({ savedProfile: profile });
    await stage();
    await userEvent.selectOptions(
      await screen.findByRole("combobox", {
        name: "Style Profile for this job",
      }),
      await screen.findByRole("option", { name: "Alevli" })
    );
    await userEvent.type(prompt(), "Thrusts");
    // The profile's own picture does not compete with the picked ones.
    await enabled();
    await userEvent.click(screen.getByRole("button", { name: "What's sent" }));
    const details = await screen.findByRole("dialog", {
      name: "Before you spend",
    });
    expect(
      within(details).getByText("Character · A-A010/R1 · 64 × 64")
    ).toBeDefined();
    expect(
      within(details).getByText("Pose · A-A020/R1 · 64 × 64")
    ).toBeDefined();
    const stays = within(details)
      .getByRole("heading", { name: "Stays on this device" })
      .closest("section");
    expect(stays?.textContent).toContain("Ranger");
    expect(stays?.textContent).toContain("Alevli's own reference picture");
  });

  it("blocks sending while a picked picture is missing", async () => {
    const { start } = renderGenerate({
      list: {
        sets: [
          {
            ...forestCast,
            items: [item(knight, "character"), item(thrust, "pose", false)],
          },
        ],
        damaged: [],
      },
    });
    await screen.findByRole("heading", { name: "One image is missing" });
    await userEvent.type(prompt(), "Thrusts");
    expect(generate()).toHaveProperty("disabled", true);
    await userEvent.click(
      screen.getByRole("button", { name: "Take out Knight, thrust" })
    );
    await enabled();
    await userEvent.click(generate());
    await expect(submitted(start)).resolves.toStrictEqual({
      sent: [sentKnight],
      kept: [],
    });
  });

  it("explains a damaged set and lets the user open another one", async () => {
    const broken = uuid("bad", 1);
    renderGenerate({
      list: { sets: [forestCast], damaged: [broken] },
      launch: { referenceSetId: broken },
    });
    await screen.findByText(/^This Reference Set can't be read\./u);
    expect(generate()).toHaveProperty("disabled", true);
    await userEvent.click(
      screen.getByRole("button", { name: /Choose a set$/u })
    );
    await userEvent.click(
      await screen.findByRole("menuitemradio", { name: "Forest cast" })
    );
    await screen.findByRole("heading", { name: "Will go to Codex" });
  });

  it("offers a retry when the sets can't be read", async () => {
    const listSets = vi
      .fn<Client["references"]["listSets"]>()
      .mockRejectedValueOnce(new ORPCError("READ_FAILED"))
      .mockResolvedValue({ sets: [forestCast], damaged: [] });
    renderGenerate({ listSets });
    await userEvent.click(
      await screen.findByRole("button", { name: "Try again" })
    );
    await expect(
      screen.findByRole("heading", { name: "Will go to Codex" })
    ).resolves.toBeDefined();
  });

  it("says so when there are no sets and no Assets", async () => {
    renderGenerate({
      launch: null,
      list: { sets: [], damaged: [] },
      generationRecords: [],
    });
    await userEvent.click(
      screen.getByRole("button", { name: "From reference" })
    );
    await screen.findByText(
      "No Reference Sets yet. Save pictures as a set in the Library."
    );
    expect(
      screen.getByText("Approve a Candidate in Jobs or the Library first.")
    ).toBeDefined();
    expect(generate()).toHaveProperty("disabled", true);
  });

  it("opens a set from the form and goes back to one approved Revision", async () => {
    const { start } = renderGenerate({ launch: null });
    await userEvent.click(
      screen.getByRole("button", { name: "From reference" })
    );
    await userEvent.selectOptions(
      await screen.findByRole("combobox", {
        name: "Start from a Reference Set",
      }),
      setId
    );
    await stage();
    await userEvent.click(
      await screen.findByRole("button", { name: /Forest cast$/u })
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Use one approved Revision" })
    );
    await userEvent.selectOptions(
      await screen.findByRole("combobox", {
        name: "Approved Revision Reference (optional)",
      }),
      knight.approvedRevision.revisionId
    );
    await userEvent.type(prompt(), "A variant");
    await enabled();
    await userEvent.click(generate());
    await expect(submitted(start)).resolves.toBeUndefined();
    expect(start.mock.calls[0]?.[0].referenceRevisionId).toBe(
      knight.approvedRevision.revisionId
    );
  });

  it("restores the pictures of a reused request", async () => {
    const { start } = renderGenerate({
      launch: null,
      view: "jobs",
      jobs: [
        referenceJob({
          sent: [{ ...sentKnight, purpose: "character" }],
          kept: [{ ...sentThrust, purpose: "pose" }],
        }),
      ],
    });
    const rail = await screen.findByRole("navigation", {
      name: "Generation jobs",
    });
    await userEvent.click(
      await within(rail).findByRole("button", { name: /Knight thrusts/u })
    );
    await userEvent.click(
      await screen.findByRole("button", { name: /^Reuse/u })
    );
    const images = await stage();
    await within(images).findByText("1 of 2 images");
    expect(
      within(images).getByRole("button", { name: /Forest cast$/u })
    ).toBeDefined();
    await enabled();
    await userEvent.click(generate());
    await expect(submitted(start)).resolves.toStrictEqual({
      sent: [sentKnight],
      kept: [sentThrust],
    });
  });

  it("picks another character after the first one", async () => {
    const user = userEvent.setup();
    renderGenerate({ launch: null });
    await user.click(screen.getByRole("button", { name: "Animation" }));
    const picks = await screen.findByRole("region", {
      name: "Pick a character",
    });
    await user.click(within(picks).getByRole("button", { name: "Ranger" }));
    const picked = screen.getByRole("region", { name: "Character" });
    within(picked).getByText("Ranger");
    await user.click(within(picked).getByRole("button", { name: "Change" }));
    const again = screen.getByRole("region", { name: "Pick a character" });
    await user.click(within(again).getByRole("button", { name: "Knight" }));
    expect(
      screen.getByRole("region", { name: "Character" }).textContent
    ).toContain("Knight");
  });

  it("goes back from a character to all of them and keeps the motion", async () => {
    const user = userEvent.setup();
    renderGenerate({ launch: null });
    await user.click(screen.getByRole("button", { name: "Animation" }));
    expect(screen.queryByRole("button", { name: "All characters" })).toBeNull();
    const picks = await screen.findByRole("region", {
      name: "Pick a character",
    });
    await user.click(within(picks).getByRole("button", { name: "Ranger" }));
    await user.click(screen.getByRole("button", { name: /^Run/u }));
    await user.click(
      await screen.findByRole("button", { name: "All characters" })
    );
    const again = screen.getByRole("region", { name: "Pick a character" });
    expect(again.contains(document.activeElement)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "All characters" })).toBeNull();
    expect(
      screen.getByRole("button", { name: /^Run/u }).getAttribute("aria-pressed")
    ).toBe("true");
  });
});
