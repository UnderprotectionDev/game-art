// Throwaway state workbench: Paper's 17.1 and 17.2 screens of a generated
// spell, against a stateful fake core that answers with the Paper kit.
import {
  cleanedRecipe,
  fainterRecipe,
  fakeVfx,
  kitPicture,
  vfxIds,
  vfxJob,
} from "../../../../../tests/vfx-fake";
import type { FakeVfx, FakeVfxOptions } from "../../../../../tests/vfx-fake";
import { JobQueue } from "../../jobs/ui/job-queue";
import { ProjectCreation } from "../../projects/ui/project-creation";
import { diagnosisBase as diagnosis, project } from "../fixtures";
import { mockCore, pending } from "../mock-core";
import { click, find, staticAction, tick, type } from "../play";
import type { Scene, StateDef } from "../workbench";

const parts: Record<string, readonly [string, string]> = {
  [vfxIds.parts.glow]: ["Soft glow", "part_glow"],
  [vfxIds.parts.ring]: ["Rune ring", "part_ring"],
  [vfxIds.parts.sparks]: ["Gold sparks", "part_sparks"],
};

/** Paper's second slot has been drawn for 1:12. */
const startedAt = Date.now() - 72_000;

function Shell({
  id,
  fake,
  slots,
  offline = false,
}: {
  id: string;
  fake: FakeVfx;
  slots?: Parameters<typeof vfxJob>[0];
  offline?: boolean;
}) {
  const job = vfxJob(slots, { startedAt });
  const core = mockCore(
    {
      "projects.current": () => project,
      "jobs.list": () => [job],
      "jobs.usageLimit": () => ({ state: "available" }),
      "jobs.journal": () => ({ state: "available", damagedJobIds: [] }),
      "jobs.preview": () => kitPicture("raw_1"),
      "clips.list": () => ({ clips: [], damaged: 0 }),
      "library.preview": ({ resultId }: { resultId: string }) =>
        kitPicture(parts[resultId]?.[1] ?? "raw_1"),
      "library.record": ({ resultId }: { resultId: string }) => ({
        steps: [],
        generation: { prompt: parts[resultId]?.[0] ?? "Unknown" },
      }),
      "styles.getStyleProfile": () => null,
      "styles.listPalettes": () => ({ palettes: [], damaged: [] }),
      ...Object.fromEntries(
        Object.entries(fake.handlers).map(([name, handler]) => [
          `vfx.${name}`,
          handler,
        ])
      ),
    },
    id
  );
  return (
    <main className="app-root">
      <ProjectCreation
        projects={core.projects}
        jobs={core.jobs}
        chooseFolder={async () => await pending()}
        codexStatus={
          offline
            ? { label: "Offline", tone: "warning" }
            : { label: "Connected", tone: "success" }
        }
        version={{ appVersion: "0.2.0", coreVersion: "0.2.0" }}
        renderConnection={() => null}
        renderWorkspace={(open, view) => (
          <div
            hidden={view !== "generate" && view !== "jobs"}
            className="generation-workspace"
          >
            <JobQueue
              view={view === "jobs" ? "jobs" : "generate"}
              jobs={core.jobs}
              clips={core.clips}
              styles={core.styles}
              editing={core.editing}
              referenceReview={core}
              vfx={core.vfx}
              openClip={staticAction}
              approveClip={staticAction}
              projectId={open.id}
              diagnosis={offline ? undefined : diagnosis}
              generationRecords={[]}
              reviewRequest={{ jobId: job.id, mode: "review" }}
            />
          </div>
        )}
      />
    </main>
  );
}

const cleaned = {
  resultId: vfxIds.cleaned,
  parent: vfxIds.c1,
  recipe: cleanedRecipe,
};
const fainter = {
  resultId: vfxIds.variant,
  parent: vfxIds.cleaned,
  recipe: fainterRecipe,
};

