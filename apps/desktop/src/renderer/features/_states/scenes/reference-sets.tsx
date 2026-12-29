// Throwaway state workbench: a Reference Set in the Library, on a fake core.
import type {
  Candidate,
  Gallery,
  PickedReference,
  ReferenceSet,
  ReferenceSetItem,
  SaveReferenceSetInput,
} from "@gameartcraft/contracts";
import { useMemo } from "react";

import { PngImport } from "../../candidates/ui/png-import";
import { ProjectCreation } from "../../projects/ui/project-creation";
import { attempt, id, job, project, remember, slot } from "../fixtures";
import thrust from "../images/references/knight-thrust.png?inline";
import knight from "../images/references/knight.png?inline";
import ranger from "../images/references/ranger.png?inline";
import spirit from "../images/references/spirit.png?inline";
import { fail, mockCore, pending } from "../mock-core";
import type { Handlers } from "../mock-core";
import { click, find, staticAction, tick, type } from "../play";
import type { Scene, StateDef } from "../workbench";
import { pretendOnline } from "./tilesets-live";

const pictures = new Map<string, string>();

function result(src: string): Candidate {
  const resultId = id("c");
  pictures.set(resultId, src);
  return {
    resultId,
    sourceId: id("s"),
    imagePath: `assets/${resultId}.png`,
    recordPath: `assets/${resultId}.generation.json`,
    sha256: resultId.replaceAll("-", "").padEnd(64, "a").slice(0, 64),
    width: 64,
    height: 64,
    hasAlpha: true,
  };
}

type Entry = Gallery["approved" | "previous"][number];

function record(assetName: string, src: string, assetId = id("a")) {
  const saved = result(src);
  return {
    resultId: saved.resultId,
    sourceId: saved.sourceId,
    imagePath: saved.imagePath,
    recordPath: saved.recordPath,
    assetName,
    approvedRevision: {
      assetId,
      revisionId: id("v"),
      sourceId: saved.sourceId,
      sha256: saved.sha256,
    },
    revisionResult: saved,
  };
}

const approved = (assetName: string, src: string) => ({
  ...record(assetName, src),
  activeRevision: true as const,
});

const knightAsset = approved("Knight", knight);
const thrustAsset = approved("Knight, thrust", thrust);
const rangerAsset = approved("Ranger", ranger);
const props = ["Lantern", "Rope bridge", "Crystal", "Mine cart"].map((name) =>
  approved(name, ranger)
);
const spiritResult = result(spirit);
const waiting = [spiritResult, result(ranger), result(thrust)];
const names = ["Forest spirit", "Hunter", "Knight, guard"];

const gallery: Gallery = {
  approved: [
    knightAsset,
    thrustAsset,
    rangerAsset,
    ...props,
    ...Array.from({ length: 24 }, (_, index) =>
      approved(`Forest prop ${index + 1}`, spirit)
    ),
  ],
  previous: [
    {
      ...record("Knight", knight, knightAsset.approvedRevision.assetId),
      activeRevision: false,
    },
  ],
  imports: [],
  candidates: waiting.map((saved, index) => ({
    result: saved,
    origin: "import" as const,
    fileName: `${names[index]}.png`,
    targetSize: null,
    artType: "pixelArt" as const,
  })),
};

function item(
  { resultId, sourceId, sha256, width, height }: Candidate,
  purpose: PickedReference["purpose"],
  revision: ReferenceSetItem["revision"] = null
): ReferenceSetItem {
  return {
    resultId,
    purpose,
    sourceId,
    sha256,
    width,
    height,
    revision,
    available: true,
  };
}

const assetItem = (entry: Entry, purpose: PickedReference["purpose"]) =>
  item(entry.revisionResult, purpose, entry.approvedRevision);

const cast: ReferenceSet = {
  id: id("r"),
  name: "Forest cast",
  items: [
    assetItem(knightAsset, "character"),
    assetItem(thrustAsset, "pose"),
    assetItem(rangerAsset, "style"),
    item(spiritResult, "style"),
  ],
};
const cave: ReferenceSet = {
  id: id("r"),
  name: "Cave props",
  items: props.map((entry) => assetItem(entry, "style")),
};

const reviewJob = remember([
  job("Forest spirit", [
    slot(1, "succeeded", [attempt({ art: "tree", terminal: "completed" })]),
  ]),
]);

