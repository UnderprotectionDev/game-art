// Throwaway state workbench: the Tilesets area inside the real project shell.
// The first group holds the twelve approved Paper screens; the parity audit
// (.claude/skills/verify-gameartcraft/audits/tilesets-parity) compares them.
import type { GenerationJob } from "@gameartcraft/contracts";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";

import { ProjectCreation } from "../../projects/ui/project-creation";
import { ApprovedTileset } from "../../tilesets/ui/components/approved-tileset";
import type { ExampleView } from "../../tilesets/ui/components/example-area";
import { PlatformReview } from "../../tilesets/ui/components/platform-review";
import { ProgressScreen } from "../../tilesets/ui/components/progress-screen";
import type { SetAction } from "../../tilesets/ui/components/set-inspector";
import { TextureReview } from "../../tilesets/ui/components/texture-review";
import type { NewTerrain } from "../../tilesets/ui/terrain/use-new-terrain";
import { draftProblem } from "../../tilesets/ui/tileset-draft";
import type {
  ActionStatus,
  PlatformReviewModel,
  PlatformReviewView,
  PlatformSet,
  ProgressModel,
  RailItem,
  RailModel,
  SubmitState,
  TextureReviewModel,
  TextureReviewView,
  TilesetDraft,
} from "../../tilesets/ui/tileset-models";
import { NewTileset, TilesetsArea } from "../../tilesets/ui/tilesets-area";
import { done, imageHandlers, job, project, remember } from "../fixtures";
import { mockCore, pending } from "../mock-core";
import { click, painted, pick, staticAction } from "../play";
import type { Scene, StateDef } from "../workbench";
import {
  atlas23,
  atlas47,
  breaks,
  extended,
  filled,
  floorItem,
  grassReview,
  hills,
  hillsItem,
  missing,
  newHills,
  passes,
  platformCandidate,
  savedItems,
  styles,
  thinHills,
} from "./tilesets-data";
import {
  approvedSets,
  LiveTilesets,
  makingSets,
  pretendOnline,
  reviewSets,
} from "./tilesets-live";
import type { LiveSets } from "./tilesets-live";
import { misfitSets, terrainSets } from "./tilesets-terrain";

const reviewJobs = (count: number): GenerationJob[] =>
  remember([
    job(
      "Forest hills",
      Array.from({ length: count }, (_, index) => done(index + 1, "tree"))
    ),
  ]);

function Shell({
  stateId,
  review,
  children,
}: {
  stateId: string;
  review: number;
  children: ReactNode;
}) {
  const core = useMemo(() => {
    const jobs = review === 0 ? [] : reviewJobs(review);
    return mockCore(
      {
        "projects.current": () => project,
        "jobs.list": () => jobs,
        "library.list": () => [],
        ...imageHandlers(),
      },
      stateId
    );
  }, [stateId, review]);
  return (
    <main className="app-root">
      <ProjectCreation
        projects={core.projects}
        jobs={core.jobs}
        chooseFolder={async () => await pending()}
        codexStatus={{ label: "Connected", tone: "success" }}
        version={{ appVersion: "0.2.0", coreVersion: "0.2.0" }}
        renderConnection={() => null}
        renderWorkspace={(_project, view) => (
          <div hidden={view !== "tilesets"} className="tilesets-surface">
            {children}
          </div>
        )}
      />
    </main>
  );
}

const railOf = (selectedId: string, first?: RailItem): RailModel => ({
  state: "ready",
  items: first === undefined ? savedItems : [first, ...savedItems],
  selectedId,
});

function Area({
  rail,
  drafting = false,
  children,
}: {
  rail: RailModel;
  drafting?: boolean;
  children: ReactNode;
}) {
  return (
    <TilesetsArea
      rail={rail}
      drafting={drafting}
      onSelect={staticAction}
      onCreate={staticAction}
    >
      {children}
    </TilesetsArea>
  );
}

/** These scenes have no project. Terrain scenes use the real tab. */
const noTerrain: NewTerrain = {
  model: {
    list: "ready",
    textures: [],
    waiting: [],
    covers: new Map(),
    pictures: {},
    checks: [],
    preview: { state: "none" },
    resize: { pending: false },
  },
  onRead: staticAction,
  onResize: staticAction,
};

const readyToSubmit: SubmitState = { state: "ready" };

