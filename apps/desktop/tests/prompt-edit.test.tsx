// @vitest-environment jsdom
import {
  assetNameSchema,
  startJobInputSchema,
  jobSchema,
  libraryRecordResultSchema,
} from "@gameartcraft/contracts";
import type {
  contract,
  LibraryRecord,
  Project,
  StyleProfile,
} from "@gameartcraft/contracts";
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

import correction from "../../../packages/contracts/tests/fixtures/correction-approval.json";
import examples from "../../../packages/contracts/tests/fixtures/jobs.json";
import libraryExample from "../../../packages/contracts/tests/fixtures/library-record.json";
import { GenerateForm } from "../src/renderer/features/generation/ui/forms/generate-form";

type Client = ContractRouterClient<typeof contract>;

const { projectId, correctionParent } = correction.input;
const job = jobSchema.parse(examples.editJob);
const generationRecords: Project["generationRecords"] = [
  {
    ...correction.approval.revision,
    approvedRevision: correctionParent,
    revisionResult: correction.approval.revision,
    activeRevision: true,
  },
];

function setup(
  start: Client["jobs"]["start"],
  records = generationRecords,
  editLaunch?: { revisionId: string },
  hdDelivery?: LibraryRecord["hdDelivery"],
  profile: StyleProfile | null = null
) {
  const record = libraryRecordResultSchema.parse({ Ok: libraryExample.detail });
  if (!("Ok" in record)) {
    throw new Error("Expected a Library Record fixture");
  }
  const client = createTanstackQueryUtils({
    jobs: {
      start,
      referencePreview: vi
        .fn<Client["jobs"]["referencePreview"]>()
        .mockResolvedValue("data:image/png;base64,approved"),
      list: vi.fn<Client["jobs"]["list"]>().mockResolvedValue([]),
      preview: vi
        .fn<Client["jobs"]["preview"]>()
        .mockResolvedValue("data:image/png;base64,draft"),
    },
    styles: {
      getStyleProfile: vi
        .fn<Client["styles"]["getStyleProfile"]>()
        .mockResolvedValue(profile),
      listPalettes: vi
        .fn<Client["styles"]["listPalettes"]>()
        .mockResolvedValue({ palettes: [], damaged: [] }),
    },
    library: {
      record: vi.fn<Client["library"]["record"]>().mockResolvedValue({
        ...record.Ok,
        hdDelivery,
      }),
    },
  });
  const openJob = vi.fn<(jobId: string) => void>();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <GenerateForm
        jobs={client.jobs}
        revisionRecord={client.library.record}
        styles={client.styles}
        projectId={projectId}
        generationRecords={records}
        canGenerate
        availability="verified"
        listing={[]}
        setAside={new Set()}
        openJob={openJob}
        renderStage={() => null}
        usageError={false}
        journalUnavailable={false}
        editLaunch={editLaunch}
      />
    </QueryClientProvider>
  );
  return openJob;
}

async function draftEdit(user: ReturnType<typeof userEvent.setup>) {
  screen.getByRole("button", { name: "AI edit" }).focus();
  await user.keyboard("{Enter}");
  await user.selectOptions(
    screen.getByRole("combobox", { name: "Choose Source Revision" }),
    correctionParent.revisionId
  );
  const prompt = screen.getByRole<HTMLTextAreaElement>("textbox", {
    name: "Prompt",
  });
  await user.type(prompt, "Make the sword blue");
  const source = within(
    screen.getByRole("region", { name: "Source Revision" })
  );
  const preview = await source.findByRole("img");
  const submit = screen.getByRole("button", { name: "Generate 1 edit" });
  await waitFor(() => {
    expect(submit.hasAttribute("disabled")).toBeFalsy();
  });
  return { prompt, preview, submit };
}

const optionsOf = (name: string) =>
  within(screen.getByRole("combobox", { name }))
    .getAllByRole<HTMLOptionElement>("option")
    .map(({ value }) => value);

