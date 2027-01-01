// @vitest-environment jsdom
import { jobSchema } from "@gameartcraft/contracts";
import type {
  contract,
  GenerationJob,
  LibraryRecord,
  Project,
  ReferenceCheck,
} from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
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

import examples from "../../../packages/contracts/tests/fixtures/jobs.json";
import { RecordedCandidateApproval } from "../src/renderer/features/candidates/ui/candidate-approval";
import { JobQueue } from "../src/renderer/features/jobs/ui/job-queue";

type Client = ContractRouterClient<typeof contract>;
type Generation = NonNullable<LibraryRecord["generation"]>;
type Used = Generation["usedReferences"];

const projectId = "77777777-7777-4777-8777-777777777777";
const uuid = (digit: string) =>
  `${digit.repeat(8)}-0000-4000-8000-000000000000`;
const png = "data:image/png;base64,AAAA";
const knightSha = `4c1e${"0".repeat(56)}a90b`;
const poseSha = `91d7${"0".repeat(56)}03fe`;

function approvedPicture(
  digit: string,
  sha256: string,
  assetName: string
): Project["generationRecords"][number] {
  const saved = {
    resultId: uuid(digit),
    sourceId: uuid(digit),
    imagePath: `assets/${digit}/result.png`,
    recordPath: `assets/${digit}/result.generation.json`,
  };
  return {
    ...saved,
    assetName,
    activeRevision: true,
    approvedRevision: {
      assetId: uuid(digit),
      revisionId: uuid(digit),
      sourceId: uuid(digit),
      sha256,
    },
    revisionResult: { ...saved, sha256, width: 64, height: 64, hasAlpha: true },
  };
}
const knight = approvedPicture("a", knightSha, "Knight");
const thrust = approvedPicture("b", poseSha, "Knight, thrust");
const ranger = approvedPicture("c", "c".repeat(64), "Ranger");

const [exampleSlot] = examples.job.slots;
const [exampleAttempt] = exampleSlot?.attempts ?? [];
const result = {
  resultId: uuid("d"),
  sourceId: uuid("d"),
  imagePath: "assets/knight-thrust/source.png",
  recordPath: "assets/knight-thrust/source.generation.json",
  sha256: "d".repeat(64),
  width: 64,
  height: 64,
  hasAlpha: true,
};
const references: GenerationJob["request"]["references"] = {
  sent: [
    { resultId: knight.resultId, purpose: "character" },
    { resultId: thrust.resultId, purpose: "pose" },
  ],
  kept: [{ resultId: ranger.resultId, purpose: "style" }],
};

function referenceJob(
  options: { finished?: boolean; references?: typeof references } = {}
) {
  const { finished = true } = options;
  return jobSchema.parse({
    ...examples.job,
    request: {
      projectId,
      requestId: uuid("e"),
      prompt: "Knight thrust",
      candidateCount: 1,
      settings: {
        artType: "hd",
        targetSize: null,
        grid: "none",
        transparentBackground: false,
      },
      ...("references" in options
        ? { references: options.references }
        : { references }),
    },
    slots: [
      {
        ...exampleSlot,
        ordinal: 1,
        status: finished ? "succeeded" : "running",
        retryEligible: false,
        attempts: [
          {
            ...exampleAttempt,
            candidate: finished ? result : null,
            terminal: finished ? "completed" : null,
          },
        ],
      },
    ],
    verifiedCount: Number(finished),
    succeededCount: Number(finished),
    canCancel: !finished,
  });
}

function evidence(
  { resultId, sourceId, approvedRevision }: typeof knight,
  role: string
): NonNullable<Used>[number] {
  return {
    role,
    assetId: approvedRevision?.assetId ?? null,
    revisionId: approvedRevision?.revisionId ?? null,
    sourceId,
    sourceVersion: resultId,
    sha256: approvedRevision?.sha256 ?? "",
    resultId,
  };
}
const sentKnight = evidence(knight, "character");
const sentThrust = evidence(thrust, "pose");