function FormScreen({
  initial,
  rail,
  view = "example",
  submit = readyToSubmit,
  error,
}: {
  initial: TilesetDraft;
  rail?: RailModel;
  view?: ExampleView;
  submit?: SubmitState;
  error?: string;
}) {
  const [draft, setDraft] = useState(initial);
  const [example, setExample] = useState(view);
  const first =
    draft.kind === "texture"
      ? floorItem
      : hillsItem(
          { state: "draft" },
          draft.platform.build === "thin" ? 47 : 23
        );
  return (
    <Area rail={rail ?? railOf(first.id, first)} drafting>
      <NewTileset
        draft={draft}
        problem={draftProblem(draft)}
        styles={styles}
        submit={submit}
        error={error}
        example={example}
        onExample={setExample}
        onChange={setDraft}
        onSubmit={staticAction}
        terrain={noTerrain}
        onReview={staticAction}
      />
    </Area>
  );
}

const slotsOf = (
  first = platformCandidate("S1", "C-401", 3),
  last = platformCandidate("S4", "C-404", 2, missing)
): PlatformReviewModel["slots"] => [
  first,
  platformCandidate("S2", "C-402", 6),
  platformCandidate("S3", "C-403", 1, breaks),
  last,
];
const extraHills = platformCandidate("S1", "C-406", 3, extended, atlas23, {
  step: "extraTiles",
  from: "C-401",
});
const filledHills = platformCandidate("S4", "C-405", 2, filled, atlas23, {
  step: "fill",
  from: "C-404",
});
const baseView: PlatformReviewView = {
  mode: "single",
  ground: "sample",
  extra: "split",
  selection: { tile: 14, place: 0 },
};

function PlatformScreen({
  set = hills,
  slots = slotsOf(),
  selected,
  view,
  status,
  rail,
}: {
  set?: PlatformSet;
  slots?: PlatformReviewModel["slots"];
  selected: string;
  view?: Partial<PlatformReviewView>;
  status?: ActionStatus<SetAction>;
  rail?: RailModel;
}) {
  const [current, setCurrent] = useState({ ...baseView, ...view });
  const [selectedId, setSelectedId] = useState(selected);
  return (
    <Area
      rail={
        rail ??
        railOf(
          "hills",
          hillsItem({ state: "review", count: 4 }, set.tiles.length)
        )
      }
    >
      <PlatformReview
        model={{ ...set, slots, selectedId }}
        view={current}
        status={status}
        onView={setCurrent}
        onSelect={setSelectedId}
        onAction={staticAction}
      />
    </Area>
  );
}

function TextureScreen({
  model = grassReview,
  view,
}: {
  model?: TextureReviewModel;
  view: Partial<TextureReviewView>;
}) {
  const [current, setCurrent] = useState<TextureReviewView>({
    mode: "single",
    layout: "three",
    outline: true,
    ...view,
  });
  const [selectedId, setSelectedId] = useState(model.selectedId);
  return (
    <Area rail={railOf("grass")}>
      <TextureReview
        model={{ ...model, selectedId }}
        view={current}
        onView={setCurrent}
        onSelect={setSelectedId}
        onAction={staticAction}
      />
    </Area>
  );
}

const madeSlot = (slot: string, label: string) =>
  ({
    slot,
    state: "ready",
    id: label,
    label,
    picture: { kind: "ground", atlas: atlas23, layout: hills.sample },
  }) as const;
const making: ProgressModel = {
  name: "Forest hills",
  kind: "platform",
  slots: [
    madeSlot("S1", "C-401"),
    madeSlot("S2", "C-402"),
    { slot: "S3", state: "drawing", startedAt: "14:06" },
    { slot: "S4", state: "waiting", after: "S3" },
  ],
  selectedId: "C-401",
  facts: [
    { label: "Build", value: "Hills and caves" },
    { label: "Tiles", value: "23, 64 × 64" },
    { label: "Surface", value: "Short mossy grass" },
    { label: "Inside", value: "Brown soil" },
  ],
};

function MakingScreen({ model = making }: { model?: ProgressModel }) {
  const [selectedId, setSelectedId] = useState(model.selectedId);
  const ready = model.slots.filter((slot) => slot.state === "ready").length;
  const working = model.slots.some(
    (slot) => slot.state === "drawing" || slot.state === "waiting"
  );
  let status: RailItem["status"] = { state: "failed" };
  if (working) {
    status = { state: "making", ready, total: model.slots.length };
  } else if (ready > 0) {
    status = { state: "review", count: ready };
  }
  return (
    <Area rail={railOf("hills", hillsItem(status))}>
      <ProgressScreen
        model={{ ...model, selectedId }}
        onSelect={setSelectedId}
        onReview={staticAction}
        onStop={staticAction}
      />
    </Area>
  );
}

