// @vitest-environment jsdom
import type {
  CodexDiagnosis,
  GenerationJob,
  Project,
  ReferenceSet,
  ReferenceSetList,
  SaveReferenceSetInput,
  UsageLimit,
  VfxPartRole,
  VfxSendPreview,
  contract,
} from "@gameartcraft/contracts";
import { jobSchema, startJobInputSchema } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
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

import examples from "../../../packages/contracts/tests/fixtures/jobs.json";
import { GenerationTypes } from "../src/renderer/features/generation/ui/components/generation-types";
import { JobQueue } from "../src/renderer/features/jobs/ui/job-queue";
import { EffectGenerate } from "../src/renderer/features/vfx/ui/generate/effect-generate";
import { useEffectForm } from "../src/renderer/features/vfx/ui/generate/use-effect-form";

type Client = ContractRouterClient<typeof contract>;

const projectId = "77777777-7777-4777-8777-777777777777";
const uuid = (head: string) =>
  `${head.padEnd(8, "0")}-0000-4000-8000-000000000001`;
const png = "data:image/png;base64,AAAA";
const joined = "data:image/png;base64,JOINED";
const joinedSha = "9".repeat(64);

function approved(number: number, name: string) {
  const revision = {
    assetId: uuid(`a${number}`),
    revisionId: uuid(`e${number}`),
    sourceId: uuid(`5${number}`),
    sha256: String(number).repeat(64),
  };
  const result = {
    resultId: uuid(`c${number}`),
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
      width: 96,
      height: 96,
      hasAlpha: true,
    },
  } satisfies Project["generationRecords"][number];
}

const glow = approved(1, "Soft glow");
const ring = approved(2, "Rune ring");
const sparks = approved(3, "Gold sparks");
const smoke = approved(4, "Smoke");
const records = [glow, ring, sparks, smoke];

const item = (
  entry: ReturnType<typeof approved>,
  part?: VfxPartRole,
  available = true
): ReferenceSet["items"][number] => ({
  resultId: entry.resultId,
  purpose: "style",
  sourceId: entry.sourceId,
  sha256: entry.revisionResult.sha256,
  width: 96,
  height: 96,
  revision: entry.approvedRevision,
  available,
  ...(part && { part }),
});
const spellParts: ReferenceSet = {
  id: uuid("5e7"),
  name: "Spell parts",
  items: [
    item(glow, "glow"),
    item(ring, "ring"),
    item(sparks, "sparks"),
    item(smoke, "smoke"),
  ],
};

