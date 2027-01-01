// Throwaway state workbench: the Tilesets tab as the app mounts it, on a fake
// core. Nothing here hands a screen its model.
import type {
  GenerationJob,
  Project,
  Tileset,
  TilesetContent,
  TilesetInspection,
} from "@gameartcraft/contracts";
import { useMemo } from "react";

import { ProjectCreation } from "../../projects/ui/project-creation";
import type { TileAtlas } from "../../tilesets/ui/tileset-models";
import { TilesetsWorkspace } from "../../tilesets/ui/tilesets-workspace";
import {
  candidate,
  diagnosisBase,
  done,
  id,
  job,
  project,
  remember,
  running,
  waiting,
} from "../fixtures";
import { fail, mockCore, pending } from "../mock-core";
import type { Handlers } from "../mock-core";
import { staticAction } from "../play";
import { atlas23 } from "./tilesets-data";

type Detail = Extract<TilesetInspection["detail"], { kind: "platform" }>;
type Look = Partial<Detail["check"]> | "SHEET_UNREADABLE";

export interface LiveSets {
  jobs: GenerationJob[];
  tilesets: Tileset[];
  looks: Record<string, Look>;
  records?: Project["generationRecords"];
  /** Answers that stand in for the ones below. */
  handlers?: Handlers;
}

const nothingAside: ReadonlySet<string> = new Set();
const tileSize = 64;
const columns = 8;
const content = {
  kind: "platform",
  surface: "Short mossy grass",
  inside: "Brown soil",
  set: 23,
} as const satisfies TilesetContent;

/** The core saves the tiles side by side; the Paper picture has gaps. */
async function savedAtlas(
  { src, pitch, columns: drawn }: TileAtlas,
  edge = tileSize,
  packedColumns = columns
) {
  const image = new Image();
  image.src = src;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = packedColumns * edge;
  canvas.height = Math.ceil(content.set / packedColumns) * edge;
  const context = canvas.getContext("2d");
  if (context) {
    context.imageSmoothingEnabled = false;
  }
  for (let cell = 0; cell < content.set; cell += 1) {
    context?.drawImage(
      image,
      (cell % drawn) * pitch,
      Math.floor(cell / drawn) * pitch,
      tileSize,
      tileSize,
      (cell % packedColumns) * edge,
      Math.floor(cell / packedColumns) * edge,
      edge,
      edge
    );
  }
  return canvas.toDataURL("image/png");
}

const tilesetJob = (slots: GenerationJob["slots"]) => {
  const made = job("Surface: Short mossy grass\nInside: Brown soil", slots, {
    size: tileSize,
  });
  return {
    ...made,
    request: {
      ...made.request,
      tileset: { name: "Forest hills", content },
    },
  };
};

function savedSet({ id: jobId, slots }: GenerationJob): Tileset {
  return {
    id: jobId,
    name: "Forest hills",
    content,
    tileSize,
    artType: "pixelArt",
    candidates: slots.flatMap(({ id: slotId, ordinal, attempts }) => {
      const answer = attempts.at(-1)?.candidate;
      return answer === null || answer === undefined
        ? []
        : [
            {
              resultId: answer.resultId,
              slotId,
              ordinal,
              madeBy: "ai" as const,
              createdAt: "2026-12-28T10:00:00Z",
            },
          ];
    }),
    revisions: [],
  };
}

function liveSets(slots: GenerationJob["slots"], look?: Look): LiveSets {
  const made = tilesetJob(slots);
  const saved = savedSet(made);
  const first = saved.candidates[0]?.resultId;
  return {
    jobs: remember([made]),
    tilesets: [saved],
    looks: first === undefined || look === undefined ? {} : { [first]: look },
  };
}

export const makingSets = () =>
  liveSets([done(1), done(2), running(3), waiting(4)]);
export const reviewSets = (look?: Look) => liveSets([done(1), done(2)], look);

