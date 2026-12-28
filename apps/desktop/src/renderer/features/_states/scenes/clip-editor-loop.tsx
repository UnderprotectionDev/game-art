// Throwaway state workbench: Loop mode and Compare loops on Paper's Walk clip.
import type { ClipAction, ClipTarget } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";
import { useMemo } from "react";

import { clipIds, paperEdit } from "../../../../../tests/clip-editor-fake";
import type {
  FakeClip,
  FakeClipOptions,
} from "../../../../../tests/clip-editor-fake";
import {
  candidateClips,
  candidateTarget,
  clipsById,
  compareIds,
  compareTargets,
  notedClip,
} from "../../../../../tests/clip-editor-loop-fake";
import { CompareLoops } from "../../animations/ui/clip-editor/compare-loops";
import { ProjectCreation } from "../../projects/ui/project-creation";
import { project } from "../fixtures";
import frame1 from "../images/clip/1.png?inline";
import frame2 from "../images/clip/2.png?inline";
import frame3 from "../images/clip/3.png?inline";
import frame4 from "../images/clip/4.png?inline";
import frame5 from "../images/clip/5.png?inline";
import frame6 from "../images/clip/6.png?inline";
import frame7 from "../images/clip/7.png?inline";
import frame8 from "../images/clip/8.png?inline";
import { mockCore, pending } from "../mock-core";
import type { Handlers } from "../mock-core";
import { click, find, staticAction, tick } from "../play";
import type { Scene, StateDef } from "../workbench";
import { ClipScene, clipRecords, sceneClip } from "./clip-editor";

const art = [frame1, frame2, frame3, frame4, frame5, frame6, frame7, frame8];

function CompareScene({
  id,
  handlers,
  targets,
}: {
  id: string;
  handlers: Handlers;
  targets: readonly ClipTarget[];
}) {
  const core = useMemo(
    () =>
      mockCore(
        {
          "projects.current": () => project,
          "jobs.list": () => [],
          "jobs.usageLimit": () => ({ state: "available" }),
          "library.list": () => [],
          ...handlers,
        },
        id
      ),
    [handlers, id]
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
        renderWorkspace={() => (
          <div className="workspace-surfaces">
            <div className="library-surface">
              <CompareLoops
                clips={core.clips}
                projectId={project.id}
                records={clipRecords}
                targets={targets}
                onBack={staticAction}
                onEdit={staticAction}
              />
            </div>
          </div>
        )}
      />
    </main>
  );
}

const loopMode = (
  id: string,
  label: string,
  steps: readonly ClipAction[],
  options: Partial<FakeClipOptions> = {},
  play?: StateDef["play"]
): StateDef => {
  let made: { clip: FakeClip; handlers: Handlers } | undefined;
  return {
    id,
    label,
    group: "12.2 Loop mode",
    render: () => {
      if (made === undefined) {
        const clip = sceneClip(steps, options);
        const noted = notedClip(clip, undefined, "intended");
        made = {
          clip,
          handlers: { "clips.open": noted.open, "clips.edit": noted.edit },
        };
      }
      return <ClipScene id={id} {...made} />;
    },
    play: async (root) => {
      await click(root, "button", "Loop");
      await play?.(root);
    },
  };
};

const compare = (
  id: string,
  label: string,
  play?: StateDef["play"],
  targets: readonly ClipTarget[] = compareTargets,
  change?: (handlers: Handlers, clips: ReturnType<typeof clipsById>) => Handlers
): StateDef => {
  let handlers: Handlers | undefined;
  return {
    id,
    label,
    group: "12.2 Compare loops",
    render: () => {
      if (handlers === undefined) {
        const clips = clipsById(
          candidateClips(art, { jump: "stutter", hold: "intended" })
        );
        handlers = { "clips.open": clips.open, "clips.edit": clips.edit };
        handlers = change?.(handlers, clips) ?? handlers;
      }
      return <CompareScene id={id} handlers={handlers} targets={targets} />;
    },
    play,
  };
};

async function chooseRow(root: HTMLElement, index: number) {
  await find(root, '[role="radio"]');
  await tick(200);
  root.querySelectorAll<HTMLElement>('[role="radio"]')[index]?.click();
  await tick(120);
}

const unreadable = (
  handlers: Handlers,
  clips: ReturnType<typeof clipsById>
): Handlers => ({
  ...handlers,
  "clips.open": (input: { target: ClipTarget }) => {
    if (
      input.target.kind === "candidate" &&
      input.target.resultId === compareIds.even
    ) {
      throw new ORPCError("CLIP_UNAVAILABLE");
    }
    return clips.open(input);
  },
});

const otherJob = "a2112110-2222-4222-8222-222222222222";
const thirdJob = "a2122120-2222-4222-8222-222222222222";

export const clipEditorLoopScene: Scene = {
  id: "clip-editor-loop",
  title: "Clip editor · Loop",
  width: 1440,
  height: 900,
  states: [
    compare("candidates", "12.2-a Three candidates", async (root) => {
      await chooseRow(root, 1);
    }),
    compare("jump-hold", "12.2-b Jump and pause", async (root) => {
      await chooseRow(root, 1);
      await click(root, "button.loop-thumb");
    }),
    loopMode("edit-vs-r1", "12.2-c Working edit and R1", paperEdit),
    compare("no-choice", "No choice yet"),
    compare("several-jobs", "Candidates from three Jobs", undefined, [
      candidateTarget(compareIds.jump),
      candidateTarget(compareIds.hold, otherJob),
      candidateTarget(compareIds.even, thirdJob),
    ]),
    compare("two", "Two candidates", undefined, compareTargets.slice(0, 2)),
    compare(
      "one-unreadable",
      "One candidate can't be read",
      async (root) => {
        await chooseRow(root, 0);
      },
      compareTargets,
      unreadable
    ),
    compare("opening", "Opening", undefined, compareTargets, (handlers) => ({
      ...handlers,
      "clips.open": async () => await pending(),
    })),
    loopMode("candidate", "Before the first approval", paperEdit, {
      target: candidateTarget(clipIds.resultId),
      approved: false,
    }),
    loopMode("unchanged", "R1 without changes", []),
    loopMode("once", "Plays once", [
      ...paperEdit,
      { type: "setPlays", plays: "once" },
    ]),
    loopMode(
      "single",
      "One frame left",
      [2, 3, 4, 5, 6, 7, 8].map((frame) => ({
        type: "setHidden",
        frame,
        hidden: true,
      }))
    ),
    loopMode("whole", "Whole loop", paperEdit, {}, async (root) => {
      await click(root, "button", "Whole loop");
    }),
  ],
};
