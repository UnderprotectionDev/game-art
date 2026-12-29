// Throwaway state workbench: Generate with pictures from a Reference Set,
// inside the real project shell.
import type {
  GenerationJob,
  Project,
  ReferencePurpose,
  ReferenceSet,
} from "@gameartcraft/contracts";
import { useQuery } from "@tanstack/react-query";

import { ConnectionDiagnostics } from "../../ai-connection/ui/connection-diagnostics";
import { connectionStatus } from "../../ai-connection/ui/connection-status";
import { useConnection } from "../../ai-connection/ui/use-connection";
import { usageLimitOptions } from "../../jobs/ui/job-queries";
import { JobQueue } from "../../jobs/ui/job-queue";
import { ProjectCreation } from "../../projects/ui/project-creation";
import {
  diagnosisBase,
  done,
  job,
  project as projectBase,
  remember,
} from "../fixtures";
import thrust from "../images/references/knight-thrust.png?inline";
import knight from "../images/references/knight.png?inline";
import ranger from "../images/references/ranger.png?inline";
import stag from "../images/references/spirit.png?inline";
import { mockCore, pending } from "../mock-core";
import type { Handlers } from "../mock-core";
import { click, find, tick } from "../play";
import type { Scene, StateDef } from "../workbench";

const SET_ID = "0f000000-5e70-4000-8000-000000000001";
const uuid = (head: string, kind: string) =>
  `${head.padEnd(8, "0")}-${kind}-4000-8000-000000000001`;

function asset(
  number: string,
  name: string,
  purpose: ReferencePurpose,
  png: string,
  revisions = 1
) {
  const assetId = uuid(number, "a55e");
  const entries = Array.from({ length: revisions }, (_, index) => {
    const step = `${index + 1}`;
    const approvedRevision = {
      assetId,
      revisionId: uuid(`${number}${step}`, "4e01"),
      sourceId: uuid(`${number}${step}`, "50ce"),
      sha256: number.padEnd(63, "0") + step,
    };
    return {
      resultId: uuid(`${number}${step}`, "4e5c"),
      sourceId: approvedRevision.sourceId,
      imagePath: `assets/${name}/revision.png`,
      recordPath: `assets/${name}/revision.json`,
      approvedRevision,
      activeRevision: index === revisions - 1,
      assetName: name,
      revisionResult: {
        resultId: uuid(`${number}${step}`, "4e5c"),
        sourceId: approvedRevision.sourceId,
        imagePath: `assets/${name}/revision.png`,
        recordPath: `assets/${name}/revision.json`,
        sha256: approvedRevision.sha256,
        width: 64,
        height: 64,
        hasAlpha: true,
      },
    };
  }).map((entry, index, all) => ({
    ...entry,
    correctionParent: all[index - 1]?.approvedRevision,
  }));
  const active = entries[revisions - 1];
  return {
    png,
    entries,
    item: {
      resultId: active.resultId,
      purpose,
      sourceId: active.sourceId,
      sha256: active.revisionResult.sha256,
      width: 64,
      height: 64,
      revision: active.approvedRevision,
      available: true,
    },
  };
}

const assets = [
  asset("01", "Knight", "character", knight, 2),
  asset("02", "Knight, thrust", "pose", thrust),
  asset("09", "Ranger", "style", ranger),
  asset("0c", "Stag", "style", stag),
];
const forestCast: ReferenceSet = {
  id: SET_ID,
  name: "Forest cast",
  items: assets.map(({ item }) => item),
};
const project: Project = {
  ...projectBase,
  generationRecords: assets.flatMap(({ entries }) => entries),
};
const PALETTE_ID = uuid("0a", "9a1e");
const palette = {
  id: PALETTE_ID,
  name: "Alevli",
  colors: [
    "#160816",
    "#84291C",
    "#2747C8",
    "#504D65",
    "#4B6029",
    "#D6442F",
    "#797A92",
    "#769635",
    "#05AFFA",
    "#DE8746",
    "#ABC740",
    "#B3B4C3",
    "#F9BB2A",
    "#5CF4FE",
    "#FBD09C",
    "#F9F5E4",
  ],
};
const PROFILE_ID = uuid("0b", "51e0");

/** The request the form is filled from, so every state opens ready to send. */
function savedJob(prompt: string): GenerationJob {
  const saved = job(prompt, [done(1), done(2), done(3), done(4)], { size: 64 });
  const [character, pose] = assets.map(({ item: { resultId, purpose } }) => ({
    resultId,
    purpose,
  }));
  return {
    ...saved,
    request: {
      ...saved.request,
      styleProfileId: PROFILE_ID,
      references: { sent: [character, pose], kept: [] },
    },
  };
}

