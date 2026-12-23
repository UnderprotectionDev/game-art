// Throwaway state workbench: the approval panel in the Jobs review inspector.
import type { ApplyPixelGridInput, Project } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { DialogClose } from "@gameartcraft/ui/components/dialog";

import type { SavedApproval } from "../../candidates/ui/approval-panel";
import { CandidateApproval } from "../../candidates/ui/candidate-approval";
import type { PreparedSelection } from "../../candidates/ui/prepared-selection";
import { InspectorShell } from "../../jobs/ui/workspace/inspector";
import {
  PROJECT_ID,
  candidate,
  id,
  gridPreview,
  images,
  project,
  remember,
  job,
  slot,
  attempt,
} from "../fixtures";
import { fail, mockCore, pending } from "../mock-core";
import type { Handlers } from "../mock-core";
import { click, type } from "../play";
import type { Scene, StateDef } from "../workbench";

const [knightJob] = remember([
  job("Knight hero, idle, facing right", [
    slot(1, "succeeded", [attempt({ art: "knight", terminal: "completed" })]),
  ]),
]);
const result = knightJob.slots[0].attempts[0].candidate ?? candidate();
const request: ApplyPixelGridInput = {
  projectId: PROJECT_ID,
  resultId: result.resultId,
  targetSize: { width: 32, height: 32 },
  manualGrid: null,
  fit: "pad",
  paletteId: null,
  alphaThreshold: null,
};
const preview = gridPreview(request);
const selection: PreparedSelection = { request, preview };
const uncertainSelection: PreparedSelection = {
  request,
  preview: {
    ...preview,
    settings: {
      ...preview.settings,
      detectedGrid: null,
    },
  },
};

const parent: SavedApproval = {
  assetId: id("a"),
  revisionId: id("v"),
  sourceId: id("s"),
  sha256: "c".repeat(64),
};
const approvedProject: Project = {
  ...project,
  generationRecords: [
    {
      resultId: id("c"),
      sourceId: parent.sourceId,
      imagePath: "assets/knight/r1.png",
      recordPath: "assets/knight/r1.generation.json",
      approvedRevision: parent,
      activeRevision: true,
      assetName: "Knight hero",
    },
  ],
};

const savedResponse = () => ({
  assetId: id("a"),
  revisionId: id("v"),
  candidateResultId: result.resultId,
  revision: { ...result, width: 32, height: 32, sha256: preview.targetSha256 },
});

function savedActions() {
  return (
    <div className="approval-saved-actions">
      <DialogClose render={<Button type="button" />}>Open Asset</DialogClose>
      <div className="approval-saved-secondary">
        <DialogClose render={<Button type="button" variant="secondary" />}>
          Edit locally
        </DialogClose>
        <DialogClose render={<Button type="button" variant="secondary" />}>
          Export PNG
        </DialogClose>
      </div>
    </div>
  );
}

interface Options {
  handlers?: Handlers;
  props?: Partial<Parameters<typeof CandidateApproval>[0]>;
  projectData?: Project;
}

function Host({
  stateId,
  handlers,
  props,
  projectData,
}: Options & { stateId: string }) {
  const core = mockCore(
    {
      "projects.current": () => projectData ?? project,
      "library.list": () => [],
      ...handlers,
    },
    stateId
  );
  return (
    <div
      className="jobs-workspace"
      data-layout="detail"
      style={{ gridTemplateColumns: "340px" }}
    >
      <InspectorShell
        title={`S1 · C-${result.resultId.slice(0, 4).toUpperCase()}`}
        note="J-4F2A · Knight hero"
        actions={
          <CandidateApproval
            assets={core.assets}
            projects={core.projects}
            catalog={core.library}
            projectId={PROJECT_ID}
            candidate={result}
            selection={selection}
            png={preview.targetPng}
            location="J-4F2A · S1"
            triggerLabel={`Keep C-${result.resultId.slice(0, 4).toUpperCase()}`}
            triggerVariant="default"
            renderSavedActions={savedActions}
            {...props}
          />
        }
      >
        <p className="jobs-inspector-text">
          Prepared 32 × 32 from the 1024 × 1024 source.
        </p>
      </InspectorShell>
    </div>
  );
}

