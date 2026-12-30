// Throwaway state workbench: the clip editor on Paper's Walk clip, against a
// stateful fake core, inside the real project shell.
import type { ClipAction, ClipAsset, Project } from "@gameartcraft/contracts";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";

import {
  clipIds,
  paperClip,
  paperEdit,
} from "../../../../../tests/clip-editor-fake";
import type {
  FakeClip,
  FakeClipOptions,
} from "../../../../../tests/clip-editor-fake";
import type { CoreQueryUtils } from "../../../ipc/client";
import { ClipEditor } from "../../animations/ui/clip-editor/clip-editor";
import type {
  RenderGodot,
  SheetPage,
} from "../../animations/ui/clip-editor/clip-editor-env";
import { SavedClips } from "../../animations/ui/saved-clips";
import { ProjectCreation } from "../../projects/ui/project-creation";
import { candidate, project } from "../fixtures";
import frame1 from "../images/clip/1.png?inline";
import frame2 from "../images/clip/2.png?inline";
import frame3 from "../images/clip/3.png?inline";
import frame4 from "../images/clip/4.png?inline";
import frame5 from "../images/clip/5.png?inline";
import frame6 from "../images/clip/6.png?inline";
import frame7 from "../images/clip/7.png?inline";
import frame8 from "../images/clip/8.png?inline";
import { fail, mockCore, pending } from "../mock-core";
import type { Handlers } from "../mock-core";
import { click, find, staticAction, tick, type } from "../play";
import type { Scene, StateDef } from "../workbench";

export const clipArt = [
  frame1,
  frame2,
  frame3,
  frame4,
  frame5,
  frame6,
  frame7,
  frame8,
];

const warden = candidate();
export const clipRecords: Project["generationRecords"] = [
  {
    resultId: warden.resultId,
    sourceId: warden.sourceId,
    imagePath: warden.imagePath,
    recordPath: warden.recordPath,
    approvedRevision: {
      assetId: "a0100000-1111-4111-8111-111111111111",
      revisionId: clipIds.referenceRevisionId,
      sourceId: warden.sourceId,
      sha256: warden.sha256,
    },
    activeRevision: true,
    revisionResult: warden,
    assetName: "Warden",
  },
];

/** Answers what the project's shell asks for. */
export const shellHandlers: Handlers = {
  "projects.current": () => project,
  "jobs.list": () => [],
  "jobs.usageLimit": () => ({ state: "available" }),
  "library.list": () => [],
};

/** The project's shell around one surface of the Library tab. */
export function LibraryShell({
  core,
  online = true,
  children,
}: {
  core: CoreQueryUtils;
  online?: boolean;
  children: ReactNode;
}) {
  return (
    <main className="app-root">
      <ProjectCreation
        projects={core.projects}
        jobs={core.jobs}
        chooseFolder={async () => await pending()}
        codexStatus={{
          label: online ? "Connected" : "Offline",
          tone: "success",
        }}
        version={{ appVersion: "0.2.0", coreVersion: "0.2.0" }}
        renderConnection={() => null}
        renderWorkspace={() => (
          <div className="workspace-surfaces">
            <div className="library-surface">{children}</div>
          </div>
        )}
      />
    </main>
  );
}

const noGodot: RenderGodot = () => null;

export function ClipScene({
  id,
  clip,
  handlers,
  online = true,
  openSheet = false,
  renderGodot = noGodot,
}: {
  id: string;
  clip: FakeClip;
  handlers?: Handlers;
  online?: boolean;
  openSheet?: boolean;
  renderGodot?: RenderGodot;
}) {
  const [sheet, setSheet] = useState<SheetPage>(openSheet);
  const core = useMemo(
    () =>
      mockCore(
        {
          ...shellHandlers,
          "clips.open": clip.open,
          "clips.edit": clip.edit,
          "clips.approve": clip.approve,
          "clips.spriteSheet": clip.spriteSheet,
          ...handlers,
        },
        id
      ),
    [clip, handlers, id]
  );
  const { target } = clip.document();
  return (
    <LibraryShell core={core} online={online}>
      <ClipEditor
        clips={core.clips}
        projectId={project.id}
        records={clipRecords}
        target={target}
        from="Library"
        onBack={staticAction}
        onOpenTarget={staticAction}
        sheet={sheet}
        onSheet={setSheet}
        renderGodot={renderGodot}
      />
    </LibraryShell>
  );
}

const savedAsset = {
  assetId: clipIds.assetId,
  name: "Walk",
  origin: {
    jobId: clipIds.jobId,
    resultId: clipIds.resultId,
    referenceRevisionId: clipIds.referenceRevisionId,
  },
  separate: false,
  active: {
    revisionId: clipIds.revisionId,
    number: 1,
    frames: 8,
    lengthMs: 640,
  },
  edited: true,
  editUnreadable: false,
  approvedResultIds: [],
} satisfies ClipAsset;

