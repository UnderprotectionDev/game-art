// Throwaway state workbench: a job's Sent images and its two questions, as the
// app mounts Jobs, on a fake core with the sample content of Paper aPR2.
import type {
  GenerationJob,
  LibraryRecord,
  Project,
  ReferenceCheck,
} from "@gameartcraft/contracts";
import { useMemo } from "react";

import { RecordedCandidateApproval } from "../../candidates/ui/candidate-approval";
import { JobQueue } from "../../jobs/ui/job-queue";
import { ProjectCreation } from "../../projects/ui/project-creation";
import {
  attempt,
  candidate,
  diagnosisBase,
  gridPreview,
  job,
  project,
  remember,
  slot,
} from "../fixtures";
import knightThrust from "../images/references/knight-thrust.png?inline";
import knight from "../images/references/knight.png?inline";
import ranger from "../images/references/ranger.png?inline";
import walkBack from "../images/references/walk-back.png?inline";
import walkFront from "../images/references/walk-front.png?inline";
import walkSide from "../images/references/walk-side.png?inline";
import { fail, mockCore, pending } from "../mock-core";
import type { Handlers } from "../mock-core";
import { click, find, tick } from "../play";
import type { Scene, StateDef } from "../workbench";

const uuid = (head: string) => `${head}0000-0000-4000-8000-000000000000`;
const sha = (head: string, tail: string) => head + "0".repeat(56) + tail;

function approvedPicture(
  assetId: string,
  revisionId: string,
  sha256: string,
  assetName: string,
  parent?: Project["generationRecords"][number]
): Project["generationRecords"][number] {
  const result = { ...candidate(), sha256, width: 64, height: 64 };
  return {
    resultId: result.resultId,
    sourceId: result.sourceId,
    imagePath: result.imagePath,
    recordPath: result.recordPath,
    assetName,
    approvedRevision: {
      assetId,
      revisionId,
      sourceId: result.sourceId,
      sha256,
    },
    correctionParent: parent?.approvedRevision,
    revisionResult: result,
    activeRevision: true,
  };
}
const firstKnight = {
  ...approvedPicture(uuid("0a01"), uuid("0b01"), sha("77aa", "10c2"), "Knight"),
  activeRevision: false,
};
const character = approvedPicture(
  uuid("0a01"),
  uuid("0b02"),
  sha("4c1e", "a90b"),
  "Knight",
  firstKnight
);
const pose = approvedPicture(
  uuid("0a02"),
  uuid("0b03"),
  sha("91d7", "03fe"),
  "Knight, thrust"
);
const style = approvedPicture(
  uuid("0a03"),
  uuid("0b04"),
  sha("c03b", "77d1"),
  "Ranger"
);
const openProject: Project = {
  ...project,
  generationRecords: [firstKnight, character, pose, style],
};

const result = { ...candidate(), resultId: uuid("c302") };
const references: GenerationJob["request"]["references"] = {
  sent: [
    { resultId: character.resultId, purpose: "character" },
    { resultId: pose.resultId, purpose: "pose" },
  ],
  kept: [{ resultId: style.resultId, purpose: "style" }],
};
function thrustJob(made: ReturnType<typeof slot>): GenerationJob {
  const base = job("Knight thrust", [made], { size: 64 });
  return {
    ...base,
    id: uuid("0301"),
    request: { ...base.request, references },
  };
}
const walkers = [walkBack, walkSide, walkFront].map((src) => ({
  src,
  made: attempt({ art: "knight", terminal: "completed" }),
}));
const walkJob: GenerationJob = {
  ...job(
    "Knight walk",
    [
      ...walkers.map(({ made }, index) => slot(index + 1, "succeeded", [made])),
      slot(4, "running", [attempt()]),
    ],
    { size: 64 }
  ),
  id: uuid("0308"),
};
const finished = thrustJob(
  slot(1, "succeeded", [attempt({ terminal: "completed", candidate: result })])
);
const drawing = thrustJob(slot(1, "running", [attempt()]));
const stopped = thrustJob(
  slot(1, "failed", [attempt({ terminal: "failed" })], true)
);
remember([finished, walkJob]);

