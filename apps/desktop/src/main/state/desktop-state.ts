import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

import { recentProjectSchema } from "@gameartcraft/contracts";
import type { OpenedProject, RecentProject } from "@gameartcraft/contracts";
import { z } from "zod";

const maxRecentProjects = 8;

const windowBoundsSchema = z.strictObject({
  x: z.number().int(),
  y: z.number().int(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  maximized: z.boolean(),
});
export type WindowBounds = z.infer<typeof windowBoundsSchema>;

const savedProjectSchema = recentProjectSchema.omit({ available: true });

const stateSchema = z.object({
  // One unreadable entry must not cost the rest of the list.
  recentProjects: z
    .array(z.unknown())
    .catch([])
    .transform((entries) =>
      entries.flatMap((entry) => {
        const saved = savedProjectSchema.safeParse(entry);
        return saved.success ? [saved.data] : [];
      })
    ),
  window: windowBoundsSchema.optional().catch(undefined),
  codexExecutable: z.string().min(1).optional().catch(undefined),
});
type DesktopState = z.infer<typeof stateSchema>;
type SavedProject = DesktopState["recentProjects"][number];

function read(file: string): DesktopState | undefined {
  try {
    const saved: unknown = JSON.parse(readFileSync(file, "utf-8"));
    return stateSchema.parse(saved);
  } catch {
    // First launch, or a file this version cannot read.
    return undefined;
  }
}

/** Conveniences of this computer, not project data: which folders were opened,
 * where the window was and which Codex the user picked. Losing the file loses nothing else. */
export function createDesktopState(userData: string) {
  const file = path.join(userData, "desktop-state.json");
  let state = read(file) ?? { recentProjects: [] };
  /** The native menu lists the same projects. */
  let recentChanged: (() => void) | undefined;
  /** Changes the file as it is now: another instance may have saved since. */
  const save = (change: (current: DesktopState) => DesktopState) => {
    state = change(read(file) ?? state);
    try {
      const incoming = `${file}.${process.pid}.tmp`;
      writeFileSync(incoming, `${JSON.stringify(state, null, 2)}\n`, {
        mode: 0o600,
      });
      renameSync(incoming, file);
    } catch (error) {
      console.warn("Desktop state not saved", {
        name: error instanceof Error ? error.name : "Unknown",
      });
    }
  };
  const saveRecent = (change: (others: SavedProject[]) => SavedProject[]) => {
    save((current) => ({
      ...current,
      recentProjects: change(current.recentProjects),
    }));
    recentChanged?.();
  };
  return {
    /** Newest first. A folder on a disconnected disk stays listed. */
    recentProjects: (): RecentProject[] =>
      state.recentProjects.map((entry) => ({
        ...entry,
        available: existsSync(path.join(entry.folder, "gameartcraft.json")),
      })),
    isRecent: (folder: string) =>
      state.recentProjects.some((entry) => entry.folder === folder),
    remember({ name, folder }: Pick<OpenedProject, "name" | "folder">) {
      saveRecent((entries) =>
        [
          { name, folder, openedAt: new Date().toISOString() },
          ...entries.filter((entry) => entry.folder !== folder),
        ].slice(0, maxRecentProjects)
      );
    },
    forget(folder: string) {
      saveRecent((entries) =>
        entries.filter((entry) => entry.folder !== folder)
      );
    },
    onRecentChange(listener: () => void) {
      recentChanged = listener;
    },
    /** A Codex that was removed since is left to normal discovery. */
    codexExecutable: () =>
      state.codexExecutable !== undefined && existsSync(state.codexExecutable)
        ? state.codexExecutable
        : undefined,
    rememberCodexExecutable(codexExecutable: string) {
      save((current) => ({ ...current, codexExecutable }));
    },
    windowBounds: () => state.window,
    rememberWindow(window: WindowBounds) {
      save((current) => ({ ...current, window }));
    },
  };
}
export type DesktopStateStore = ReturnType<typeof createDesktopState>;