export function approvedSets(): LiveSets {
  const { jobs, tilesets, looks } = reviewSets();
  const answer = jobs[0]?.slots[0]?.attempts[0]?.candidate ?? candidate();
  const result = {
    ...candidate(),
    sourceId: answer.sourceId,
    imagePath: "assets/tilesets/forest-hills/forest-hills-r1.png",
  };
  const revision = {
    assetId: id("a"),
    revisionId: id("v"),
    sourceId: result.sourceId,
    sha256: result.sha256,
  };
  return {
    jobs,
    looks,
    records: [
      {
        resultId: result.resultId,
        sourceId: result.sourceId,
        imagePath: result.imagePath,
        recordPath: result.recordPath,
        approvedCandidateResultId: answer.resultId,
        approvedRevision: revision,
      },
    ],
    tilesets: tilesets.map((saved) => ({
      ...saved,
      candidates: [],
      revisions: [
        {
          number: 1,
          name: saved.name,
          candidateResultId: answer.resultId,
          result,
          revision,
        },
      ],
    })),
  };
}

/** The capture run has no network, which would turn every request off. */
export function pretendOnline() {
  Object.defineProperty(navigator, "onLine", {
    configurable: true,
    value: true,
  });
  window.dispatchEvent(new Event("online"));
}

export function LiveTilesets({
  stateId,
  sets,
}: {
  stateId: string;
  sets: LiveSets;
}) {
  const core = useMemo(
    () =>
      mockCore(
        {
          "projects.current": () => ({
            ...project,
            generationRecords: sets.records ?? [],
          }),
          "jobs.list": () => sets.jobs,
          "jobs.journal": () => ({ state: "available", damagedJobIds: [] }),
          "jobs.usageLimit": () => ({ state: "available" }),
          "styles.getStyleProfile": () => null,
          "styles.listPalettes": () => ({ palettes: [], damaged: [] }),
          "tilesets.list": () => sets.tilesets,
          "tilesets.cover": async () => ({
            tiles: content.set,
            faultTiles: 0,
            image: await savedAtlas(atlas23, 16, 12),
          }),
          "tilesets.inspect": async ({ resultId }: { resultId: string }) => {
            const look = sets.looks[resultId];
            if (look === "SHEET_UNREADABLE") {
              return fail(look)();
            }
            const inspection: TilesetInspection = {
              resultId,
              sha256: "b".repeat(64),
              width: columns * tileSize,
              height: 3 * tileSize,
              tileSize,
              image: await savedAtlas(atlas23),
              source: null,
              detail: {
                kind: "platform",
                set: content.set,
                atlas: { columns, rows: 3 },
                extras: { flatTop: 0, solid: 0 },
                filled: [],
                check: {
                  missing: [],
                  blockedSides: [],
                  joins: { total: 144, breaks: [] },
                  ...look,
                },
              },
            };
            return inspection;
          },
          ...sets.handlers,
        },
        stateId
      ),
    [stateId, sets]
  );
  return (
    <main className="app-root">
      <ProjectCreation
        projects={core.projects}
        jobs={core.jobs}
        chooseFolder={async () => await pending()}
        codexStatus={{ label: "Connected", tone: "success" }}
        version={{ appVersion: "0.2.0", coreVersion: "0.2.0" }}
        renderConnection={() => null}
        renderWorkspace={(
          open,
          view,
          _library,
          _navigate,
          openConnection,
          _job,
          request
        ) => (
          <div hidden={view !== "tilesets"} className="tilesets-surface">
            <TilesetsWorkspace
              orpc={core}
              project={open}
              active={view === "tilesets"}
              diagnosis={diagnosisBase}
              request={request}
              setAside={nothingAside}
              changeSetAside={staticAction}
              openConnection={openConnection}
              renderEditor={() => null}
              renderGodot={() => null}
              deliverPicture={staticAction}
            />
          </div>
        )}
      />
    </main>
  );
}
