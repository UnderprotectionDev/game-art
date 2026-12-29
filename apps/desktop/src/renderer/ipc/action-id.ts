import { ORPCError } from "@orpc/client";
import type { ClientContext, ClientLink } from "@orpc/client";
import { hashKey } from "@tanstack/react-query";

const localWriteProcedures = new Set([
  "assets.importPng",
  "characters.approveView",
  "editing.applyAlphaThreshold",
  "editing.applyBackground",
  "editing.applyCleanup",
  "editing.applyColorVariant",
  "editing.applyHdResize",
  "editing.applyIntegerScale",
  "editing.applyPaletteLock",
  "editing.applyPaletteRemap",
  "editing.applyPixelGrid",
  "editing.removeIntegerScale",
  "references.saveSet",
  "styles.savePalette",
  "tilesets.approve",
  "tilesets.buildTerrain",
  "tilesets.derive",
]);

// A worker reconnect remounts the workspace and drops its mutation state.
const pendingActions = new Map<string, string>();

export async function submitAction<T>(
  path: readonly string[],
  input: object,
  call: (actionId: string) => Promise<T>
): Promise<T> {
  const key = hashKey([path, input]);
  const id = pendingActions.get(key) ?? crypto.randomUUID();
  pendingActions.set(key, id);
  const acknowledge = () => {
    if (pendingActions.get(key) === id) {
      pendingActions.delete(key);
    }
  };
  try {
    const result = await call(id);
    acknowledge();
    return result;
  } catch (error) {
    if (error instanceof ORPCError && error.code === "ACTION_CONFLICT") {
      acknowledge();
    }
    throw error;
  }
}

export function withActionIds<T extends ClientContext>(
  link: ClientLink<T>
): ClientLink<T> {
  return {
    async call(path, input, options) {
      const procedure = path.join(".");
      if (
        !localWriteProcedures.has(procedure) ||
        typeof input !== "object" ||
        input === null ||
        ("actionId" in input && input.actionId !== undefined) ||
        ((procedure === "styles.savePalette" ||
          procedure === "references.saveSet") &&
          "editingId" in input &&
          input.editingId !== undefined)
      ) {
        return await link.call(path, input, options);
      }
      return await submitAction(
        path,
        input,
        async (actionId) =>
          await link.call(path, { ...input, actionId }, options)
      );
    },
  };
}
