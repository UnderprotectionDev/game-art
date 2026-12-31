// Throwaway state workbench: Paper's 17.1 Generate screens for an effect,
// inside the real project shell.
import type {
  Project,
  ReferenceSet,
  SaveReferenceSetInput,
  VfxPartRole,
  VfxSendPreviewInput,
} from "@gameartcraft/contracts";
import { useQuery } from "@tanstack/react-query";
import type { ComponentProps } from "react";

import { ConnectionDiagnostics } from "../../ai-connection/ui/connection-diagnostics";
import { connectionStatus } from "../../ai-connection/ui/connection-status";
import { useConnection } from "../../ai-connection/ui/use-connection";
import { usageLimitOptions } from "../../jobs/ui/job-queries";
import { JobQueue } from "../../jobs/ui/job-queue";
import { ProjectCreation } from "../../projects/ui/project-creation";
import { UiKitGenerateMode } from "../../ui-kits/ui/composer";
import { EffectGenerate } from "../../vfx/ui/generate/effect-generate";
import { useEffectForm } from "../../vfx/ui/generate/use-effect-form";
import {
  diagnosisBase,
  done,
  job,
  project as projectBase,
  remember,
} from "../fixtures";
import glow from "../images/vfx/part_glow.png?inline";
import ring from "../images/vfx/part_ring.png?inline";
import smoke from "../images/vfx/part_smoke.png?inline";
import sparks from "../images/vfx/part_sparks.png?inline";
import joined from "../images/vfx/spell-parts.png?inline";
import { fail, mockCore, pending } from "../mock-core";
import type { Handlers } from "../mock-core";
import { click, find, staticAction, tick } from "../play";
import type { Scene, StateDef } from "../workbench";

const uuid = (head: string, kind: string) =>
  `${head.padEnd(8, "0")}-${kind}-4000-8000-000000000001`;

function asset(
  number: string,
  name: string,
  part: VfxPartRole,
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
    const files = {
      resultId: uuid(`${number}${step}`, "4e5c"),
      sourceId: approvedRevision.sourceId,
      imagePath: `assets/${name}/revision.png`,
      recordPath: `assets/${name}/revision.json`,
    };
    return {
      ...files,
      approvedRevision,
      activeRevision: index === revisions - 1,
      assetName: name,
      revisionResult: {
        ...files,
        sha256: approvedRevision.sha256,
        width: 96,
        height: 96,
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
      purpose: "style" as const,
      part,
      sourceId: active.sourceId,
      sha256: active.revisionResult.sha256,
      width: 96,
      height: 96,
      revision: active.approvedRevision,
      available: true,
    },
  };
}

const assets = [
  asset("11", "Soft glow", "glow", glow),
  asset("12", "Rune ring", "ring", ring, 2),
  asset("13", "Gold sparks", "sparks", sparks),
  asset("14", "Smoke", "smoke", smoke),
];
const spellParts: ReferenceSet = {
  id: uuid("0f", "5e70"),
  name: "Spell parts",
  items: assets.map(({ item }) => item),
};
const project: Project = {
  ...projectBase,
  generationRecords: assets.flatMap(({ entries }) => entries),
};
const words =
  "A protective forest ward. The ring opens, breathes once and closes. Gold sparks rise through it.";
const savedJob = job(words, [done(1), done(2), done(3)], { size: 96 });
const recent = {
  ...savedJob,
  request: {
    ...savedJob.request,
    vfx: {
      effect: "aura" as const,
      plays: "loop" as const,
      frames: 8 as const,
      parts: [],
    },
  },
};
const PICTURE = "9".repeat(64);

const places = {
  1: ["The picture"],
  2: ["Left", "Right"],
  3: ["Left", "Middle", "Right"],
} as const;
/** The core's text, in Paper's words. */
function preview({ prompt, vfx }: VfxSendPreviewInput) {
  const asks: Record<VfxPartRole, string> = {
    glow: "the glow. Keep its shape and colour.",
    ring: "the ring. Keep its shape and colour.",
    sparks: "sparks. Use their colour only.",
    smoke: "smoke. Keep its shape and colour.",
  };
  const count = vfx.parts.length;
  const names = count === 1 || count === 2 || count === 3 ? places[count] : [];
  return {
    image:
      count === 0
        ? null
        : {
            name: "spell-parts.png",
            width: 420,
            height: 96,
            picture: PICTURE,
          },
    text: [
      ...vfx.parts.map(({ role }, index) => `${names[index]}: ${asks[role]}`),
      prompt,
      `${vfx.frames} frames in one row, ${vfx.plays === "loop" ? "looping" : "playing once"}. Transparent background, or flat #FF00FF if that is not possible.`,
    ],
    fallbackBackground: "#FF00FF",
    pictures: { [PICTURE]: joined },
  };
}

function DescribedEffect({
  openJob,
  ...props
}: Omit<ComponentProps<typeof EffectGenerate>, "effectForm"> & {
  openJob: (jobId: string) => void;
}) {
  const effectForm = useEffectForm(props.orpc.jobs, props.projectId, openJob);
  return <EffectGenerate {...props} effectForm={effectForm} />;
}