describe("AI prompt edit", () => {
  afterEach(cleanup);

  it("sends a Walk and a separately described motion from the same approved Revision", async () => {
    const start = vi
      .fn<Client["jobs"]["start"]>()
      .mockImplementation(
        async (request) => await Promise.resolve({ ...job, request })
      );
    setup(start);
    const user = userEvent.setup();
    screen.getByRole("button", { name: "Animation" }).focus();
    await user.keyboard("{Enter}");
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Choose Reference" }),
      correctionParent.revisionId
    );
    const submit = screen.getByRole("button", {
      name: /^Generate (?:Walk|clip) · 1 AI request$/u,
    });
    await waitFor(() => {
      expect(submit.hasAttribute("disabled")).toBeFalsy();
    });
    submit.focus();
    await user.keyboard("{Enter}");
    await waitFor(() => {
      expect(start).toHaveBeenCalledOnce();
    });
    expect(start.mock.calls[0]?.[0]).toMatchObject({
      motion: "walk",
      prompt: "Walk",
      candidateCount: 1,
      referenceRevisionId: correctionParent.revisionId,
    });
    await user.click(screen.getByRole("button", { name: "Custom motion" }));
    expect(submit.hasAttribute("disabled")).toBeTruthy();
    await user.type(
      screen.getByRole("textbox", { name: "Motion description" }),
      "Raise the shield"
    );
    await user.click(submit);
    await waitFor(() => {
      expect(start).toHaveBeenCalledTimes(2);
    });
    expect(start.mock.calls[1]?.[0]).toMatchObject({
      motion: "custom",
      prompt: "Raise the shield",
      candidateCount: 1,
      referenceRevisionId: correctionParent.revisionId,
    });
  });

  it("uses the core Unicode whitespace set for prompts and Asset names", () => {
    for (const padding of ["\u0085", "\u00A0", "\u2003", "\n"]) {
      expect(
        startJobInputSchema.safeParse({ ...job.request, prompt: padding })
          .success
      ).toBeFalsy();
      const text = `${padding}Knight${padding}`;
      expect(
        startJobInputSchema.parse({ ...job.request, prompt: text }).prompt
      ).toBe("Knight");
      expect(
        jobSchema.parse({ ...job, request: { ...job.request, prompt: text } })
          .request.prompt
      ).toBe(text);
      expect(assetNameSchema.parse(text)).toBe("Knight");
    }
    expect(assetNameSchema.parse("\uFEFFKnight")).toBe("\uFEFFKnight");
  });

  it("limits new prompts to 8192 UTF-16 units, including supplementary characters", () => {
    const request = { ...job.request, prompt: "🌲".repeat(4096) };
    expect(startJobInputSchema.safeParse(request).success).toBeTruthy();
    expect(
      startJobInputSchema.safeParse({
        ...request,
        prompt: `${request.prompt}a`,
      }).success
    ).toBeFalsy();
  });

  it("keeps the approved HD size and leaves the pixel grid off when launched from Library", async () => {
    const start = vi
      .fn<Client["jobs"]["start"]>()
      .mockImplementation(
        async (request) => await Promise.resolve({ ...job, request })
      );
    const size = { width: 96, height: 64 };
    setup(
      start,
      generationRecords.map((entry) => ({
        ...entry,
        revisionResult: { ...correction.approval.revision, ...size },
      })),
      { revisionId: correctionParent.revisionId },
      { sourceSize: size, targetSize: size }
    );
    const user = userEvent.setup();
    await user.type(
      screen.getByRole("textbox", { name: "Prompt" }),
      "Make the sword blue"
    );
    const submit = screen.getByRole("button", { name: "Generate 1 edit" });
    await waitFor(() => {
      expect(submit.hasAttribute("disabled")).toBeFalsy();
    });
    await user.click(submit);
    await waitFor(() => {
      expect(start.mock.calls[0]?.[0].settings).toMatchObject({
        artType: "hd",
        grid: "none",
        targetSize: size,
      });
    });
  });

  it("switches a previous source to the active Revision of the same Asset without losing the draft", async () => {
    const start = vi
      .fn<Client["jobs"]["start"]>()
      .mockImplementation(
        async (request) => await Promise.resolve({ ...job, request })
      );
    const active = correction.approval;
    setup(start, [
      ...generationRecords.map((entry) => ({
        ...entry,
        activeRevision: false,
      })),
      {
        ...active.revision,
        approvedRevision: {
          assetId: active.assetId,
          revisionId: active.revisionId,
          sourceId: active.revision.sourceId,
          sha256: active.revision.sha256,
        },
        revisionResult: active.revision,
        activeRevision: true,
      },
    ]);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "AI edit" }));
    const picker = screen.getByRole<HTMLSelectElement>("combobox", {
      name: "Choose Source Revision",
    });
    await user.selectOptions(picker, correctionParent.revisionId);
    const prompt = screen.getByRole<HTMLTextAreaElement>("textbox", {
      name: "Prompt",
    });
    await user.type(prompt, "Kılıcı mavi yap");
    const submit = screen.getByRole<HTMLButtonElement>("button", {
      name: "Generate 1 edit",
    });
    expect(submit.disabled).toBeTruthy();

    const switchSource = screen.getByRole("button", {
      name: "Use active Revision",
    });
    switchSource.focus();
    await user.keyboard("{Enter}");
    expect(picker.value).toBe(active.revisionId);
    expect(start).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(submit.disabled).toBeFalsy();
    });
    submit.focus();
    await user.keyboard("{Enter}");
    await waitFor(() => {
      expect(start.mock.calls.map(([request]) => request)).toMatchObject([
        { editRevisionId: active.revisionId, prompt: "Kılıcı mavi yap" },
      ]);
    });
  });

  it("starts an edit without the saved style and turns it on with one press", async () => {
    const start = vi
      .fn<Client["jobs"]["start"]>()
      .mockImplementation(
        async (request) => await Promise.resolve({ ...job, request })
      );
    const profile: StyleProfile = {
      id: "3cef3a55-fba9-49a7-bf28-f9e2c57abc19",
      name: "Alevli",
      rules: "Warm outlines",
      artType: "pixelArt",
      paletteId: null,
      paletteLock: false,
      reference: { ...correctionParent, revisionId: crypto.randomUUID() },
    };
    setup(start, generationRecords, undefined, undefined, profile);
    const user = userEvent.setup();
    const { submit } = await draftEdit(user);
    const draft = screen.getByLabelText("Draft request");
    expect(draft.textContent).toContain("Style off");
    await user.click(within(draft).getByRole("button", { name: "Use Alevli" }));
    expect(draft.textContent).toContain("Style Alevli, without its picture");
    await waitFor(() => {
      expect(submit.hasAttribute("disabled")).toBeFalsy();
    });
    await user.click(submit);
    await waitFor(() => {
      expect(start.mock.calls[0]?.[0]).toMatchObject({
        styleProfileId: profile.id,
        editRevisionId: correctionParent.revisionId,
      });
    });
  });

  it("offers the size of the reference and keeps the chosen one until then", async () => {
    setup(
      vi.fn<Client["jobs"]["start"]>(),
      generationRecords.map((entry) => ({
        ...entry,
        revisionResult: {
          ...correction.approval.revision,
          width: 48,
          height: 64,
        },
      }))
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "From reference" }));
    const draft = screen.getByLabelText("Draft request");
    expect(within(draft).queryByRole("button")).toBeNull();
    await user.selectOptions(
      screen.getByRole("combobox", {
        name: "Approved Revision Reference (optional)",
      }),
      correctionParent.revisionId
    );
    expect(draft.textContent).toContain("32 × 32 local");
    await user.click(
      within(draft).getByRole("button", { name: "Use 48 × 64" })
    );
    expect(draft.textContent).toContain("48 × 64 local");
    expect(within(draft).queryByRole("button")).toBeNull();
  });

  it("offers a valid HD reference size without applying it automatically", async () => {
    setup(
      vi.fn<Client["jobs"]["start"]>(),
      generationRecords.map((entry) => ({
        ...entry,
        revisionResult: {
          ...correction.approval.revision,
          width: 512,
          height: 512,
        },
      }))
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "From reference" }));
    await user.click(screen.getByRole("button", { name: /^HD$/u }));
    await user.selectOptions(
      screen.getByRole("combobox", {
        name: "Approved Revision Reference (optional)",
      }),
      correctionParent.revisionId
    );
    const draft = screen.getByLabelText("Draft request");
    expect(draft.textContent).not.toContain("512 × 512 local");
    await user.click(
      within(draft).getByRole("button", { name: "Use 512 × 512" })
    );
    expect(draft.textContent).toContain("512 × 512 local");
  });

  it("does not offer a tileset as the source of an edit", async () => {
    setup(
      vi.fn<Client["jobs"]["start"]>(),
      generationRecords.map((entry) => ({ ...entry, tileset: true as const }))
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "AI edit" }));
    expect(optionsOf("Choose Source Revision")).not.toContain(
      correctionParent.revisionId
    );
    await user.click(screen.getByRole("button", { name: "From reference" }));
    expect(optionsOf("Approved Revision Reference (optional)")).toContain(
      correctionParent.revisionId
    );
  });

  it("restores the unsent generation output and prompt after AI Edit", async () => {
    setup(vi.fn<Client["jobs"]["start"]>(), generationRecords);
    const user = userEvent.setup();
    const size = screen.getByRole("button", { name: "128" });
    await user.click(size);
    const prompt = screen.getByRole("textbox", { name: "Prompt" });
    await user.type(prompt, "Draw a knight");

    await user.click(screen.getByRole("button", { name: "AI edit" }));
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Choose Source Revision" }),
      correctionParent.revisionId
    );
    await waitFor(() => {
      expect(
        screen.queryByText("Reading Source Revision settings…")
      ).toBeNull();
    });

    await user.click(screen.getByRole("button", { name: "Text only" }));
    expect(
      screen.getByRole("button", { name: "128" }).getAttribute("aria-pressed")
    ).toBe("true");
    expect(
      screen.getByRole<HTMLInputElement>("textbox", { name: "Prompt" }).value
    ).toBe("Draw a knight");
  });

  it("releases the Library source once the user changes mode", async () => {
    setup(vi.fn<Client["jobs"]["start"]>(), generationRecords, {
      revisionId: correctionParent.revisionId,
    });
    const user = userEvent.setup();
    const picker = { name: "Choose Source Revision" };
    await screen.findByRole("region", { name: "Source Revision" });
    expect(screen.queryByRole("combobox", picker)).toBeNull();
    await user.click(screen.getByRole("button", { name: "Text only" }));
    await user.click(screen.getByRole("button", { name: "AI edit" }));
    expect(screen.getByRole("combobox", picker)).toBeTruthy();
  });

  it("waits for a verified source and explicit keyboard submission", async () => {
    const size = { width: 64, height: 64 };
    const start = vi
      .fn<Client["jobs"]["start"]>()
      .mockImplementation(
        async (request) => await Promise.resolve({ ...job, request })
      );
    const openJob = setup(
      start,
      generationRecords.map((entry) => ({
        ...entry,
        revisionResult: { ...correction.approval.revision, ...size },
      }))
    );
    const user = userEvent.setup();
    const { preview, submit } = await draftEdit(user);
    expect(preview.getAttribute("src")).toBe("data:image/png;base64,approved");
    expect(screen.getByText(/can change the entire image/u)).toBeTruthy();
    expect(start).not.toHaveBeenCalled();
    submit.focus();
    await user.keyboard("{Enter}");
    const review = await screen.findByRole("button", { name: "View job" });
    expect(start.mock.calls[0]?.[0]).toMatchObject({
      projectId,
      prompt: "Make the sword blue",
      candidateCount: 1,
      editRevisionId: correctionParent.revisionId,
      settings: { artType: "pixelArt", targetSize: size },
    });
    review.focus();
    await user.keyboard("{Enter}");
    expect(openJob).toHaveBeenCalledWith(job.id);
  });

  it("keeps the edit draft and request identity when the provider is unavailable", async () => {
    const start = vi
      .fn<Client["jobs"]["start"]>()
      .mockRejectedValueOnce(new ORPCError("PROVIDER_UNAVAILABLE"))
      .mockImplementation(
        async (request) => await Promise.resolve({ ...job, request })
      );
    setup(start);
    const user = userEvent.setup();
    const { prompt, submit } = await draftEdit(user);
    submit.focus();
    await user.keyboard("{Enter}");
    const error = await screen.findByRole("alert");
    expect(error.textContent).toContain("Image generation unavailable");
    expect(prompt.value).toBe("Make the sword blue");
    await user.keyboard("{Enter}");
    await waitFor(() => {
      expect(start).toHaveBeenCalledTimes(2);
    });
    const [[first], [second]] = start.mock.calls;
    expect(second).toStrictEqual(first);
  });
});