function candidateRecord(usedReferences: Used): LibraryRecord {
  return {
    source: result,
    origin: "ai",
    steps: [
      {
        schemaVersion: 1,
        kind: "ai",
        result,
        revision: null,
        correctionParent: null,
        targetSize: null,
        local: null,
      },
    ],
    generation: {
      resultId: result.resultId,
      jobId: examples.job.id,
      slotId: uuid("1"),
      attemptId: uuid("2"),
      threadId: "thread",
      turnId: "turn",
      toolId: "tool",
      provider: "codex-app-server",
      binaryVersion: "1",
      protocolVersion: "v2",
      prompt: "Knight thrust",
      requestedSettings: {},
      sentSettings: {},
      actualSettings: {},
      sentReferences: [sentKnight, sentThrust],
      usedReferences,
      pngStatus: "verified",
      turnStatus: "completed",
      errorReason: null,
      preparation: null,
      paletteLockAlgorithmVersion: null,
    },
    hasScaleInput: false,
  };
}

/** Procedures these screens set up but never call here stay unanswered. */
function withUnused<T extends object>(handlers: T): T {
  return new Proxy(handlers, {
    get: (target, name): unknown =>
      Reflect.get(target, name) ??
      (async () => await Promise.withResolvers<never>().promise),
  });
}

function setup({
  job = referenceJob(),
  used = [sentKnight],
  answers = {},
  overrides = {},
}: {
  job?: GenerationJob;
  used?: Used;
  answers?: Partial<Record<ReferenceCheck["purpose"], "yes" | "no">>;
  overrides?: {
    checks?: Client["references"]["checks"];
    answerCheck?: Client["references"]["answerCheck"];
    record?: Client["library"]["record"];
    approve?: Client["assets"]["approve"];
  };
} = {}) {
  const given = { ...answers };
  const current = (): ReferenceCheck[] => [
    {
      purpose: "character",
      resultId: knight.resultId,
      answer: given.character ?? null,
    },
    {
      purpose: "pose",
      resultId: thrust.resultId,
      answer: given.pose ?? null,
    },
  ];
  const checks = vi
    .fn<Client["references"]["checks"]>()
    .mockImplementation(
      overrides.checks ?? (async () => await Promise.resolve(current()))
    );
  const answerCheck = vi
    .fn<Client["references"]["answerCheck"]>()
    .mockImplementation(
      overrides.answerCheck ??
        (async ({ purpose, answer }) => {
          given[purpose] = answer;
          return await Promise.resolve(current());
        })
    );
  const approve = vi
    .fn<Client["assets"]["approve"]>()
    .mockImplementation(
      overrides.approve ??
        (async () => await Promise.withResolvers<never>().promise)
    );
  const project: Project = {
    id: projectId,
    name: "Forest",
    folder: "/games/forest",
    generationRecords: [knight, thrust, ranger],
  };
  const client = {
    jobs: withUnused({
      usageLimit: async () => await Promise.resolve({ state: "available" }),
      preview: async () => await Promise.resolve(png),
      referencePreview: async () => await Promise.resolve(png),
      list: async () => await Promise.resolve([job]),
      journal: async () =>
        await Promise.resolve({ state: "available", damagedJobIds: [] }),
    }),
    library: {
      preview: async () => await Promise.resolve(png),
      record:
        overrides.record ??
        (async () => await Promise.resolve(candidateRecord(used))),
    },
    styles: {
      getStyleProfile: async () => await Promise.resolve(null),
      listPalettes: async () =>
        await Promise.resolve({ palettes: [], damaged: [] }),
    },
    projects: { current: async () => await Promise.resolve(project) },
    editing: withUnused({}),
    references: { checks, answerCheck },
    assets: { approve },
  };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The screens under test call only these procedures.
  const orpc = createTanstackQueryUtils(client as unknown as Client);
  const approval = (
    props: Partial<Parameters<typeof RecordedCandidateApproval>[0]>
  ) => (
    <RecordedCandidateApproval
      jobs={orpc.jobs}
      records={orpc.library}
      references={orpc.references}
      assets={orpc.assets}
      projects={orpc.projects}
      projectId={projectId}
      candidate={result}
      png={png}
      {...props}
    />
  );
  const queries = new QueryClient();
  const wrap = (view: "generate" | "jobs") => (
    <QueryClientProvider client={queries}>
      <input aria-label="Outside field" />
      <JobQueue
        view={view}
        jobs={orpc.jobs}
        referenceReview={orpc}
        styles={orpc.styles}
        editing={orpc.editing}
        projectId={projectId}
        diagnosis={undefined}
        generationRecords={project.generationRecords}
        renderCandidateApproval={(
          _candidate,
          _selection,
          _incomplete,
          image,
          _variant,
          trigger
        ) =>
          approval({
            ...trigger?.context,
            png: image,
            triggerLabel: trigger?.label,
          })
        }
      />
    </QueryClientProvider>
  );
  return { wrap, queries, approval, answerCheck, approve };
}

