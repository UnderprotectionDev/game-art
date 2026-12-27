import type { GodotTargetInspection } from "@gameartcraft/contracts";

import {
  checkedFolder,
  savedTarget,
  targetProject,
  targetRefusals,
} from "../../../../../tests/godot-target-fake";
import { GodotTargetScreen } from "../../exports/ui/godot/godot-target-screen";
import { GodotTargetStatus } from "../../exports/ui/godot/godot-target-status";
import { ProjectCreation } from "../../projects/ui/project-creation";
import { fail, mockCore, pending } from "../mock-core";
import { click, staticAction } from "../play";
import type { Scene, StateDef } from "../workbench";

function state(
  id: string,
  label: string,
  options: {
    inspection?: GodotTargetInspection;
    cancelled?: boolean;
    checking?: boolean;
    saveFailed?: boolean;
    saved?: boolean;
  } = {}
): StateDef {
  const {
    inspection,
    cancelled = false,
    checking = false,
    saveFailed = false,
    saved = false,
  } = options;
  const core = mockCore(
    {
      "projects.current": () => targetProject,
      "jobs.list": () => [],
      "exports.godotTarget": () =>
        inspection?.problem === null && inspection.tested
          ? savedTarget
          : { status: "unset" },
      "exports.inspectGodotTarget": async () =>
        checking ? await pending() : (inspection ?? checkedFolder),
      "exports.saveGodotTarget": saveFailed
        ? fail("TARGET_NOT_SAVED")
        : () => savedTarget,
    },
    `godot-target-${id}`
  );
  return {
    id,
    label,
    group: "13.1 Godot target",
    render: () => (
      <main className="app-root">
        <ProjectCreation
          projects={core.projects}
          jobs={core.jobs}
          chooseFolder={async () => await Promise.resolve(null)}
          codexStatus={{ label: "Connected", tone: "success" }}
          godotStatus={
            <GodotTargetStatus
              exports={core.exports}
              projectId={targetProject.id}
            />
          }
          version={{ appVersion: "0.1.0", coreVersion: "0.1.0" }}
          renderWorkspace={() => (
            <div className="workspace-surfaces">
              <div className="library-surface">
                <GodotTargetScreen
                  exports={core.exports}
                  project={targetProject}
                  trail={[targetProject.name, "Godot project"]}
                  onLeave={staticAction}
                  onReady={staticAction}
                  chooseGodotRoot={async () =>
                    await Promise.resolve(
                      cancelled
                        ? null
                        : (inspection?.root ?? checkedFolder.root)
                    )
                  }
                  saved={saved}
                />
              </div>
            </div>
          )}
        />
      </main>
    ),
    play: async (root) => {
      if (
        !saved &&
        (inspection !== undefined || cancelled || checking || saveFailed)
      ) {
        await click(root, "button", "Choose folder…");
      }
      if (saveFailed) {
        await click(root, "button", "Use this project");
      }
    },
  };
}

export const godotTargetScene: Scene = {
  id: "godot-target",
  title: "Godot target",
  width: 1440,
  height: 900,
  states: [
    state("choose-root", "Choose the project root"),
    state("picker-cancelled", "Picker cancelled", { cancelled: true }),
    state("fixed-folder", "Fixed delivery folder", {
      inspection: checkedFolder,
    }),
    state("invalid-root", "Godot project found one level down", {
      inspection: targetRefusals["invalid-root"],
    }),
    state("unsupported", "Unsupported Godot version", {
      inspection: targetRefusals.unsupported,
    }),
    state("not-writable", "Folder is read only", {
      inspection: targetRefusals["not-writable"],
    }),
    state("no-project", "No project.godot", {
      inspection: { ...targetRefusals["invalid-root"], inside: null },
    }),
    state("missing", "Saved folder unavailable", {
      saved: true,
      inspection: {
        ...checkedFolder,
        problem: "GODOT_ROOT_MISSING",
        checks: {
          project: "unchecked",
          access: "unchecked",
          folder: "unchecked",
          version: "unchecked",
        },
        entries: [],
      },
    }),
    state("inside-project", "Inside GameArtCraft", {
      inspection: {
        ...checkedFolder,
        root: targetProject.folder,
        problem: "GODOT_ROOT_INSIDE_PROJECT",
        checks: {
          project: "unchecked",
          access: "unchecked",
          folder: "unchecked",
          version: "unchecked",
        },
        entries: [],
      },
    }),
    state("folder-conflict", "Delivery folder conflict", {
      inspection: {
        ...checkedFolder,
        problem: "DELIVERY_FOLDER_CONFLICT",
        checks: { ...checkedFolder.checks, folder: "fail" },
      },
    }),
    state("ignored", "Delivery folder has .gdignore", {
      inspection: {
        ...checkedFolder,
        problem: "DELIVERY_FOLDER_IGNORED",
        checks: { ...checkedFolder.checks, folder: "fail" },
      },
    }),
    state("untested", "Godot version is usable and untested", {
      inspection: {
        ...checkedFolder,
        tested: false,
        godotVersion: "4.9",
      },
    }),
    state("save-failed", "Choice could not be saved", { saveFailed: true }),
    state("checking", "Inspection in progress", { checking: true }),
  ],
};
