import type {
  GodotTarget,
  GodotTargetInspection,
  Project,
} from "@gameartcraft/contracts";

export const targetProject: Project = {
  id: "019b56f0-0000-4000-8000-0000000000a1",
  name: "Ormancı Platformer",
  folder: "~/Games/Ormanci/art",
  generationRecords: [],
};

export const checkedFolder: GodotTargetInspection = {
  root: "~/Games/Ormanci/game",
  gameName: "Ormanci",
  godotVersion: "4.5",
  tested: true,
  checks: { project: "pass", access: "pass", folder: "pass", version: "pass" },
  problem: null,
  deliveryFolder: "~/Games/Ormanci/game/gameartcraft",
  resFolder: "res://gameartcraft",
  deliveredFiles: 0,
  workingFiles: "outside",
  inside: null,
  entries: [
    { name: "project.godot", kind: "file" },
    { name: "gameartcraft", kind: "folder" },
    { name: "scenes", kind: "folder" },
    { name: "scripts", kind: "folder" },
  ],
};

export const targetRefusals = {
  "invalid-root": {
    ...checkedFolder,
    root: "~/Games/Ormanci",
    gameName: null,
    godotVersion: null,
    tested: false,
    deliveryFolder: "~/Games/Ormanci/gameartcraft",
    checks: {
      project: "fail",
      access: "unchecked",
      folder: "unchecked",
      version: "unchecked",
    },
    problem: "NOT_GODOT_PROJECT",
    inside: "~/Games/Ormanci/game",
    entries: [
      { name: "art", kind: "folder" },
      { name: "game", kind: "folder" },
      { name: "notes", kind: "folder" },
    ],
  },
  unsupported: {
    ...checkedFolder,
    godotVersion: "3.6",
    tested: false,
    checks: { ...checkedFolder.checks, version: "fail" },
    problem: "UNSUPPORTED_GODOT_VERSION",
    entries: checkedFolder.entries.slice(0, 3),
  },
  "not-writable": {
    ...checkedFolder,
    checks: { ...checkedFolder.checks, access: "fail", folder: "unchecked" },
    problem: "GODOT_ROOT_NOT_WRITABLE",
    entries: checkedFolder.entries.slice(0, 3),
  },
} satisfies Record<string, GodotTargetInspection>;

export const savedTarget: GodotTarget = {
  status: "ready",
  root: checkedFolder.root,
  deliveryFolder: checkedFolder.deliveryFolder,
  resFolder: checkedFolder.resFolder,
  godotVersion: checkedFolder.godotVersion,
  tested: checkedFolder.tested,
};