function ApprovedScreen() {
  return (
    <Area rail={railOf("hills", hillsItem({ state: "approved" }))}>
      <ApprovedTileset
        model={{
          ...hills,
          revision: "R1",
          from: "C-401",
          file: "forest-hills.png",
          atlas: atlas23,
          check: passes,
          additions: ["thin", "extra"],
        }}
        godot="Not sent yet"
        onAction={staticAction}
      />
    </Area>
  );
}

const openTab = async (root: HTMLElement) => {
  await click(root, '[role="tab"]', /^Tilesets/u);
};
const state = (
  group: string,
  id: string,
  label: string,
  screen: ReactNode,
  options: {
    review?: number;
    play?: (root: HTMLElement) => Promise<void>;
  } = {}
): StateDef => ({
  id,
  label,
  group,
  render: () => (
    <Shell stateId={id} review={options.review ?? 4}>
      {screen}
    </Shell>
  ),
  play: async (root) => {
    await openTab(root);
    await options.play?.(root);
  },
});

const live = (id: string, label: string, sets: LiveSets): StateDef => ({
  id,
  label,
  group: "Real tab, fake core",
  render: () => <LiveTilesets stateId={id} sets={sets} />,
  play: async (root) => {
    pretendOnline();
    await openTab(root);
    if (sets.tilesets.length > 0) {
      await click(root, ".tilesets-rail button", /Forest hills/u);
    }
  },
});

const openTerrain = async (root: HTMLElement) => {
  await click(root, ".tilesets-kinds button", /^Terrain/u);
};
const terrain = (
  group: string,
  id: string,
  label: string,
  sets: LiveSets,
  play: (root: HTMLElement) => Promise<void> = openTerrain
): StateDef => ({
  id,
  label,
  group,
  render: () => <LiveTilesets stateId={id} sets={sets} />,
  play: async (root) => {
    await openTab(root);
    await play(root);
  },
});

const thinDraft: TilesetDraft = {
  ...newHills,
  platform: { ...newHills.platform, build: "thin" },
};
const textureDraft: TilesetDraft = { ...newHills, kind: "texture" };
const emptyDraft: TilesetDraft = {
  ...newHills,
  platform: { ...newHills.platform, surface: "" },
};
const longName =
  "Ancient mossy forest hills with hanging roots, broken pillars and old stone paths";

const paper = "Paper screens";
const form = "New tileset";
const list = "List";
const progress = "In progress";
const platform = "Platform review";
const texture = "Texture review";
const grassWith = (
  fields: Partial<TextureReviewModel>
): TextureReviewModel => ({
  ...grassReview,
  ...fields,
});