const evidence = (
  { resultId, approvedRevision }: Project["generationRecords"][number],
  role: string
) => ({
  role,
  assetId: approvedRevision?.assetId ?? null,
  revisionId: approvedRevision?.revisionId ?? null,
  sourceId: approvedRevision?.sourceId ?? resultId,
  sourceVersion: approvedRevision?.revisionId ?? resultId,
  sha256: approvedRevision?.sha256 ?? "",
  resultId,
});
const sentReferences = [
  evidence(character, "character"),
  evidence(pose, "pose"),
];

type Used = NonNullable<LibraryRecord["generation"]>["usedReferences"];
function candidateRecord(usedReferences: Used): LibraryRecord {
  const { settings } = finished.request;
  return {
    source: {
      sourceId: result.sourceId,
      imagePath: result.imagePath,
      sha256: result.sha256,
    },
    origin: "ai",
    steps: [
      {
        schemaVersion: 1,
        kind: "ai",
        result,
        revision: null,
        correctionParent: null,
        targetSize: settings?.targetSize ?? null,
        local: null,
      },
    ],
    generation: {
      resultId: result.resultId,
      jobId: finished.id,
      slotId: finished.slots[0]?.id ?? "",
      attemptId: finished.slots[0]?.attempts[0]?.id ?? "",
      threadId: "thr_01JH8Q4",
      turnId: "turn_01JH8Q9",
      toolId: "image_gen",
      provider: "codex-app-server",
      binaryVersion: "0.71.0",
      protocolVersion: "v2",
      prompt: "Knight thrust",
      requestedSettings: {},
      sentSettings: {},
      actualSettings: {},
      sentReferences,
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

const pictures = new Map([
  [character.resultId, knight],
  [pose.resultId, knightThrust],
  [style.resultId, ranger],
]);
const walkPictures = new Map(
  walkers.map(({ src, made }) => [made.candidate?.resultId, src])
);
const drawn = (resultId: string) => walkPictures.get(resultId) ?? knightThrust;

type Answers = Partial<
  Record<ReferenceCheck["purpose"], ReferenceCheck["answer"]>
>;

const characterConfirmed: Used = [evidence(character, "character")];
const characterAnswered: Answers = { character: "yes" };

function SentImagesJobs({
  stateId,
  made = finished,
  used = characterConfirmed,
  answers = characterAnswered,
  handlers,
}: {
  stateId: string;
  made?: GenerationJob;
  used?: Used;
  answers?: Answers;
  handlers?: Handlers;
}) {
  const core = useMemo(() => {
    const given = { ...answers };
    const checks = (): ReferenceCheck[] => [
      {
        purpose: "character",
        resultId: character.resultId,
        answer: given.character ?? null,
      },
      { purpose: "pose", resultId: pose.resultId, answer: given.pose ?? null },
    ];
    return mockCore(
      {
        "projects.current": () => openProject,
        "jobs.list": () => [made, walkJob],
        "jobs.journal": () => ({ state: "available", damagedJobIds: [] }),
        "jobs.usageLimit": () => ({ state: "available" }),
        "jobs.preview": ({ resultId }: { resultId: string }) => drawn(resultId),
        "styles.getStyleProfile": () => null,
        "styles.listPalettes": () => ({ palettes: [], damaged: [] }),
        "editing.previewPixelGrid": (
          request: Parameters<typeof gridPreview>[0]
        ) => ({
          ...gridPreview(request),
          inputPng: drawn(request.resultId),
          targetPng: drawn(request.resultId),
        }),
        "library.preview": ({ resultId }: { resultId: string }) =>
          pictures.get(resultId) ?? knightThrust,
        "library.record": () => candidateRecord(used),
        "references.checks": checks,
        "references.answerCheck": ({
          purpose,
          answer,
        }: {
          purpose: ReferenceCheck["purpose"];
          answer: ReferenceCheck["answer"];
        }) => {
          given[purpose] = answer;
          return checks();
        },
        ...handlers,
      },
      stateId
    );
  }, [stateId, made, used, answers, handlers]);
  return (
    <main className="app-root">
      <ProjectCreation
        projects={core.projects}
        jobs={core.jobs}
        chooseFolder={async () => await pending()}
        codexStatus={{ label: "Connected", tone: "success" }}
        version={{ appVersion: "0.2.0", coreVersion: "0.2.0" }}
        renderConnection={() => null}
        renderWorkspace={(open, view, _library, navigate) => (
          <div
            hidden={view !== "generate" && view !== "jobs"}
            className="generation-workspace"
          >
            <JobQueue
              view={view === "jobs" ? "jobs" : "generate"}
              jobs={core.jobs}
              referenceReview={core}
              editing={core.editing}
              styles={core.styles}
              projectId={open.id}
              projectName={open.name}
              generationRecords={open.generationRecords}
              diagnosis={diagnosisBase}
              openJob={(jobId, mode) => {
                navigate("jobs", { jobId, mode: mode ?? "detail" });
              }}
              renderCandidateApproval={(
                shown,
                selection,
                incompleteTurn,
                png,
                _variant,
                trigger
              ) => (
                <RecordedCandidateApproval
                  {...trigger?.context}
                  jobs={core.jobs}
                  records={core.library}
                  references={core.references}
                  assets={core.assets}
                  projects={core.projects}
                  projectId={open.id}
                  candidate={shown}
                  selection={selection}
                  png={png}
                  incompleteTurn={incompleteTurn}
                  triggerLabel={trigger?.label}
                  triggerVariant={trigger?.variant}
                  triggerClassName={trigger?.className}
                />
              )}
            />
          </div>
        )}
      />
    </main>
  );
}

async function openThrust(root: HTMLElement) {
  await click(root, '[role="tab"]', /^Jobs/u);
  await click(root, ".jobs-rail-row", /Knight thrust/u);
}
async function openSent(root: HTMLElement) {
  await openThrust(root);
  await click(root, 'button[data-slot="toggle-group-item"]', "Sent images");
  await find(root, 'section[aria-label="Sent images"] li');
  await tick(200);
}

const state = (
  id: string,
  label: string,
  props: Omit<Parameters<typeof SentImagesJobs>[0], "stateId"> = {},
  extra: Partial<StateDef> = {}
): StateDef => ({
  id,
  label,
  group: "Sent images",
  render: () => <SentImagesJobs stateId={id} {...props} />,
  play: openSent,
  ...extra,
});

export const sentImagesScene: Scene = {
  id: "sent-images",
  title: "Sent images",
  width: 1440,
  height: 900,
  states: [
    state("one-confirmed", "One of two confirmed"),
    state("unanswered", "Both questions open", { answers: {}, used: null }),
    state("said-no", "Answered No", {
      answers: { character: "yes", pose: "no" },
    }),
    state("approvable", "Both answered Yes", {
      answers: { character: "yes", pose: "yes" },
      used: sentReferences,
    }),
    state("left-out", "Codex used none", { used: [] }),
    state("drawing", "No Candidate yet", { made: drawing }),
    state("ended", "Attempt failed", { made: stopped }),
    state("reading", "Record loading", {
      handlers: { "library.record": pending, "references.checks": pending },
    }),
    state("unreadable", "Record unreadable", {
      handlers: {
        "library.record": fail("RECORD_INVALID"),
        "references.checks": fail("READ_FAILED"),
        "library.preview": fail("MEDIA_MISSING"),
      },
    }),
    state("offline", "Offline", {}, { online: false }),
    state("candidates", "Candidates tab", {}, { play: openThrust }),
    state(
      "candidate-review",
      "Candidate review",
      {},
      {
        play: async (root) => {
          await openThrust(root);
          await click(root, ".jobs-inspector-actions button", /^Review C-/u);
          await tick(300);
        },
      }
    ),
  ],
};
