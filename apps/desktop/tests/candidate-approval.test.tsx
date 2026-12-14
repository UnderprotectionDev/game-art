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
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import fixture from "../../../packages/contracts/tests/fixtures/candidate-approval.json";
import correctionFixture from "../../../packages/contracts/tests/fixtures/correction-approval.json";
import recordFixture from "../../../packages/contracts/tests/fixtures/library-record.json";
import {
  CandidateApproval,
  RecordedCandidateApproval,
} from "../src/renderer/features/candidates/ui/candidate-approval";

type Client = ContractRouterClient<typeof contract>;

function setup(
  approve: Client["assets"]["approve"],
  options: { variantReferenceRevisionId?: string; correction?: boolean } = {}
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

  it("allows keyboard review of an incomplete turn and cancels without saving", async () => {
    const user = userEvent.setup();
    const approve = vi.fn<Client["assets"]["approve"]>();
    setup(approve);
    const trigger = screen.getByRole("button", { name: "Review approval" });
    trigger.focus();
    await user.keyboard("{Enter}");
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText(/turn not completed/u)).toBeTruthy();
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
    expect(dialog.getByText(`Reference Revision ${referenceId}`)).toBeTruthy();
    expect(
      dialog.getByText(/not a new Revision of the reference Asset/u)
    ).toBeTruthy();
    expect(
      dialog.queryByRole("button", { name: "Approve new Asset" })
    ).toBeNull();
    await user.click(
      dialog.getByRole("button", { name: "Approve separate Asset" })
    );
    await dialog.findByText("Approved");
    expect(approve).toHaveBeenCalledWith(input, expect.anything());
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
    const alert = await dialog.findByRole("alert");
    expect(alert.textContent).toMatch(/Could not save/u);
    await user.click(dialog.getByRole("button", { name: "Retry approval" }));
    await dialog.findByText("Saving approved Revision…");
    expect(
      dialog.getByRole("button", { name: "Cancel" }).hasAttribute("disabled")
    ).toBeTruthy();
    expect(approve).toHaveBeenNthCalledWith(1, input, expect.anything());
    pending.resolve(approval.Ok);
    await dialog.findByText(`Asset ${approval.Ok.assetId}`);
    expect(dialog.getByText(`Revision ${approval.Ok.revisionId}`)).toBeTruthy();
    expect(approve).toHaveBeenCalledTimes(2);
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
    expect(dialog.getByText(/turn not completed/u)).toBeTruthy();
    await user.click(
      dialog.getByRole("button", { name: "Approve new Revision" })
    );
    await expect(dialog.findByRole("alert")).resolves.toBeTruthy();
    expect(
      dialog.getByRole("img", { name: "Previous approved Revision" })
    ).toBeTruthy();
    expect(approve).toHaveBeenCalledWith(input, expect.anything());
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
    await user.click(
      dialog.getByRole("button", { name: "Approve separate Asset" })
    );
    await user.click(
      await dialog.findByRole("button", { name: "Retry approval" })
    );
    expect(approve).toHaveBeenCalledTimes(2);
    expect(approve).toHaveBeenLastCalledWith(separate, expect.anything());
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
});
