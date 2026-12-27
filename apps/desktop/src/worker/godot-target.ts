import type {
  GodotTargetInspectionResult,
  GodotTargetResult,
  InspectGodotTargetInput,
  SaveGodotTargetInput,
} from "@gameartcraft/contracts";

interface PickedFolder {
  file: string;
  projectId: string;
}

/** The folder from the native dialog: looking at it keeps it, saving takes it. */
export function createGodotTarget(
  selection: {
    current: () => PickedFolder | undefined;
    consume: () => PickedFolder | undefined;
  },
  core: {
    inspectGodotTarget: (
      input: InspectGodotTargetInput,
      picked?: string
    ) => Promise<GodotTargetInspectionResult>;
    saveGodotTarget: (
      input: SaveGodotTargetInput,
      picked: string
    ) => Promise<GodotTargetResult>;
  },
  isShuttingDown: () => boolean
) {
  return {
    async inspectGodotTarget(
      input: InspectGodotTargetInput
    ): Promise<GodotTargetInspectionResult> {
      if (isShuttingDown()) {
        return { Err: "PROJECT_REQUIRED" };
      }
      if (input.folder === "saved") {
        return await core.inspectGodotTarget(input);
      }
      const picked = selection.current();
      return picked?.projectId === input.projectId
        ? await core.inspectGodotTarget(input, picked.file)
        : { Err: "GODOT_ROOT_REQUIRED" };
    },
    async saveGodotTarget(
      input: SaveGodotTargetInput
    ): Promise<GodotTargetResult> {
      const picked = selection.consume();
      if (isShuttingDown()) {
        return { Err: "PROJECT_REQUIRED" };
      }
      return picked?.projectId === input.projectId
        ? await core.saveGodotTarget(input, picked.file)
        : { Err: "GODOT_ROOT_REQUIRED" };
    },
  };
}