function Shell({
  stateId,
  handlers,
}: {
  stateId: string;
  handlers?: Handlers;
}) {
  const [saved] = remember([recent]);
  const core = mockCore(
    {
      "projects.current": () => project,
      "jobs.list": () => [saved],
      "jobs.usageLimit": () => ({ state: "available" }),
      "jobs.journal": () => ({ state: "available", damagedJobIds: [] }),
      "library.list": pending,
      "library.preview": ({ resultId }: { resultId: string }) =>
        assets.find(({ item }) => item.resultId === resultId)?.png,
      "references.listSets": () => ({ sets: [spellParts], damaged: [] }),
      "references.saveSet": ({ items }: SaveReferenceSetInput) => ({
        ...spellParts,
        items: spellParts.items.map((item) => ({
          ...item,
          part: items.find(({ resultId }) => resultId === item.resultId)?.part,
        })),
      }),
      "styles.getStyleProfile": () => null,
      "styles.listPalettes": () => ({ palettes: [], damaged: [] }),
      "codex.enabled": () => true,
      "codex.diagnose": () => diagnosisBase,
      "codex.currentDiagnosis": () => diagnosisBase,
      "vfx.sendPreview": preview,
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
              diagnosis={diagnosisBase}
              generationRecords={open.generationRecords}
              kitComposer
              renderKitComposer={(gate) => (
                <DescribedEffect
                  orpc={core}
                  projectId={open.id}
                  records={open.generationRecords}
                  gate={gate}
                  modes={
                    <UiKitGenerateMode mode="effect" onMode={staticAction} />
                  }
                  openJob={() => {
                    onNavigate("jobs");
                  }}
                />
              )}
            />
          </div>
        )}
      />
    </main>
  );
}

async function describe(root: HTMLElement) {
  await click(root, '[role="tab"]', /^Generate/u);
  const prompt = await find<HTMLTextAreaElement>(
    root,
    'form[aria-label="Generate an effect"] textarea'
  );
  // oxlint-disable-next-line typescript/unbound-method -- The native setter is immediately called with this field.
  const setter = Object.getOwnPropertyDescriptor(
    HTMLTextAreaElement.prototype,
    "value"
  )?.set;
  setter?.call(prompt, words);
  prompt.dispatchEvent(new Event("input", { bubbles: true }));
  await tick(200);
}

function adding(...names: string[]) {
  return async (root: HTMLElement) => {
    await describe(root);
    for (const name of names) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- The order is the order in the joined picture.
      await click(root, `button[aria-label="Add ${name}"]`);
    }
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  };
}
const three = adding("Soft glow", "Rune ring", "Gold sparks");

async function chooseReference(root: HTMLElement) {
  await describe(root);
  await click(root, "button", "From reference");
}

const state = (
  id: string,
  label: string,
  play: StateDef["play"],
  handlers?: Handlers,
  online?: boolean
): StateDef => ({
  id,
  label,
  group: "Generate",
  online,
  play,
  render: () => <Shell stateId={id} handlers={handlers} />,
});
const withSets = (sets: ReferenceSet[]): Handlers => ({
  "references.listSets": () => ({ sets, damaged: [] }),
});

const states = [
  state("parts", "Parts from a set", three),
  state("whats-sent", "What's sent", async (root) => {
    await three(root);
    await click(root, "button", /^What’s sent/u);
  }),
  state("no-part", "No part", describe),
  state("one-part", "One part", adding("Rune ring")),
  state("no-part-picked", "From reference without a part", chooseReference),
  state("no-sets", "No Reference Sets", describe, withSets([])),
  state("loading", "Sets loading", describe, {
    "references.listSets": pending,
  }),
  state("sets-failed", "Sets can't be read", describe, {
    "references.listSets": fail("READ_FAILED"),
  }),
  state(
    "missing",
    "A missing picture",
    adding("Soft glow"),
    withSets([
      {
        ...spellParts,
        items: spellParts.items.map((item, index) =>
          index === 1 ? { ...item, available: false } : item
        ),
      },
    ])
  ),
  state(
    "preview-failed",
    "What's sent can't be read",
    async (root) => {
      await adding("Soft glow")(root);
      await click(root, "button", /^What’s sent/u);
    },
    { "vfx.sendPreview": fail("PART_UNAVAILABLE") }
  ),
  state(
    "start-failed",
    "Not confirmed",
    async (root) => {
      await three(root);
      await click(root, 'button[type="submit"]', /^Generate 3/u);
    },
    { "jobs.start": fail("UNKNOWN") }
  ),
  state("usage-limit", "Usage limit", three, {
    "jobs.usageLimit": () => ({ state: "blocked", resetsAt: 1_798_700_000 }),
  }),
  state("offline", "Offline", three, undefined, false),
];

export const effectGenerateScene: Scene = {
  id: "effect-generate",
  title: "Generate an effect",
  width: 1440,
  height: 900,
  states,
};

/** The app's smallest window. */
export const effectGenerateSmallScene: Scene = {
  ...effectGenerateScene,
  id: "effect-generate-small",
  title: "Generate an effect, smallest window",
  width: 760,
  height: 550,
};