export const tilesetsScene: Scene = {
  id: "tilesets",
  title: "Tilesets",
  width: 1440,
  height: 900,
  states: [
    state(
      paper,
      "platform-form",
      "Generate platform",
      <FormScreen initial={newHills} />
    ),
    state(
      paper,
      "platform-form-tiles",
      "All 23 tiles",
      <FormScreen initial={newHills} view="tiles" />
    ),
    state(
      paper,
      "platform-form-thin",
      "With thin pieces",
      <FormScreen initial={thinDraft} />
    ),
    state(
      paper,
      "texture-form",
      "Seamless texture",
      <FormScreen initial={textureDraft} />
    ),
    state(paper, "making", "In progress", <MakingScreen />, { review: 6 }),
    state(
      paper,
      "set-check",
      "Set check",
      <PlatformScreen selected="C-401" />,
      { review: 8 }
    ),
    state(
      paper,
      "extra-tiles",
      "Extra tiles",
      <PlatformScreen slots={slotsOf(extraHills)} selected="C-406" />,
      { review: 8 }
    ),
    state(
      paper,
      "missing-tile",
      "Missing tile",
      <PlatformScreen selected="C-404" />,
      {
        review: 8,
      }
    ),
    state(
      paper,
      "missing-tile-filled",
      "Missing tile filled",
      <PlatformScreen
        slots={slotsOf(undefined, filledHills)}
        selected="C-405"
      />,
      { review: 8 }
    ),
    state(paper, "approved", "Approved set", <ApprovedScreen />),
    state(
      paper,
      "texture-seams",
      "Seams, 3 × 3",
      <TextureScreen view={{ layout: "three" }} />
    ),
    state(
      paper,
      "texture-fill",
      "Fill",
      <TextureScreen view={{ layout: "fill" }} />
    ),
    terrain(
      paper,
      "terrain-form",
      "Terrain, two textures",
      terrainSets(),
      async (root) => {
        await openTerrain(root);
        await painted(root, ".terrain-new-area canvas");
      }
    ),
    terrain(
      paper,
      "terrain-misfit",
      "Terrain, sources don't fit",
      misfitSets(),
      async (root) => {
        await openTerrain(root);
        const [, below] = root.querySelectorAll<HTMLElement>(
          ".terrain-new-select"
        );
        await pick(below, /^Cobblestone/u);
        below?.blur();
      }
    ),

    live("first-open", "First open", { jobs: [], tilesets: [], looks: {} }),
    live("live-making", "Generating", makingSets()),
    live("live-set-check", "Set check", reviewSets()),
    live(
      "live-missing-tile",
      "Missing tile",
      reviewSets({
        missing: [{ tile: 14, sources: [16, 16, 1, 1] }],
        joins: null,
      })
    ),
    live("live-approved", "Approved set", approvedSets()),
    live("live-unreadable", "Unreadable sheet", reviewSets("SHEET_UNREADABLE")),

    terrain(
      form,
      "terrain-tiles",
      "Terrain, 32 tiles",
      terrainSets(),
      async (root) => {
        await openTerrain(root);
        await click(root, ".tilesets-segments button", "32 tiles");
      }
    ),
    terrain(
      form,
      "terrain-drawing",
      "Terrain, drawing the preview",
      terrainSets("waiting")
    ),
    terrain(
      form,
      "terrain-source-changed",
      "Terrain, a source changed",
      terrainSets("changed")
    ),
    terrain(
      form,
      "terrain-no-textures",
      "Terrain, no approved texture",
      terrainSets("ready", "none")
    ),
    terrain(
      form,
      "terrain-unread",
      "Terrain, textures not read",
      terrainSets("ready", "failed")
    ),
    state(
      form,
      "missing-words",
      "Surface not described",
      <FormScreen initial={emptyDraft} />
    ),
    state(
      form,
      "custom-size-wrong",
      "Custom size out of range",
      <FormScreen
        initial={{
          ...newHills,
          output: { ...newHills.output, tileSize: "custom", customSize: "300" },
        }}
      />
    ),
    state(
      form,
      "offline",
      "Offline",
      <FormScreen
        initial={newHills}
        submit={{
          state: "blocked",
          reason: "You are offline. Generate needs a connection.",
        }}
      />
    ),
    state(
      form,
      "not-connected",
      "AI not connected",
      <FormScreen
        initial={newHills}
        submit={{
          state: "blocked",
          reason: "Codex is not connected. Your draft stays here.",
          openConnection: staticAction,
        }}
      />
    ),
    state(
      form,
      "sending",
      "Starting",
      <FormScreen initial={newHills} submit={{ state: "sending" }} />
    ),
    state(
      form,
      "send-failed",
      "Could not start",
      <FormScreen
        initial={newHills}
        error="The requests could not start. Nothing was sent. Try again."
      />
    ),
    state(
      form,
      "whats-sent",
      "What's sent",
      <FormScreen initial={newHills} />,
      {
        play: async (root) => {
          await click(root, ".tilesets-sent");
        },
      }
    ),
    state(
      form,
      "thin-tiles",
      "All 47 tiles",
      <FormScreen initial={thinDraft} view="tiles" />
    ),

    state(
      list,
      "list-loading",
      "Loading",
      <FormScreen initial={newHills} rail={{ state: "loading" }} />
    ),
    state(
      list,
      "list-failed",
      "Could not be read",
      <FormScreen
        initial={newHills}
        rail={{ state: "failed", onRetry: staticAction }}
      />
    ),
    state(
      list,
      "list-long",
      "Long names, scrolling",
      <PlatformScreen
        set={{ ...hills, name: longName }}
        selected="C-401"
        rail={{
          state: "ready",
          selectedId: "item-1",
          items: Array.from({ length: 14 }, (_, index) => ({
            ...hillsItem(),
            id: `item-${index}`,
            name: index % 2 === 0 ? `Forest hills ${index + 1}` : longName,
          })),
        }}
      />
    ),

    state(
      progress,
      "making-failed-slots",
      "Failed and stopped slots",
      <MakingScreen
        model={{
          ...making,
          slots: [
            madeSlot("S1", "C-401"),
            {
              slot: "S2",
              state: "failed",
              reason: "Codex returned no picture.",
              retry: { handleRetry: staticAction },
            },
            { slot: "S3", state: "stopped" },
            { slot: "S4", state: "stopped" },
          ],
        }}
      />
    ),
    state(
      progress,
      "making-none",
      "Nothing was made",
      <MakingScreen
        model={{
          ...making,
          selectedId: undefined,
          slots: ["S1", "S2"].map((slot) => ({
            slot,
            state: "failed",
            reason: "The usage limit was reached.",
            retry: { handleRetry: staticAction },
          })),
        }}
      />
    ),

    state(
      platform,
      "joins-break",
      "Joins break",
      <PlatformScreen
        selected="C-403"
        view={{ selection: { tile: 18, place: 0 } }}
      />,
      { review: 8 }
    ),
    state(
      platform,
      "compare",
      "Compare",
      <PlatformScreen selected="C-401" view={{ mode: "compare" }} />,
      { review: 8 }
    ),
    state(
      platform,
      "shuffled",
      "Shuffled",
      <PlatformScreen selected="C-401" view={{ ground: "shuffled" }} />,
      { review: 8 }
    ),
    state(
      platform,
      "set-check-47",
      "47 tiles",
      <PlatformScreen
        set={thinHills}
        selected="C-401"
        slots={[
          platformCandidate("S1", "C-401", 3, { ...passes }, atlas47),
          platformCandidate("S2", "C-402", 24, { ...passes }, atlas47),
          { slot: "S3", state: "failed", reason: "Codex returned no picture." },
          { slot: "S4", state: "drawing", startedAt: "14:06" },
        ]}
      />
    ),
    state(
      platform,
      "extra-after",
      "Extra tiles, after",
      <PlatformScreen
        slots={slotsOf(extraHills)}
        selected="C-406"
        view={{ extra: "after" }}
      />
    ),
    state(
      platform,
      "missing-ai-offline",
      "Missing tile, AI offline",
      <PlatformScreen
        selected="C-404"
        status={{ aiUnavailable: "You are offline. Filling still works." }}
      />
    ),
    state(
      platform,
      "approve-failed",
      "Approve failed",
      <PlatformScreen
        selected="C-401"
        status={{ error: "The set could not be saved. Nothing was changed." }}
      />
    ),
    state(
      platform,
      "approving",
      "Approving",
      <PlatformScreen selected="C-401" status={{ pending: "approve" }} />
    ),

    state(
      texture,
      "texture-one",
      "1 tile",
      <TextureScreen view={{ layout: "one" }} />
    ),
    state(
      texture,
      "texture-no-outline",
      "Outline off",
      <TextureScreen view={{ layout: "fill", outline: false }} />
    ),
    state(
      texture,
      "texture-compare",
      "Compare",
      <TextureScreen view={{ mode: "compare", layout: "fill" }} />
    ),
    state(
      texture,
      "texture-sideways",
      "Sideways only",
      <TextureScreen
        view={{ layout: "three" }}
        model={grassWith({
          repeats: "sideways",
          slots: grassReview.slots.map((slot) =>
            slot.state === "ready"
              ? {
                  ...slot,
                  terrainEligible: false,
                  seams: { leftToRight: { source: 64, prepared: 0 } },
                }
              : slot
          ),
        })}
      />
    ),
    state(
      texture,
      "texture-seam-left",
      "Seam still shows",
      <TextureScreen
        view={{ layout: "three" }}
        model={grassWith({
          slots: grassReview.slots.map((slot) =>
            slot.state === "ready"
              ? {
                  ...slot,
                  prepared: slot.source,
                  terrainEligible: false,
                  seams: {
                    leftToRight: { source: 64, prepared: 12 },
                    topToBottom: { source: 64, prepared: 0 },
                  },
                }
              : slot
          ),
        })}
      />
    ),
  ],
};