function SavedClipsScene() {
  const core = useMemo(
    () =>
      mockCore(
        {
          "clips.list": () => ({
            clips: [
              savedAsset,
              {
                ...savedAsset,
                assetId: "b09b09b0-6666-4666-8666-666666666666",
                name: "Heavy walk",
                separate: true,
                edited: false,
                editUnreadable: false,
              },
            ],
            damaged: 1,
          }),
        },
        "saved-clips"
      ),
    []
  );
  return (
    <main className="app-root">
      <SavedClips
        clips={core.clips}
        projectId={project.id}
        records={[
          {
            resultId: clipIds.resultId,
            sourceId: clipIds.resultId,
            imagePath: "assets/walk/source.png",
            recordPath: "assets/walk/source.generation.json",
            clip: { jobId: clipIds.jobId, title: "Walk" },
          },
          {
            resultId: clipIds.jobId,
            sourceId: clipIds.jobId,
            imagePath: "assets/jump/source.png",
            recordPath: "assets/jump/source.generation.json",
            clip: { jobId: clipIds.jobId, title: "Jump" },
          },
        ]}
        review={staticAction}
        openClip={staticAction}
        openSheet={staticAction}
      />
    </main>
  );
}

export function sceneClip(
  steps: readonly ClipAction[] = paperEdit,
  options: Partial<FakeClipOptions> = {}
) {
  const clip = paperClip(options, clipArt);
  clip.prepare(...steps);
  return clip;
}

const frame = (id: number) => `[data-frame="${id}"]`;

const state = (
  id: string,
  label: string,
  make: () => { clip: FakeClip; handlers?: Handlers },
  play?: StateDef["play"]
): StateDef => {
  let made: ReturnType<typeof make> | undefined;
  return {
    id,
    label,
    group: "12.1 Timeline",
    render: () => {
      made ??= make();
      return <ClipScene id={id} clip={made.clip} handlers={made.handlers} />;
    },
    play,
  };
};

const candidateTarget = {
  target: {
    kind: "candidate",
    jobId: clipIds.jobId,
    resultId: clipIds.resultId,
  },
  approved: false,
} as const satisfies Partial<FakeClipOptions>;

export const clipEditorScene: Scene = {
  id: "clip-editor",
  title: "Clip editor",
  width: 1440,
  height: 900,
  states: [
    state(
      "reorder",
      "12.1-a Reorder (drag F7)",
      () => ({ clip: sceneClip() }),
      async (root) => {
        await click(root, frame(7));
      }
    ),
    state(
      "hidden",
      "12.1-b Hidden frame",
      () => ({ clip: sceneClip() }),
      async (root) => {
        await click(root, frame(5));
      }
    ),
    state("onion", "12.1-c Onion skin", () => ({ clip: sceneClip() })),
    state(
      "playing",
      "12.1-d Playing",
      () => ({ clip: sceneClip() }),
      async (root) => {
        await click(root, '[aria-label="Play"]');
      }
    ),
    state(
      "invalid",
      "12.1-e Invalid duration",
      () => ({ clip: sceneClip() }),
      async (root) => {
        await type(root, '[aria-label="F1 duration in ms"]', "0");
      }
    ),
    state(
      "exit",
      "12.3-f Leave without the last change",
      () => {
        const clip = sceneClip(paperEdit.slice(0, 2));
        clip.failWrites("DISK_FULL");
        clip.prepare(...paperEdit.slice(2));
        return { clip };
      },
      async (root) => {
        await click(root, '[title="Back to Library"]');
      }
    ),
    state(
      "delete",
      "Delete a frame",
      () => ({ clip: sceneClip() }),
      async (root) => {
        await click(root, frame(3));
        await click(root, "button", "Delete frame…");
      }
    ),
    {
      id: "saved-clips",
      label: "Saved clips in Jobs",
      group: "12.1 Timeline",
      render: () => <SavedClipsScene />,
    },
    state("candidate", "Before the first approval", () => ({
      clip: sceneClip([], candidateTarget),
    })),
    state("candidate-edited", "First edit of a generated clip", () => ({
      clip: sceneClip(paperEdit, candidateTarget),
    })),
    state("approved", "R1 approved, nothing changed", () => ({
      clip: sceneClip([]),
    })),
    state("loading", "Opening", () => ({
      clip: sceneClip(),
      handlers: { "clips.open": async () => await pending() },
    })),
    state("unreadable", "Clip can't be read", () => ({
      clip: sceneClip(),
      handlers: { "clips.open": fail("CLIP_UNAVAILABLE") },
    })),
    state(
      "refused",
      "An edit the core turned down",
      () => ({
        clip: sceneClip(),
        handlers: { "clips.edit": fail("EDIT_INVALID") },
      }),
      async (root) => {
        await find(root, frame(1));
        await click(root, "button", "Later →");
        await tick(200);
      }
    ),
  ],
};