const button = async (root: HTMLElement, name: string | RegExp) => {
  await click(root, ".vfx-review button, .vfx-editor button", name);
};
const openJob = async (root: HTMLElement) => {
  await click(root, '[role="tab"]', /^Jobs/u);
  await find(root, ".vfx-review");
  await tick(200);
};
/** Stops the loop on one frame, as Paper draws it. */
const stopOn = async (root: HTMLElement, frame: number) => {
  root.querySelector<HTMLElement>('button[aria-label="Pause"]')?.click();
  const shown = await find(root, ".vfx-transport output");
  const place = `${frame * 80} /`;
  // oxlint-disable-next-line eslint/no-unmodified-loop-condition -- Each click changes the text on screen.
  while (!shown.textContent?.startsWith(place)) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- Each step starts from the frame before it.
    await click(root, 'button[aria-label="Next frame"]');
  }
};
const review = async (root: HTMLElement) => {
  await openJob(root);
  await stopOn(root, 4);
};
const alpha = async (root: HTMLElement) => {
  await openJob(root);
  await button(root, "Clean the edges");
  await find(root, ".vfx-editor");
  await tick(200);
};
const slide = async (root: HTMLElement, label: string, value: number) => {
  await type(root, `.vfx-slider input[aria-label="${label}"]`, String(value));
  await tick(400);
};
const clean = async (root: HTMLElement) => {
  await alpha(root);
  await button(root, "Clean the green rim");
  await tick(300);
};
const saved =
  (candidate: string, tool?: string) => async (root: HTMLElement) => {
    await openJob(root);
    await button(root, candidate);
    await button(root, "Edit the effect");
    await find(root, ".vfx-editor");
    if (tool !== undefined) {
      await button(root, tool);
    }
    await tick(200);
  };
const loops = (candidate: string) => async (root: HTMLElement) => {
  await saved(candidate)(root);
  await stopOn(root, 5);
};

const state = (
  id: string,
  label: string,
  group: string,
  play: NonNullable<StateDef["play"]>,
  {
    slots,
    offline,
    ...options
  }: FakeVfxOptions & {
    slots?: Parameters<typeof vfxJob>[0];
    offline?: boolean;
  } = {}
): StateDef => {
  let fake: FakeVfx | undefined;
  return {
    id,
    label,
    group,
    render: () => {
      fake ??= fakeVfx(options);
      return <Shell id={id} fake={fake} slots={slots} offline={offline} />;
    },
    play: async (root) => {
      await play(root);
    },
  };
};

function updating(): StateDef {
  const fake = fakeVfx();
  return {
    id: "updating",
    label: "17.2 Local preview updating",
    group: "Alpha",
    render: () => <Shell id="updating" fake={fake} />,
    play: async (root) => {
      await clean(root);
      await slide(root, "Clean up to", 35);
      fake.hold();
      await slide(root, "Clean up to", 55);
    },
  };
}

const states = (): StateDef[] => [
  state("review", "17.1 Playback", "Review", review),
  state("drawing", "17.1 Being drawn", "Review", review, {
    slots: ["ready", "running", "queued"],
  }),
  state("snow-cave", "17.2 Same frame, two grounds", "Alpha", alpha),
  state("source", "17.2 Source and prepared", "Alpha", async (root) => {
    await alpha(root);
    await button(root, "Inspect");
  }),
  state("before-after", "17.2 Before and after", "Alpha", clean),
  updating(),
  state("too-far", "17.2 Cleaned too far", "Alpha", async (root) => {
    await clean(root);
    await slide(root, "Clean up to", 90);
  }),
  state("cutoff", "17.2 Cutoff", "Alpha", async (root) => {
    await alpha(root);
    await button(root, /^Cutoff/u);
  }),
  state(
    "variant",
    "17.1 Opacity variant",
    "Variant",
    async (root) => {
      await saved("C-4050", "Variant")(root);
      await slide(root, "Opacity", 70);
    },
    { saved: [cleaned] }
  ),
  state(
    "variant-breaks",
    "17.1 Smaller scale",
    "Variant",
    async (root) => {
      await saved("C-4050", "Variant")(root);
      await slide(root, "Scale", 80);
    },
    { saved: [cleaned] }
  ),
  state("variant-saved", "17.1 Variant saved", "Saved", loops("C-4060"), {
    saved: [cleaned, fainter],
  }),
  state("two-loops", "17.2 One sheet, two loops", "Saved", loops("C-4050"), {
    saved: [cleaned],
  }),
  state("offline", "17.2 Offline", "Saved", loops("C-4050"), {
    saved: [cleaned],
    offline: true,
  }),
  state("unreadable", "Effect can't be read", "Problems", openJob, {
    fails: { open: "EFFECT_UNAVAILABLE" },
  }),
  state(
    "save-failed",
    "Save failed",
    "Problems",
    async (root) => {
      await clean(root);
      await button(root, "Save as new Candidate");
      await tick(200);
    },
    { fails: { saveEdit: "WRITE_FAILED" } }
  ),
];

export const vfxScene: Scene = {
  id: "vfx",
  title: "Effect review and editor",
  width: 1440,
  height: 900,
  states: states(),
};

/** The smallest window the app opens. */
export const vfxSmallScene: Scene = {
  ...vfxScene,
  id: "vfx-small",
  title: "Effect review and editor, smallest window",
  width: 760,
  height: 550,
  states: states(),
};