function Shell({
  stateId,
  prompt,
  limit,
  handlers,
}: {
  stateId: string;
  prompt: string;
  limit?: number;
  handlers?: Handlers;
}) {
  const diagnosis = { ...diagnosisBase, referenceLimit: limit };
  const [saved] = remember([savedJob(prompt)]);
  const core = mockCore(
    {
      "projects.current": () => project,
      "jobs.list": () => [saved],
      "jobs.usageLimit": () => ({ state: "available" }),
      "jobs.journal": () => ({ state: "available", damagedJobIds: [] }),
      "jobs.preview": () => knight,
      "library.list": pending,
      "library.preview": ({ resultId }: { resultId: string }) =>
        assets.find(({ item }) => item.resultId === resultId)?.png,
      "references.listSets": () => ({ sets: [forestCast], damaged: [] }),
      "styles.getStyleProfile": () => ({
        id: PROFILE_ID,
        name: "Alevli",
        rules: "",
        artType: "pixelArt",
        paletteId: PALETTE_ID,
        paletteLock: true,
        reference: null,
      }),
      "styles.listPalettes": () => ({ palettes: [palette], damaged: [] }),
      "codex.enabled": () => true,
      "codex.diagnose": () => diagnosis,
      "codex.currentDiagnosis": () => diagnosis,
      ...handlers,
    },
    stateId
  );
  const connection = useConnection(core.codex, async () => await pending());
  const usage = useQuery(usageLimitOptions(core.jobs));
  return (
    <main className="app-root">
      <ProjectCreation
        projects={core.projects}
        jobs={core.jobs}
        chooseFolder={async () => await pending()}
        codexStatus={connectionStatus(connection, usage.data)}
        version={{ appVersion: "0.2.0", coreVersion: "0.2.0" }}
        renderConnection={(open, backLabel, onBack) => (
          <ConnectionDiagnostics
            state={connection}
            jobs={core.jobs}
            usage={usage.data}
            usageError={usage.error}
            project={open}
            backLabel={backLabel}
            onBack={onBack}
          />
        )}
        renderWorkspace={(open, view, _library, onNavigate) => (
          <div
            hidden={view !== "generate" && view !== "jobs"}
            className="generation-workspace"
          >
            <JobQueue
              view={view === "jobs" ? "jobs" : "generate"}
              jobs={core.jobs}
              catalog={core.library}
              styles={core.styles}
              editing={core.editing}
              references={core.references}
              projectId={open.id}
              diagnosis={diagnosis}
              generationRecords={open.generationRecords}
              openJob={() => {
                onNavigate("jobs");
              }}
              openComposer={() => {
                onNavigate("generate");
              }}
            />
          </div>
        )}
      />
    </main>
  );
}

const keep =
  "Knight thrusts his sword forward. Keep the red plume, blue cloak and round shield.";
const describe =
  "Knight thrusts his sword straight ahead. Right arm fully out, shield tucked behind, feet planted.";

/** Reuses the saved request, the way a person refills the form. */
async function reuse(root: HTMLElement) {
  await click(root, '[role="tab"]', /^Jobs/u);
  await click(root, "nav button", /Knight thrusts/u);
  await click(root, "button", /^Reuse/u);
  await find(root, 'section[aria-label="Images for Codex"] img');
  await tick(300);
  for (const toast of document.querySelectorAll("[data-sonner-toaster]")) {
    toast.remove();
  }
}

async function chooseFrom(trigger: HTMLElement, option: RegExp) {
  trigger.click();
  const choice = await find(document, '[role^="menuitem"]', option);
  await tick(300);
  choice.click();
  await tick(300);
}

const state = (
  id: string,
  label: string,
  shell: Omit<Parameters<typeof Shell>[0], "stateId">,
  play: StateDef["play"] = reuse
): StateDef => ({
  id,
  label,
  group: "Generate",
  render: () => <Shell stateId={id} {...shell} />,
  play,
});

const withItems = (items: ReferenceSet["items"]): Handlers => ({
  "references.listSets": () => ({
    sets: [{ ...forestCast, items }],
    damaged: [],
  }),
});

export const referencesScene: Scene = {
  id: "references",
  title: "Reference Sets",
  width: 1440,
  height: 900,
  states: [
    state("two-images", "Character and pose", { prompt: keep }),
    state("one-image", "Codex takes one image", { prompt: describe, limit: 1 }),
    state("over-limit", "A third image", { prompt: keep }, async (root) => {
      await reuse(root);
      await chooseFrom(
        await find(root, "button", /^Swap for…/u),
        /^Add without swapping$/u
      );
    }),
    state("missing", "A missing picture", {
      prompt: keep,
      handlers: withItems(
        forestCast.items.map((item, index) =>
          index === 1 ? { ...item, available: false } : item
        )
      ),
    }),
    state("whats-sent", "What's sent", { prompt: keep }, async (root) => {
      await reuse(root);
      await click(root, 'button[aria-label="Capability details"]');
    }),
  ],
};
