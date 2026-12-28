// @vitest-environment jsdom
import {
  approvalInputSchema,
  approvalResultSchema,
  libraryRecordResultSchema,
} from "@gameartcraft/contracts";
import type { contract } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import {
  QueryClient,
  QueryClientProvider,
  onlineManager,
} from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import fixture from "../../../packages/contracts/tests/fixtures/candidate-approval.json";
import correctionFixture from "../../../packages/contracts/tests/fixtures/correction-approval.json";
import recordFixture from "../../../packages/contracts/tests/fixtures/library-record.json";
import type { PrepareResult } from "../src/renderer/features/candidates/ui/approval-panel";
import {
  CandidateApproval,
  RecordedCandidateApproval,
} from "../src/renderer/features/candidates/ui/candidate-approval";

type Client = ContractRouterClient<typeof contract>;

/** An approve request: the exact input plus the attempt's generated ID. */
const anyString: unknown = expect.any(String);

function sent(input: object) {
  return expect.objectContaining({
    ...input,
    operationId: anyString,
  }) as unknown;
}

function setup(
  approve: Client["assets"]["approve"],
  options: {
    variantReferenceRevisionId?: string;
    correction?: boolean;
    defaultName?: string;
    handleNext?: () => void;
  } = {}
) {
  const input = approvalInputSchema.parse(
    options.correction === true ? correctionFixture.input : fixture.input
  );
  if (input.prepared === null) {
    throw new Error("Invalid approval fixture");
  }
  const utils = createTanstackQueryUtils({
    assets: { approve },
    projects: {
      current: vi.fn<Client["projects"]["current"]>().mockResolvedValue(null),
    },
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CandidateApproval
        assets={utils.assets}
        projects={utils.projects}
        projectId={input.projectId}
        candidate={input.prepared.metadata.inputCandidate}
        selection={{
          request: input.prepared.request,
          preview: {
            ...input.prepared.metadata,
            inputPng: "data:image/png;base64,source",
            targetPng: "data:image/png;base64,target",
          },
        }}
        incompleteTurn
        defaultName={options.defaultName}
        onNextCandidate={options.handleNext}
        variantReferenceRevisionId={options.variantReferenceRevisionId}
        correctionParent={
          input.correctionParent === undefined
            ? undefined
            : {
                identity: input.correctionParent,
                png: "data:image/png;base64,previous",
              }
        }
      />
    </QueryClientProvider>
  );
  return input;
}

describe("New Asset approval", () => {
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
  });

  it("reports an overlong pasted name and clears the error after it is corrected", async () => {
    const user = userEvent.setup();
    const approve = vi.fn<Client["assets"]["approve"]>();
    setup(approve);
    await user.click(screen.getByRole("button", { name: "Review approval" }));
    const dialog = within(
      await screen.findByRole("dialog", { name: "Approve new Asset" })
    );
    const field = dialog.getByLabelText("Asset name");
    fireEvent.change(field, { target: { value: "🦉".repeat(81) } });
    await user.click(dialog.getByRole("button", { name: "Approve new Asset" }));
    await dialog.findByText(/Use at most 80 characters/u);
    expect(approve).not.toHaveBeenCalled();
    fireEvent.change(field, { target: { value: "🦉".repeat(80) } });
    expect(dialog.queryByText(/Use at most 80 characters/u)).toBeNull();
    expect(dialog.getByText("80 / 80 characters.")).toBeTruthy();
  });

  it("says why a picture can't take a tileset's place", async () => {
    const user = userEvent.setup();
    const approve = vi
      .fn<Client["assets"]["approve"]>()
      .mockRejectedValue(new ORPCError("TILESET_CHECK_REQUIRED"));
    setup(approve, { correction: true });
    await user.click(screen.getByRole("button", { name: "Review approval" }));
    const dialog = within(await screen.findByRole("dialog"));
    await user.click(
      dialog.getByRole("button", { name: "Approve new Revision" })
    );
    await expect(
      dialog.findByText(
        "This picture can't replace a tileset, because its tiles can't be checked any more. Make changes in the Tilesets tab."
      )
    ).resolves.toBeTruthy();
    expect(dialog.getByText("Approval blocked")).toBeTruthy();
  });

  it("allows keyboard review of an incomplete turn and cancels without saving", async () => {
    const user = userEvent.setup();
    const approve = vi.fn<Client["assets"]["approve"]>();
    setup(approve);
    const trigger = screen.getByRole("button", { name: "Review approval" });
    trigger.focus();
    await user.keyboard("{Enter}");
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText(/Generation interrupted/u)).toBeTruthy();
    expect(
      dialog
        .getByRole("img", { name: "Candidate to approve" })
        .getAttribute("src")
    ).toBe("data:image/png;base64,target");
    await user.click(dialog.getByRole("button", { name: "Cancel" }));
    expect(approve).not.toHaveBeenCalled();
  });

  it("names an explicit referenced Variant as a separate Asset, not a correction", async () => {
    const user = userEvent.setup();
    const approval = approvalResultSchema.parse({ Ok: fixture.approval });
    if (!("Ok" in approval)) {
      throw new Error("Invalid approval fixture");
    }
    const approve = vi
      .fn<Client["assets"]["approve"]>()
      .mockResolvedValue(approval.Ok);
    const referenceId = "ad5076db-896d-45ba-aa7d-8cf6c54c1f83";
    const input = setup(approve, { variantReferenceRevisionId: referenceId });
    await user.click(screen.getByRole("button", { name: "Review approval" }));
    const dialog = within(
      await screen.findByRole("dialog", { name: "Approve separate Asset" })
    );
    expect(
      dialog.getByText(
        `R-${referenceId.slice(0, 4).toUpperCase()} · source Asset`
      )
    ).toBeTruthy();
    expect(
      dialog.getByText(/as its own Asset and first Revision/u)
    ).toBeTruthy();
    expect(
      dialog.queryByRole("button", { name: "Approve new Asset" })
    ).toBeNull();
    await user.type(dialog.getByLabelText("Asset name"), "Walk cycle");
    await user.click(
      dialog.getByRole("button", { name: "Approve separate Asset" })
    );
    await dialog.findByText("Approved");
    expect(approve).toHaveBeenCalledWith(
      sent({ ...input, name: "Walk cycle" }),
      expect.anything()
    );
  });

  it("saves exact reviewed selection offline and preserves a typed failure until retry", async () => {
    onlineManager.setOnline(false);
    const user = userEvent.setup();
    const approval = approvalResultSchema.parse({ Ok: fixture.approval });
    if (!("Ok" in approval)) {
      throw new Error("Invalid approval fixture");
    }
    const pending = Promise.withResolvers<typeof approval.Ok>();
    const approve = vi
      .fn<Client["assets"]["approve"]>()
      .mockRejectedValueOnce(new ORPCError("WRITE_FAILED"))
      .mockImplementationOnce(async () => await pending.promise);
    const input = setup(approve);
    await user.click(screen.getByRole("button", { name: "Review approval" }));
    const dialog = within(await screen.findByRole("dialog"));
    await user.click(dialog.getByRole("button", { name: "Approve new Asset" }));
    await dialog.findByText("Enter an Asset name.");
    await user.type(dialog.getByLabelText("Asset name"), "Keeper");
    await user.click(dialog.getByRole("button", { name: "Approve new Asset" }));
    const alert = await dialog.findByRole("alert");
    expect(alert.textContent).toMatch(/Could not save.*Log ID · /u);
    await user.click(dialog.getByRole("button", { name: "Retry save" }));
    await dialog.findByText("Saving approved Revision…");
    expect(
      dialog.getByRole("button", { name: "Cancel" }).hasAttribute("disabled")
    ).toBeTruthy();
    expect(approve).toHaveBeenNthCalledWith(
      1,
      sent({ ...input, name: "Keeper" }),
      expect.anything()
    );
    pending.resolve(approval.Ok);
    await dialog.findByText("Keeper");
    expect(
      dialog.getByText(
        `A-${approval.Ok.assetId.slice(0, 4).toUpperCase()}/R-${approval.Ok.revisionId.slice(0, 4).toUpperCase()} · active`
      )
    ).toBeTruthy();
    expect(approve).toHaveBeenCalledTimes(2);
  });

  it("starts on a selected, prefilled name and approves once with Enter", async () => {
    const user = userEvent.setup();
    const pending = Promise.withResolvers<never>();
    const approve = vi
      .fn<Client["assets"]["approve"]>()
      .mockImplementation(async () => await pending.promise);
    const input = setup(approve, { defaultName: "Lantern knight 2" });
    screen.getByRole("button", { name: "Review approval" }).focus();
    await user.keyboard("{Enter}");
    const field = await screen.findByLabelText<HTMLInputElement>("Asset name");
    await waitFor(() => {
      expect(document.activeElement).toBe(field);
    });
    expect(
      field.value.slice(field.selectionStart ?? 0, field.selectionEnd ?? 0)
    ).toBe("Lantern knight 2");
    // The Enter that opened the panel is still held, or an IME is composing.
    const ignored = [{ repeat: true }, { isComposing: true }].map(
      (held) => !fireEvent.keyDown(field, { key: "Enter", ...held })
    );
    expect(ignored).toStrictEqual([true, true]);
    expect(approve).not.toHaveBeenCalled();
    await user.keyboard("{Enter}{Enter}");
    await screen.findByText("Saving approved Revision…");
    expect(approve).toHaveBeenCalledExactlyOnceWith(
      { ...input, name: "Lantern knight 2", operationId: anyString },
      expect.anything()
    );
  });

  it("saves typed tags and the pending draft with the Asset, through a retry", async () => {
    const user = userEvent.setup();
    const approval = approvalResultSchema.parse({ Ok: fixture.approval });
    if (!("Ok" in approval)) {
      throw new Error("Invalid approval fixture");
    }
    const approve = vi
      .fn<Client["assets"]["approve"]>()
      .mockRejectedValueOnce(new ORPCError("WRITE_FAILED"))
      .mockResolvedValueOnce(approval.Ok);
    setup(approve, { defaultName: "Knight 1" });
    await user.click(screen.getByRole("button", { name: "Review approval" }));
    const dialog = within(await screen.findByRole("dialog"));
    // The panel focuses the name first; typing before that lands in the name.
    await waitFor(() => {
      expect(document.activeElement).toBe(dialog.getByLabelText("Asset name"));
    });
    const field = dialog.getByLabelText("Tags");
    await user.type(field, "Player{Enter}player{Enter}Lost{Enter}");
    await user.click(dialog.getByRole("button", { name: "Remove tag Lost" }));
    expect(approve).not.toHaveBeenCalled();

    fireEvent.change(field, { target: { value: "a\tb" } });
    await user.click(dialog.getByRole("button", { name: "Approve new Asset" }));
    expect(dialog.getByRole("alert").textContent).toMatch(/48 characters/u);
    expect(approve).not.toHaveBeenCalled();

    await user.clear(field);
    await user.type(field, "Sprite");
    await user.click(dialog.getByRole("button", { name: "Approve new Asset" }));
    await dialog.findByText(/Couldn’t save approval/u);
    await dialog.findByRole("button", { name: "Remove tag Sprite" });
    await user.type(dialog.getByLabelText("Tags"), "{Enter}");
    const saved = await dialog.findByRole("list", { name: "Saved tags" });
    expect(saved.textContent).toBe("PlayerSprite");
    expect(approve.mock.calls.map(([request]) => request.tags)).toStrictEqual([
      ["Player", "Sprite"],
      ["Player", "Sprite"],
    ]);
  });

  it("leads the saved footer with Next Candidate only when one remains", async () => {
    const user = userEvent.setup();
    const approval = approvalResultSchema.parse({ Ok: fixture.approval });
    if (!("Ok" in approval)) {
      throw new Error("Invalid approval fixture");
    }
    const handleNext = vi.fn<() => void>();
    setup(vi.fn<Client["assets"]["approve"]>().mockResolvedValue(approval.Ok), {
      defaultName: "Knight 1",
      handleNext,
    });
    await user.click(screen.getByRole("button", { name: "Review approval" }));
    await user.keyboard("{Enter}");
    const next = await screen.findByRole("button", { name: "Next Candidate" });
    expect(document.activeElement).toBe(next);
    await user.keyboard("{Enter}");
    expect(handleNext).toHaveBeenCalledOnce();
    cleanup();

    setup(vi.fn<Client["assets"]["approve"]>().mockResolvedValue(approval.Ok), {
      defaultName: "Knight 1",
    });
    await user.click(screen.getByRole("button", { name: "Review approval" }));
    await user.keyboard("{Enter}");
    await screen.findByText("Approved", { selector: "span" });
    expect(screen.queryByRole("button", { name: "Next Candidate" })).toBeNull();
  });

  it("keeps a correction out of the name, tag and Enter shortcuts", async () => {
    const user = userEvent.setup();
    const approve = vi.fn<Client["assets"]["approve"]>();
    setup(approve, { correction: true, defaultName: "Knight 1" });
    await user.click(screen.getByRole("button", { name: "Review approval" }));
    const dialog = within(await screen.findByRole("dialog"));
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("heading", { name: "Approve new Revision" })
      );
    });
    expect(dialog.queryByLabelText("Tags")).toBeNull();
    const field = dialog.getByLabelText<HTMLInputElement>("Asset name");
    expect(field.value).toBe("");
    await user.type(field, "Split off{Enter}");
    expect(approve).not.toHaveBeenCalled();
  });

  it("reviews a correction alongside its parent and preserves the incomplete-turn warning on failure", async () => {
    const user = userEvent.setup();
    const approve = vi
      .fn<Client["assets"]["approve"]>()
      .mockRejectedValueOnce(new ORPCError("WRITE_FAILED"));
    const input = setup(approve, { correction: true });
    await user.click(screen.getByRole("button", { name: "Review approval" }));
    const dialog = within(
      await screen.findByRole("dialog", { name: "Approve new Revision" })
    );
    expect(
      dialog
        .getByRole("img", { name: "Previous approved Revision" })
        .getAttribute("src")
    ).toBe("data:image/png;base64,previous");
    expect(dialog.getByText(/Generation interrupted/u)).toBeTruthy();
    await user.click(
      dialog.getByRole("button", { name: "Approve new Revision" })
    );
    await expect(dialog.findByRole("alert")).resolves.toBeTruthy();
    expect(
      dialog.getByRole("img", { name: "Previous approved Revision" })
    ).toBeTruthy();
    expect(approve).toHaveBeenCalledWith(sent(input), expect.anything());
  });

  it("keeps a correction as a separate Asset on explicit choice, including retry", async () => {
    const user = userEvent.setup();
    const approve = vi
      .fn<Client["assets"]["approve"]>()
      .mockRejectedValue(new ORPCError("WRITE_FAILED"));
    const { correctionParent: _parent, ...separate } = setup(approve, {
      correction: true,
    });
    await user.click(screen.getByRole("button", { name: "Review approval" }));
    const dialog = within(await screen.findByRole("dialog"));
    await user.type(dialog.getByLabelText("Asset name"), "Split off");
    await user.click(
      dialog.getByRole("button", { name: "Approve separate Asset" })
    );
    await user.click(await dialog.findByRole("button", { name: "Retry save" }));
    expect(approve).toHaveBeenCalledTimes(2);
    expect(approve).toHaveBeenLastCalledWith(
      sent({ ...separate, name: "Split off" }),
      expect.anything()
    );
  });

  it("explains a superseded AI Edit source instead of offering approval", async () => {
    const approval = approvalResultSchema.parse({ Ok: fixture.approval });
    if (!("Ok" in approval)) {
      throw new Error("Invalid approval fixture");
    }
    const parent = correctionFixture.input.correctionParent;
    const { prepared } = approvalInputSchema.parse(fixture.input);
    const record = libraryRecordResultSchema.parse({
      Ok: { ...recordFixture.detail, editSource: parent },
    });
    if (prepared === null || !("Ok" in record)) {
      throw new Error("Invalid record fixture");
    }
    const client = createTanstackQueryUtils({
      assets: { approve: vi.fn<Client["assets"]["approve"]>() },
      projects: {
        current: vi.fn<Client["projects"]["current"]>().mockResolvedValue({
          id: fixture.input.projectId,
          name: "Knight",
          folder: "/knight",
          generationRecords: [
            {
              ...approval.Ok.revision,
              approvedRevision: parent,
              revisionResult: approval.Ok.revision,
              activeRevision: false,
            },
          ],
        }),
      },
      jobs: {
        referencePreview: vi
          .fn<Client["jobs"]["referencePreview"]>()
          .mockResolvedValue("data:image/png;base64,previous"),
      },
      library: {
        record: vi
          .fn<Client["library"]["record"]>()
          .mockResolvedValue(record.Ok),
      },
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RecordedCandidateApproval
          assets={client.assets}
          projects={client.projects}
          jobs={client.jobs}
          records={client.library}
          projectId={fixture.input.projectId}
          candidate={prepared.metadata.inputCandidate}
          png="data:image/png;base64,candidate"
        />
      </QueryClientProvider>
    );
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/superseded/u);
    expect(
      screen.queryByRole("button", { name: "Review approval" })
    ).toBeNull();
  });

  it("names the size step, prefills the imported file's name and moves to the size tool", async () => {
    const user = userEvent.setup();
    const { prepared } = approvalInputSchema.parse(fixture.input);
    const parsed = libraryRecordResultSchema.parse({
      Ok: recordFixture.detail,
    });
    if (prepared === null || !("Ok" in parsed)) {
      throw new Error("Invalid record fixture");
    }
    const { editSource: _editSource, ...detail } = parsed.Ok;
    const imported: typeof parsed.Ok = {
      ...detail,
      origin: "import",
      generation: null,
      steps: [
        {
          ...detail.steps[0],
          kind: "import",
          revision: null,
          local: null,
          fileName: "01-fener-bekcisi.png",
        },
      ],
    };
    const record = vi.fn<Client["library"]["record"]>().mockResolvedValue({
      ...imported,
      pendingPreparation: { targetSize: { width: 64, height: 64 }, hd: false },
    });
    const handlePrepare = vi
      .fn<() => Promise<PrepareResult>>()
      .mockResolvedValue("elsewhere");
    const client = createTanstackQueryUtils({
      assets: { approve: vi.fn<Client["assets"]["approve"]>() },
      projects: {
        current: vi.fn<Client["projects"]["current"]>().mockResolvedValue(null),
      },
      jobs: { referencePreview: vi.fn<Client["jobs"]["referencePreview"]>() },
      library: { record },
    });
    const queries = new QueryClient();
    render(
      <QueryClientProvider client={queries}>
        <RecordedCandidateApproval
          assets={client.assets}
          projects={client.projects}
          jobs={client.jobs}
          records={client.library}
          projectId={fixture.input.projectId}
          candidate={prepared.metadata.inputCandidate}
          png="data:image/png;base64,candidate"
          onPrepare={handlePrepare}
        />
      </QueryClientProvider>
    );
    await user.click(
      await screen.findByRole("button", { name: "Review approval" })
    );
    const panel = within(await screen.findByRole("dialog"));
    panel.getAllByText(/Prepare at 64×64 first/u);
    expect(panel.getAllByText(/Its sprite size is 64×64\./u)).not.toHaveLength(
      0
    );
    expect(panel.queryByText(/verified PNG/iu)).toBeNull();
    await user.click(panel.getByRole("button", { name: "Prepare at 64×64" }));
    expect(handlePrepare).toHaveBeenCalledOnce();
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    record.mockResolvedValue(imported);
    await queries.invalidateQueries();
    await user.click(screen.getByRole("button", { name: "Review approval" }));
    const field = await screen.findByLabelText<HTMLInputElement>("Asset name");
    expect(field.value).toBe("fener bekcisi");
    await waitFor(() => {
      expect(document.activeElement).toBe(field);
    });
    expect([field.selectionStart, field.selectionEnd]).toStrictEqual([0, 13]);
  });
});