async function openJob() {
  fireEvent.click(await screen.findByRole("button", { name: /J-2222/u }));
}
async function openSent(options?: Parameters<typeof setup>[0]) {
  const scene = setup(options);
  const view = render(scene.wrap("jobs"));
  await openJob();
  fireEvent.click(await screen.findByRole("button", { name: "Sent images" }));
  await screen.findByRole("heading", { name: "Sent and confirmed images" });
  return { ...scene, ...view };
}
function approveButton() {
  return screen.getByRole("button", { name: "Approve new Asset" });
}
async function row(name: string) {
  const heading = await screen.findByRole("heading", { name, level: 3 });
  const item = heading.closest("li");
  if (item === null) {
    throw new Error(`No row for ${name}`);
  }
  return within(item);
}
async function heldBack(reason: string) {
  await screen.findByText(reason);
  const button = approveButton();
  expect(button.getAttribute("aria-disabled")).toBe("true");
  expect(
    document.querySelector(
      `#${CSS.escape(button.getAttribute("aria-describedby") ?? "")}`
    )?.textContent
  ).toBe(reason);
}

describe("Sent images", () => {
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
  });

  it("offers no Sent images for a job without purposed pictures", async () => {
    const { wrap } = setup({ job: referenceJob({ references: undefined }) });
    render(wrap("jobs"));
    await openJob();
    await screen.findByRole("region", { name: "Job detail" });
    expect(screen.queryByRole("button", { name: "Sent images" })).toBeNull();
  });

  it("shows which sent picture Codex confirmed and which stayed here", async () => {
    await openSent();
    const character = await row("Knight");
    await character.findByText("Codex confirms it");
    expect(
      screen
        .getAllByRole("list", { name: /Sent images|Stayed on this device/u })
        .flatMap((list) => within(list).getAllByRole("listitem"))
        .map((item) => item.textContent)
    ).toStrictEqual([
      "CharacterKnightA-AAAA/R1sha 4c1e…a90bSentCodex confirms itSame file, same version.sha 4c1e…a90b",
      "PoseKnight, thrustA-BBBB/R1sha 91d7…03feSentNo answer from CodexSent, but not confirmed.",
      "Ranger, style",
    ]);
  });

  it.each([
    ["no answer", null],
    ["an empty answer", []],
    ["another file", [{ ...sentKnight, sha256: "f".repeat(64) }]],
  ] satisfies [string, Used][])(
    "confirms nothing after %s",
    async (_name, used) => {
      await openSent({ used });
      await waitFor(() => {
        expect(screen.getAllByText("No answer from Codex")).toHaveLength(2);
      });
      expect(screen.queryByText("Codex confirms it")).toBeNull();
    }
  );

  it("says the confirmation comes later while there is no Candidate", async () => {
    await openSent({ job: referenceJob({ finished: false }) });
    const character = await row("Knight");
    expect(character.getByText("Not confirmed yet")).toBeTruthy();
    expect(
      character.getByText("The confirmation comes with the Candidate.")
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Approve new Asset" })
    ).toBeNull();
  });

  it("reads a failed record again", async () => {
    let broken = true;
    await openSent({
      overrides: {
        record: async () => {
          if (broken) {
            throw new ORPCError("RECORD_INVALID");
          }
          return await Promise.resolve(candidateRecord([sentKnight]));
        },
      },
    });
    const character = await row("Knight");
    await character.findByText("Couldn’t read the record");
    broken = false;
    fireEvent.click(character.getByRole("button", { name: "Read again" }));
    await expect(
      character.findByText("Codex confirms it")
    ).resolves.toBeTruthy();
  });
});