function LiveSets({
  stateId,
  sets,
  damaged,
  handlers,
}: {
  stateId: string;
  sets: ReferenceSet[];
  damaged: string[];
  handlers?: Handlers;
}) {
  const core = useMemo(() => {
    const items = new Map(
      [...sets, cast, cave]
        .flatMap((set) => set.items)
        .map((entry) => [entry.resultId, entry])
    );
    return mockCore(
      {
        "projects.current": () => project,
        "jobs.list": () => reviewJob,
        "jobs.journal": () => ({ state: "available", damagedJobIds: [] }),
        "jobs.usageLimit": () => ({ state: "available" }),
        "library.catalogNeedsRebuild": () => false,
        "library.list": () => gallery,
        "library.preview": ({ resultId }: { resultId: string }) =>
          pictures.get(resultId),
        "references.listSets": () => ({ sets, damaged }),
        "references.saveSet": (input: SaveReferenceSetInput) => ({
          id: input.editingId ?? id("r"),
          name: input.name,
          items: input.items.flatMap(({ resultId, purpose }) => {
            const known = items.get(resultId);
            return known ? [{ ...known, purpose }] : [];
          }),
        }),
        "references.deleteSet": () => null,
        ...handlers,
      },
      stateId
    );
  }, [stateId, sets, damaged, handlers]);
  return (
    <main className="app-root">
      <ProjectCreation
        projects={core.projects}
        jobs={core.jobs}
        chooseFolder={async () => await pending()}
        codexStatus={{ label: "Connected", tone: "success" }}
        version={{ appVersion: "0.2.0", coreVersion: "0.2.0" }}
        renderConnection={() => null}
        renderWorkspace={(open, view, library) => (
          <div hidden={view !== "library"} className="library-surface">
            <PngImport
              library={library}
              assets={core.assets}
              catalog={core.library}
              jobs={core.jobs}
              references={core.references}
              active={view === "library"}
              project={open}
              projectId={open.id}
              choosePng={async () => await pending()}
              onUseReferenceSet={staticAction}
            />
          </div>
        )}
      />
    </main>
  );
}

async function pretendOnlineOnly() {
  pretendOnline();
  await tick(200);
}

const openSet =
  (set: ReferenceSet, picture?: Candidate) => async (root: HTMLElement) => {
    pretendOnline();
    await click(root, `#reference-set-${set.id}`);
    if (picture) {
      await click(root, `#reference-picture-${picture.resultId}`);
    }
    // The capture shows the screen at rest.
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  };
const openCast = openSet(cast, thrustAsset.revisionResult);

const state = (
  group: string,
  stateId: string,
  label: string,
  play: StateDef["play"],
  options: {
    sets?: ReferenceSet[];
    damaged?: string[];
    handlers?: Handlers;
  } = {}
): StateDef => {
  const { sets = [cast, cave], damaged = [], handlers } = options;
  return {
    id: stateId,
    label,
    group,
    render: () => (
      <LiveSets
        stateId={stateId}
        sets={sets}
        damaged={damaged}
        handlers={handlers}
      />
    ),
    play,
  };
};

const empty: ReferenceSet = { ...cast, items: [] };
const missing: ReferenceSet = {
  ...cast,
  items: cast.items.map((entry, index) => ({
    ...entry,
    available: index !== 1,
  })),
};

export const referenceSetsScene: Scene = {
  id: "reference-sets",
  title: "Reference Sets",
  width: 1440,
  height: 900,
  states: [
    state("Set", "filled", "Four images", openCast),
    state("Set", "empty", "Empty set", openSet(empty), {
      sets: [empty, cave],
    }),
    state("Set", "missing", "Image missing", openCast, {
      sets: [missing, cave],
    }),
    state("Set", "add-image", "Add image", async (root) => {
      await openCast(root);
      await click(root, '[data-import-trigger="reference-set"]');
      await find(document, '[data-slot="dialog-content"] img');
    }),
    state(
      "Set",
      "save-failed",
      "Project read-only",
      async (root) => {
        await openCast(root);
        await click(root, '.reference-set-inspector [role="radio"]');
        await find(root, '.reference-set-content [role="alert"]');
      },
      { handlers: { "references.saveSet": fail("WRITE_FAILED") } }
    ),
    state("Sidebar", "none", "No sets", pretendOnlineOnly, { sets: [] }),
    state("Sidebar", "new", "New set", async (root) => {
      pretendOnline();
      await click(root, '[aria-label="New Reference Set"]');
      await type(root, '[aria-label="New set name"]', "Boss ideas");
    }),
    state("Sidebar", "actions", "Set actions", async (root) => {
      await openCast(root);
      await click(root, '[aria-label="Actions for Forest cast"]');
      await find(document, '[role="menuitem"]');
    }),
    state("Sidebar", "delete", "Delete a set", async (root) => {
      await openCast(root);
      await click(root, '[aria-label="Actions for Forest cast"]');
      await click(document, '[role="menuitem"]', "Delete…");
    }),
    state("Sidebar", "damaged", "Damaged set file", openCast, {
      damaged: [id("r")],
    }),
    state("Sidebar", "unreadable", "Sets unreadable", pretendOnlineOnly, {
      handlers: { "references.listSets": fail("READ_FAILED") },
    }),
  ],
};