const sent: VfxSendPreview = {
  image: {
    name: "spell-parts.png",
    width: 420,
    height: 96,
    picture: joinedSha,
  },
  text: [
    "Left: the glow. Keep its shape and colour.",
    "Middle: the ring. Keep its shape and colour.",
    "Right: sparks. Use their colour only.",
    "A forest ward",
    "8 frames in one row, looping. Transparent background, or flat #FF00FF if that is not possible.",
  ],
  fallbackBackground: "#FF00FF",
  pictures: { [joinedSha]: joined },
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

const image = async () => await Promise.resolve(png);
const accepted: GenerationJob = jobSchema.parse(examples.job);

function open({
  list = { sets: [spellParts], damaged: [] },
  listSets,
  sendPreview = async () => await Promise.resolve(sent),
  start = vi
    .fn<Client["jobs"]["start"]>()
    .mockImplementation(async () => await Promise.resolve(accepted)),
  usage = { state: "available" },
  jobs = [],
}: {
  list?: ReferenceSetList;
  listSets?: Client["references"]["listSets"];
  sendPreview?: Client["vfx"]["sendPreview"];
  start?: ReturnType<typeof vi.fn<Client["jobs"]["start"]>>;
  usage?: UsageLimit;
  jobs?: GenerationJob[];
} = {}) {
  const saveSet = vi
    .fn<Client["references"]["saveSet"]>()
    .mockImplementation(async (input: SaveReferenceSetInput) => {
      const set = list.sets.find(({ id }) => id === input.editingId);
      if (!set) {
        throw new ORPCError("RECORD_NOT_FOUND");
      }
      return await Promise.resolve({
        ...set,
        items: input.items.flatMap(({ resultId, part }) => {
          const saved = set.items.find((entry) => entry.resultId === resultId);
          return saved ? [{ ...saved, part }] : [];
        }),
      });
    });
  const preview = vi.fn<Client["vfx"]["sendPreview"]>(sendPreview);
  const openJob = vi.fn<(jobId: string) => void>();
  const client = {
    jobs: {
      start,
      preview: image,
      referencePreview: image,
      list: async () => await Promise.resolve(jobs),
      usageLimit: async () => await Promise.resolve(usage),
      journal: async () =>
        await Promise.resolve({ state: "available", damagedJobIds: [] }),
      recheckUsageLimit: vi.fn<Client["jobs"]["recheckUsageLimit"]>(),
      continueAfterLimit: vi.fn<Client["jobs"]["continueAfterLimit"]>(),
      cancel: vi.fn<Client["jobs"]["cancel"]>(),
      retry: vi.fn<Client["jobs"]["retry"]>(),
      clipPreview: vi.fn<Client["jobs"]["clipPreview"]>(),
      editClipReview: vi.fn<Client["jobs"]["editClipReview"]>(),
      setJournalAside: vi.fn<Client["jobs"]["setJournalAside"]>(),
    },
    references: {
      listSets: listSets ?? (async () => await Promise.resolve(list)),
      saveSet,
      deleteSet: vi.fn<Client["references"]["deleteSet"]>(),
    },
    library: {
      preview: image,
      list: async () =>
        await Promise.resolve({
          candidates: [],
          approved: [],
          previous: [],
          imports: [],
        }),
    },
    styles: {
      getStyleProfile: async () => await Promise.resolve(null),
      listPalettes: async () =>
        await Promise.resolve({ palettes: [], damaged: [] }),
    },
    editing: {
      inspectPixelGrid: vi.fn<Client["editing"]["inspectPixelGrid"]>(),
      previewPixelGrid: vi.fn<Client["editing"]["previewPixelGrid"]>(),
    },
    vfx: { sendPreview: preview },
  };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The screen calls only the procedures above.
  const orpc = createTanstackQueryUtils(client as unknown as Client);
  const queries = new QueryClient();
  function Host({
    view,
    single,
  }: {
    view: "generate" | "jobs";
    single: boolean;
  }) {
    const effectForm = useEffectForm(orpc.jobs, projectId, openJob);
    return (
      <JobQueue
        view={view}
        jobs={orpc.jobs}
        catalog={orpc.library}
        styles={orpc.styles}
        editing={orpc.editing}
        projectId={projectId}
        diagnosis={verified}
        generationRecords={records}
        otherFormat={single ? undefined : "effect"}
        renderKitComposer={(gate) => (
          <EffectGenerate
            orpc={orpc}
            projectId={projectId}
            records={records}
            gate={gate}
            effectForm={effectForm}
          />
        )}
      />
    );
  }
  const element = (view: "generate" | "jobs", single = false) => (
    <QueryClientProvider client={queries}>
      <Host view={view} single={single} />
    </QueryClientProvider>
  );
  const { rerender } = render(element("generate"));
  return {
    user: userEvent.setup(),
    saveSet,
    start,
    preview,
    openJob,
    show: (view: "generate" | "jobs") => {
      rerender(element(view));
    },
    /** Switches the generation type. */
    choose: (type: "single" | "effect") => {
      rerender(element("generate", type === "single"));
    },
  };
}

const prompt = () => screen.getByRole("textbox", { name: "Describe it" });
const stage = () => screen.getByRole("region", { name: "Parts for Codex" });
const shelf = () => screen.getByRole("region", { name: "Reference Set" });
const add = async (name: string) =>
  await screen.findByRole("button", { name: `Add ${name}` });
const generate = () => screen.getByRole("button", { name: /^Generate/u });
const pressed = (name: string) =>
  screen.getByRole("button", { name, pressed: true });
const description = (element: HTMLElement) =>
  document.querySelector(`#${element.getAttribute("aria-describedby") ?? ""}`)
    ?.textContent;

async function alertSays(text: string) {
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain(text);
}

async function addThree(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await add("Soft glow"));
  await user.click(await add("Rune ring"));
  await user.click(await add("Gold sparks"));
}