describe("Identity and pose questions", () => {
  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
  });

  it("asks one at a time by keyboard, offline, and holds approval until both are Yes", async () => {
    onlineManager.setOnline(false);
    const user = userEvent.setup();
    const { answerCheck } = await openSent();
    await screen.findByRole("region", { name: "Is this still Knight?" });
    await heldBack("Answer both questions first.");
    await user.keyboard("y");
    const pose = within(
      await screen.findByRole("region", { name: "Is this the thrust?" })
    );
    expect(pose.getByText("2/2")).toBeTruthy();
    expect(
      pose.getByText(
        "Codex did not confirm the pose image, so look at the arm and feet yourself."
      )
    ).toBeTruthy();
    await heldBack("Answer the second question first.");
    await user.keyboard("n");
    await heldBack("You answered No, so this can’t be approved.");
    expect(answerCheck.mock.calls.map(([input]) => input)).toStrictEqual([
      {
        projectId,
        resultId: result.resultId,
        purpose: "character",
        referenceResultId: knight.resultId,
        answer: "yes",
      },
      {
        projectId,
        resultId: result.resultId,
        purpose: "pose",
        referenceResultId: thrust.resultId,
        answer: "no",
      },
    ]);
    await user.click(
      screen.getByRole("button", { name: /Is this the thrust\?/u })
    );
    await user.click(await screen.findByRole("button", { name: "Yes" }));
    await waitFor(() => {
      expect(approveButton().getAttribute("aria-disabled")).not.toBe("true");
    });
    expect(screen.queryByRole("region", { name: /Is this/u })).toBeNull();
  });

  it("ignores the shortcuts in a field, for a held key and while Jobs is hidden", async () => {
    const user = userEvent.setup();
    const { answerCheck, rerender, wrap } = await openSent();
    await screen.findByRole("region", { name: "Is this still Knight?" });
    await user.type(screen.getByLabelText("Outside field"), "yny");
    fireEvent.keyDown(document.body, { key: "y", code: "KeyY", repeat: true });
    rerender(wrap("generate"));
    screen.getByLabelText("Outside field").blur();
    await user.keyboard("y");
    expect(answerCheck).not.toHaveBeenCalled();
    rerender(wrap("jobs"));
    await user.keyboard("y");
    await waitFor(() => {
      expect(answerCheck).toHaveBeenCalledOnce();
    });
  });

  it("puts the Reference beside the Candidate in its review", async () => {
    const { wrap } = setup({ answers: { character: "yes" } });
    render(wrap("jobs"));
    await openJob();
    fireEvent.click(await screen.findByRole("button", { name: /^Review C-/u }));
    const question = within(
      await screen.findByRole("region", { name: "Is this the thrust?" })
    );
    await expect(
      question.findByRole("img", { name: "Pose image" })
    ).resolves.toBeTruthy();
    expect(question.getByRole("img", { name: "Candidate" })).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: /^Keep C-/u })
        .getAttribute("aria-disabled")
    ).toBe("true");
  });

  it("keeps the question open when the answer can't be saved", async () => {
    await openSent({
      overrides: {
        answerCheck: async () => {
          await Promise.resolve();
          throw new ORPCError("WRITE_FAILED");
        },
      },
    });
    fireEvent.click(await screen.findByRole("button", { name: "Yes" }));
    await expect(
      screen.findByText(
        "Could not save the change. Check storage and permissions."
      )
    ).resolves.toBeTruthy();
    await heldBack("Answer both questions first.");
  });

  it("holds approval back when the questions can't be read", async () => {
    await openSent({
      overrides: {
        checks: async () => {
          await Promise.resolve();
          throw new ORPCError("READ_FAILED");
        },
      },
    });
    await screen.findByText(
      "The questions couldn’t be read. Check the project files."
    );
    await heldBack(
      "The questions couldn’t be read, so this can’t be approved yet."
    );
    expect(screen.getByRole("button", { name: "Read again" })).toBeTruthy();
  });

  it("holds the Library's approval back and points to Jobs", async () => {
    const { approval, queries } = setup({ answers: { character: "yes" } });
    render(
      <QueryClientProvider client={queries}>
        {approval({ triggerLabel: "Review candidate" })}
      </QueryClientProvider>
    );
    await screen.findByText("Answer the second question in Jobs first.");
    expect(
      screen
        .getByRole("button", { name: "Review candidate" })
        .getAttribute("aria-disabled")
    ).toBe("true");
  });

  it("shows the core's refusal", async () => {
    const user = userEvent.setup();
    const { approve } = await openSent({
      answers: { character: "yes", pose: "yes" },
      overrides: {
        approve: async () => {
          await Promise.resolve();
          throw new ORPCError("REFERENCE_CHECK_REQUIRED");
        },
      },
    });
    await waitFor(() => {
      expect(approveButton().getAttribute("aria-disabled")).not.toBe("true");
    });
    await user.click(approveButton());
    const dialog = within(await screen.findByRole("dialog"));
    await user.click(dialog.getByRole("button", { name: "Approve new Asset" }));
    await expect(
      dialog.findByText(
        "Compare this Candidate with its Reference images in Jobs first. Both answers must be Yes."
      )
    ).resolves.toBeTruthy();
    expect(approve).toHaveBeenCalledOnce();
  });
});
