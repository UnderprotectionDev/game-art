// @vitest-environment jsdom
import { jobSchema } from "@gameartcraft/contracts";
import type { contract, Project } from "@gameartcraft/contracts";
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
  editLaunch?: { revisionId: string }
) {
  const client = createTanstackQueryUtils({
    jobs: {
      start,
      referencePreview: vi
        .fn<Client["jobs"]["referencePreview"]>()
        .mockResolvedValue("data:image/png;base64,approved"),
      list: vi.fn<Client["jobs"]["list"]>().mockResolvedValue([]),
    },
    styles: {
      getStyleProfile: vi
        .fn<Client["styles"]["getStyleProfile"]>()
        .mockResolvedValue(null),
      listPalettes: vi
        .fn<Client["styles"]["listPalettes"]>()
        .mockResolvedValue([]),
    },
  });
  const openJob = vi.fn<(jobId: string) => void>();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <GenerateForm
        jobs={client.jobs}
        styles={client.styles}
        projectId={projectId}
        generationRecords={records}
        canGenerate
        availability="verified"
        listing={[]}
        openJob={openJob}
        renderStage={() => null}
        usageError={false}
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

describe("AI prompt edit", () => {
  afterEach(cleanup);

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
    const start = vi
      .fn<Client["jobs"]["start"]>()
      .mockImplementation(
        async (request) => await Promise.resolve({ ...job, request })
      );
    const openJob = setup(start);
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