const plays = () =>
  within(screen.getByRole("group", { name: "Plays" })).getByRole("button", {
    pressed: true,
  }).textContent;

describe("Generate an effect", () => {
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
    vi.restoreAllMocks();
  });

  it("offers Effect next to the other generation types", async () => {
    const choose = vi.fn<(mode: string) => void>();
    render(<GenerationTypes type="single" onType={choose} />);
    await userEvent.click(screen.getByRole("button", { name: "Effect" }));
    expect(choose).toHaveBeenCalledExactlyOnceWith("effect");
    screen.getByRole("button", { name: "Image", pressed: true }).focus();
    await userEvent.keyboard("{ArrowRight}{Enter}");
    expect(choose).toHaveBeenLastCalledWith("animation");
  });

  it("plays a hit once unless the user loops it", async () => {
    const { user } = open();
    const seen = [plays()];
    await user.click(screen.getByRole("button", { name: "Impact" }));
    seen.push(plays());
    await user.click(screen.getByRole("button", { name: "Loop" }));
    seen.push(plays());
    await user.click(screen.getByRole("button", { name: "Projectile" }));
    seen.push(plays());
    expect(seen).toStrictEqual(["Loop", "Once", "Loop", "Loop"]);
  });

  it("sends only the words when no part is added", async () => {
    const { user, start, openJob } = open();
    await screen.findByText("Only your words go to Codex");
    screen.getByText("0 of 2 images");
    screen.getByText("3 requests, text only");
    await waitFor(() => {
      expect(description(generate())).toBe(
        "Write a prompt to turn on Generate."
      );
    });

    await user.type(prompt(), "A forest ward ");
    screen.getByText("14 / 8192");
    await waitFor(() => {
      expect(generate()).toHaveProperty("disabled", false);
    });
    await user.click(generate());
    await waitFor(() => {
      expect(openJob).toHaveBeenCalledExactlyOnceWith(accepted.id);
    });
    const request = startJobInputSchema.parse(start.mock.calls[0]?.[0]);
    expect(request).toMatchObject({
      projectId,
      prompt: "A forest ward",
      candidateCount: 3,
      settings: {
        artType: "pixelArt",
        grid: "none",
        targetSize: { width: 96, height: 96 },
        transparentBackground: true,
      },
      vfx: { effect: "aura", plays: "loop", frames: 8, parts: [] },
    });
  });

  it("sends the added parts from left to right with every chosen setting", async () => {
    const { user, start } = open();
    await addThree(user);
    expect(pressed("From reference")).toBeTruthy();
    within(stage()).getByText(/^Three parts, joined into one image\./u);
    screen.getByText("1 of 2 images");
    expect(within(shelf()).getAllByText("Will go")).toHaveLength(3);
    await user.type(prompt(), "A forest ward");
    await user.click(screen.getByRole("button", { name: "Projectile" }));
    await user.click(screen.getByRole("button", { name: "Once" }));
    await user.click(
      within(screen.getByRole("group", { name: "Frames" })).getByRole(
        "button",
        { name: "6" }
      )
    );
    await user.click(screen.getByRole("button", { name: "128" }));
    await user.click(
      within(screen.getByRole("group", { name: "Candidates" })).getByRole(
        "button",
        { name: "1" }
      )
    );
    screen.getByText("1 request, 1 image");
    await user.click(
      screen.getByRole("button", { name: "Generate 1 candidate" })
    );
    await waitFor(() => {
      expect(start).toHaveBeenCalledOnce();
    });
    expect(startJobInputSchema.parse(start.mock.calls[0]?.[0])).toMatchObject({
      candidateCount: 1,
      settings: { targetSize: { width: 128, height: 128 } },
      vfx: {
        effect: "projectile",
        plays: "once",
        frames: 6,
        parts: [
          { resultId: glow.resultId, role: "glow" },
          { resultId: ring.resultId, role: "ring" },
          { resultId: sparks.resultId, role: "sparks" },
        ],
      },
    });
  });

  it("says why AI edit is not available", async () => {
    const { user } = open();
    const edit = screen.getByRole("button", { name: "AI edit" });
    expect(edit.getAttribute("aria-disabled")).toBe("true");
    expect(description(edit)).toBe("AI edit is not available for effects.");
    await user.click(edit);
    expect(pressed("Text only")).toBeTruthy();
  });

  it("says why a fourth part can't be added", async () => {
    const { user } = open();
    await addThree(user);
    const fourth = await add("Smoke");
    expect(fourth.getAttribute("aria-disabled")).toBe("true");
    expect(description(fourth)).toBe(
      "Three parts fit in one image. Take one out first."
    );
    await user.click(fourth);
    expect(within(stage()).queryByText("Smoke")).toBeNull();

    await user.click(
      screen.getByRole("button", { name: "Take out Rune ring" })
    );
    await user.click(await add("Smoke"));
    within(stage()).getByText("Smoke", { selector: "strong" });
  });

  it("gives a part without a role the first free one", async () => {
    const { user } = open({
      list: {
        sets: [
          {
            ...spellParts,
            items: [item(smoke), item(glow, "glow"), item(ring)],
          },
        ],
        damaged: [],
      },
    });
    await user.click(await add("Soft glow"));
    await user.click(await add("Smoke"));
    await user.click(await add("Rune ring"));
    expect(
      within(stage())
        .getAllByRole("button", { name: /: role of/u })
        .map((button) => button.getAttribute("aria-label"))
    ).toStrictEqual([
      "Glow: role of Soft glow",
      "Ring: role of Smoke",
      "Sparks: role of Rune ring",
    ]);
  });

  it("saves a role chosen on the stage to the set", async () => {
    const { user, saveSet } = open();
    await user.click(await add("Rune ring"));
    await user.click(
      screen.getByRole("button", { name: "Ring: role of Rune ring" })
    );
    await user.click(
      await screen.findByRole("menuitemradio", { name: "Smoke" })
    );
    await screen.findByRole("button", { name: "Smoke: role of Rune ring" });
    expect(saveSet).toHaveBeenCalledOnce();
    expect(saveSet.mock.calls[0]?.[0]).toStrictEqual({
      projectId,
      editingId: spellParts.id,
      name: "Spell parts",
      items: [
        { resultId: glow.resultId, purpose: "style", part: "glow" },
        { resultId: ring.resultId, purpose: "style", part: "smoke" },
        { resultId: sparks.resultId, purpose: "style", part: "sparks" },
        { resultId: smoke.resultId, purpose: "style", part: "smoke" },
      ],
    });
  });

  it("keeps the role for this effect and offers a retry when the set can't be saved", async () => {
    const { user, saveSet } = open();
    saveSet.mockRejectedValueOnce(new ORPCError("WRITE_FAILED"));
    await user.click(await add("Rune ring"));
    await user.click(
      screen.getByRole("button", { name: "Ring: role of Rune ring" })
    );
    await user.click(
      await screen.findByRole("menuitemradio", { name: "Glow" })
    );
    await alertSays(
      "Could not save the change. Check storage and permissions."
    );
    screen.getByRole("button", { name: "Glow: role of Rune ring" });
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => {
      expect(screen.queryByRole("alert")).toBeNull();
    });
    expect(saveSet).toHaveBeenCalledTimes(2);
  });

  it("keeps the parts while Text only is on", async () => {
    const { user, start } = open();
    await addThree(user);
    await user.type(prompt(), "A ward");
    await user.click(screen.getByRole("button", { name: "Text only" }));
    expect(within(stage()).getAllByText("Drawn from your words")).toHaveLength(
      3
    );
    expect(description(await add("Smoke"))).toBe(
      "Three parts are kept. Switch to From reference to take one out."
    );
    await user.click(screen.getByRole("button", { name: "From reference" }));
    expect(within(shelf()).getAllByText("Will go")).toHaveLength(3);
    await user.click(screen.getByRole("button", { name: "Text only" }));
    await user.click(generate());
    await waitFor(() => {
      expect(start).toHaveBeenCalledOnce();
    });
    expect(start.mock.calls[0]?.[0].vfx?.parts).toStrictEqual([]);
  });

  it("waits for a part in From reference", async () => {
    const { user } = open();
    await user.type(prompt(), "A ward");
    await user.click(screen.getByRole("button", { name: "From reference" }));
    expect(generate()).toHaveProperty("disabled", true);
    expect(description(generate())).toBe("Add a part, or switch to Text only.");
  });

  it("shows the core's own text and picture before anything is sent", async () => {
    const { user, preview, start } = open();
    await addThree(user);
    await user.type(prompt(), " A forest ward");
    await user.click(screen.getByRole("button", { name: "What’s sent" }));
    const dialog = await screen.findByRole("dialog", { name: "What’s sent" });
    await within(dialog).findByText(/^8 frames in one row/u);
    expect(
      sent.text.filter((line) => within(dialog).queryByText(line) === null)
    ).toStrictEqual([]);
    expect(
      within(dialog)
        .getByRole("img", { name: "The joined parts" })
        .getAttribute("src")
    ).toBe(joined);
    within(dialog).getByText("spell-parts.png · 420 × 96");
    within(dialog).getByText("Made from three parts on this device");
    within(dialog).getByText("the same in all 3 requests");
    within(dialog).getByText(
      "Smoke, the snow and cave scenes, and every edit you make later."
    );
    expect(preview.mock.calls.at(-1)?.[0]).toStrictEqual({
      projectId,
      prompt: "A forest ward",
      targetSize: 96,
      vfx: {
        effect: "aura",
        plays: "loop",
        frames: 8,
        parts: [
          { resultId: glow.resultId, role: "glow" },
          { resultId: ring.resultId, role: "ring" },
          { resultId: sparks.resultId, role: "sparks" },
        ],
      },
    });
    expect(start).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("names the fallback color the core picked", async () => {
    const { user } = open({
      sendPreview: async () =>
        await Promise.resolve({ ...sent, fallbackBackground: "#00FFFF" }),
    });
    await user.click(await add("Soft glow"));
    await expect(
      screen.findByText(
        "Asks for a transparent background. If Codex can’t, it uses cyan, the color farthest from your part."
      )
    ).resolves.toBeTruthy();
  });

  it("says when what would be sent can't be read", async () => {
    const { user } = open({
      sendPreview: async () => {
        await Promise.resolve();
        throw new ORPCError("PART_UNAVAILABLE");
      },
    });
    await user.click(await add("Soft glow"));
    await waitFor(() => {
      expect(description(generate())).toBe(
        "A saved part can't be read. Check the project files."
      );
    });
    await user.click(screen.getByRole("button", { name: "What’s sent" }));
    const dialog = await screen.findByRole("dialog", { name: "What’s sent" });
    await alertSays("A saved part can't be read. Check the project files.");
    expect(dialog.textContent).not.toContain("Text, word for word");
  });

  it("works from the keyboard and never loses the focus", async () => {
    const { user, start } = open();
    const first = await add("Soft glow");
    first.focus();
    await user.keyboard("{Enter}");
    expect(document.activeElement?.getAttribute("aria-label")).toBe(
      "Glow: role of Soft glow"
    );
    await user.tab();
    await user.keyboard("{Enter}");
    expect(document.activeElement?.getAttribute("aria-label")).toBe(
      "Add Soft glow"
    );
    await user.keyboard("{Enter}");
    await user.type(prompt(), "A ward");
    await waitFor(() => {
      expect(generate()).toHaveProperty("disabled", false);
    });
    await user.keyboard("{Control>}{Enter}{/Control}");
    await waitFor(() => {
      expect(start).toHaveBeenCalledOnce();
    });
  });

  it("keeps the draft while another tab is open", async () => {
    const { user, show } = open();
    await user.click(await add("Soft glow"));
    await user.type(prompt(), "A ward");
    show("jobs");
    show("generate");
    expect(prompt()).toHaveProperty("value", "A ward");
    within(stage()).getByText("Soft glow", { selector: "strong" });
  });

  it("repeats the same request after an unconfirmed submission", async () => {
    const start = vi
      .fn<Client["jobs"]["start"]>()
      .mockRejectedValueOnce(new Error("lost"))
      .mockResolvedValue(accepted);
    const { user, openJob } = open({ start });
    await user.type(prompt(), "A ward");
    await user.click(generate());
    await alertSays("Open Jobs to check");
    await user.click(generate());
    await waitFor(() => {
      expect(openJob).toHaveBeenCalledOnce();
    });
    expect(start.mock.calls[1]?.[0].requestId).toBe(
      start.mock.calls[0]?.[0].requestId
    );
  });

  it("keeps the draft and its request ID while another type is chosen", async () => {
    const start = vi
      .fn<Client["jobs"]["start"]>()
      .mockRejectedValueOnce(new Error("lost"))
      .mockResolvedValue(accepted);
    const { user, choose, openJob } = open({ start });
    await user.type(prompt(), "A ward");
    await user.click(generate());
    await alertSays("Open Jobs to check");
    choose("single");
    expect(screen.queryByRole("textbox", { name: "Describe it" })).toBeNull();
    choose("effect");
    expect(prompt()).toHaveProperty("value", "A ward");
    await alertSays("Open Jobs to check");
    await waitFor(() => {
      expect(generate()).toHaveProperty("disabled", false);
    });
    await user.click(generate());
    await waitFor(() => {
      expect(openJob).toHaveBeenCalledOnce();
    });
    expect(start.mock.calls[1]?.[0].requestId).toBe(
      start.mock.calls[0]?.[0].requestId
    );
    // The confirmed draft is done; the next effect starts empty.
    await waitFor(() => {
      expect(prompt()).toHaveProperty("value", "");
    });
  });

  it("fills the description from a recent effect prompt", async () => {
    const { user } = open({
      jobs: [
        accepted,
        jobSchema.parse({
          ...examples.job,
          id: uuid("b"),
          request: {
            ...examples.job.request,
            prompt: "An ice ward",
            settings: {
              artType: "pixelArt",
              grid: "none",
              targetSize: { width: 96, height: 96 },
              transparentBackground: true,
            },
            vfx: { effect: "aura", plays: "loop", frames: 8, parts: [] },
          },
        }),
      ],
    });
    await user.click(
      await screen.findByRole("button", { name: "Recent prompts" })
    );
    const items = await screen.findAllByRole("menuitem");
    expect(items.map(({ textContent }) => textContent)).toStrictEqual([
      "An ice ward",
    ]);
    await user.click(items[0]);
    expect(prompt()).toHaveProperty("value", "An ice ward");
  });

  it("stops at a missing part", async () => {
    const { user } = open({
      list: {
        sets: [
          {
            ...spellParts,
            items: [item(glow, "glow", false), item(ring, "ring")],
          },
        ],
        damaged: [],
      },
    });
    await within(
      await screen.findByRole("region", { name: "Reference Set" })
    ).findByText("Missing");
    expect(screen.queryByRole("button", { name: "Add Soft glow" })).toBeNull();
    await user.click(await add("Rune ring"));
    within(stage()).getByText("Rune ring", { selector: "strong" });
  });

  it("says where sets come from when the project has none", async () => {
    open({ list: { sets: [], damaged: [] } });
    await expect(
      screen.findByText(
        "No Reference Sets yet. Save pictures as a set in the Library."
      )
    ).resolves.toBeTruthy();
  });

  it("reads the sets again after an error", async () => {
    const listSets = vi
      .fn<Client["references"]["listSets"]>()
      .mockRejectedValueOnce(new ORPCError("READ_FAILED"))
      .mockResolvedValue({ sets: [spellParts], damaged: [] });
    const { user } = open({ listSets });
    await alertSays("Could not read the Reference Sets.");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await expect(add("Soft glow")).resolves.toBeTruthy();
  });

  it("holds Generate while offline and during a usage limit", async () => {
    const { user } = open({
      usage: { state: "blocked", resetsAt: null },
    });
    await user.type(prompt(), "A ward");
    expect(generate()).toHaveProperty("disabled", true);
    expect(description(generate())).toBe("Generation is paused.");
    await screen.findByRole("region", { name: "Generation usage limit" });

    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    await waitFor(() => {
      expect(description(generate())).toBe(
        "Offline. Generation and AI Edit require a connection."
      );
    });
    // The parts and the preview stay on this Mac, so they still work.
    await user.click(await add("Soft glow"));
    await screen.findByText(/^Asks for a transparent background\. If/u);
    online.mockRestore();
  });
});