const open = async (root: HTMLElement) => {
  await click(root, ".jobs-inspector-actions button", /^(?:Keep|Approved)/u);
};
const named = (name: string) => async (root: HTMLElement) => {
  await open(root);
  await type(root, ".approval-field input", name);
};
const submit =
  (name: string, action = "Approve new Asset") =>
  async (root: HTMLElement) => {
    await named(name)(root);
    await click(root, ".approval-buttons button", action);
  };

const state = (
  group: string,
  stateId: string,
  label: string,
  options: Options,
  play: StateDef["play"] = open
): StateDef => ({
  id: stateId,
  label,
  group,
  render: () => <Host stateId={stateId} {...options} />,
  play,
});

export const approvalScene: Scene = {
  id: "approval",
  title: "Approval panel",
  width: 340,
  height: 818,
  states: [
    state("New Asset", "new", "Empty name", {}),
    state("New Asset", "named", "Named", {}, named("Knight hero · idle")),
    state("New Asset", "missing-name", "Missing name", {}, async (root) => {
      await open(root);
      await click(root, ".approval-buttons button", "Approve new Asset");
    }),
    state(
      "New Asset",
      "duplicate-name",
      "Name already used",
      { projectData: approvedProject },
      named("Knight hero")
    ),
    state(
      "New Asset",
      "long-name",
      "Long name",
      {},
      named(
        "Ormancı şövalye kahraman · boşta duruş · sağa bakıyor · kırmızı pelerin v3"
      )
    ),
    state("New Asset", "incomplete-turn", "Generation interrupted", {
      props: { incompleteTurn: true },
    }),
    state("New Asset", "grid-uncertain", "Grid confidence low", {
      props: { selection: uncertainSelection },
    }),
    state("New Asset", "variant", "Separate Asset (variant)", {
      props: { variantReferenceRevisionId: parent.revisionId },
    }),
    state("Correction", "correction", "New Revision", {
      projectData: approvedProject,
      props: {
        correctionParent: {
          identity: parent,
          png: images.knightSmall,
          size: { width: 24, height: 24 },
        },
      },
    }),
    state("Blocked", "blocked", "PNG not found", {
      props: {
        blocked: {
          title: "Can’t approve — PNG not found",
          detail: "The Candidate PNG is missing or changed on disk.",
        },
        onPrepare: async () => await pending(),
      },
    }),
    state(
      "Blocked",
      "stale",
      "Preview out of date",
      {
        handlers: { "assets.approve": fail("STALE_PREVIEW") },
        props: { onPrepare: async () => await pending() },
      },
      submit("Knight hero · idle")
    ),
    state(
      "Blocked",
      "already-approved",
      "Already approved",
      { handlers: { "assets.approve": fail("ALREADY_APPROVED") } },
      submit("Knight hero · idle")
    ),
    state(
      "Saving",
      "submitting",
      "Submitting",
      { handlers: { "assets.approve": pending } },
      submit("Knight hero · idle")
    ),
    state(
      "Saving",
      "saved",
      "Saved",
      { handlers: { "assets.approve": savedResponse } },
      submit("Knight hero · idle")
    ),
    state(
      "Saving",
      "saved-others",
      "Saved, others unchanged",
      {
        handlers: { "assets.approve": savedResponse },
        props: { otherCandidates: 3 },
      },
      submit("Knight hero · idle")
    ),
    state(
      "Saving",
      "write-failed",
      "Couldn’t save",
      { handlers: { "assets.approve": fail("WRITE_FAILED") } },
      submit("Knight hero · idle")
    ),
    state(
      "Saving",
      "unconfirmed",
      "Not confirmed",
      {
        handlers: {
          "assets.approve": () => {
            throw new Error("Port closed");
          },
        },
      },
      submit("Knight hero · idle")
    ),
  ],
};
