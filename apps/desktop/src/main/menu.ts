import { workspaceShortcuts } from "@gameartcraft/contracts";
import type {
  AppCommand,
  OpenedProject,
  RecentProject,
} from "@gameartcraft/contracts";
import { app, Menu } from "electron";
import type { MenuItemConstructorOptions } from "electron";

const accelerator = (shortcut: string) => shortcut.replace("Mod", "CmdOrCtrl");

/** Every command here is also a visible control in the window. The renderer
 * handles the same shortcuts first and cancels the native accelerator. */
export function installApplicationMenu({
  project,
  recent,
  send,
}: {
  project: OpenedProject | null;
  recent: RecentProject[];
  send: (command: AppCommand) => void;
}) {
  const command = (
    label: string,
    type: Exclude<AppCommand["type"], "project:open-recent" | "job:review">,
    keys?: string,
    enabled = true
  ): MenuItemConstructorOptions => ({
    label,
    accelerator: keys,
    enabled,
    click: () => {
      send({ type });
    },
  });
  const open = project !== null;
  const others = recent.filter(({ folder }) => folder !== project?.folder);
  const mac = process.platform === "darwin";
  const template: MenuItemConstructorOptions[] = [
    ...(mac ? [{ role: "appMenu" as const }] : []),
    {
      label: "File",
      submenu: [
        command(
          "Create Project…",
          "project:create",
          accelerator(workspaceShortcuts.createProject)
        ),
        command(
          "Open Project…",
          "project:open",
          accelerator(workspaceShortcuts.openProject)
        ),
        {
          label: "Open Recent",
          enabled: others.length > 0,
          submenu: others.map(({ name, folder, available }) => ({
            label: name,
            sublabel: folder,
            toolTip: folder,
            enabled: available,
            click: () => {
              send({ type: "project:open-recent", folder });
            },
          })),
        },
        { type: "separator" },
        command(
          "Import PNG…",
          "import:png",
          accelerator(workspaceShortcuts.importPng),
          open
        ),
        { type: "separator" },
        command(
          "Close Project",
          "project:close",
          accelerator(workspaceShortcuts.closeProject),
          open
        ),
        mac ? { role: "close" } : { role: "quit" },
      ],
    },
    { role: "editMenu" },
    {
      label: "View",
      submenu: [
        command(
          "Library",
          "view:library",
          accelerator(workspaceShortcuts.library),
          open
        ),
        command(
          "Generate",
          "view:generate",
          accelerator(workspaceShortcuts.generate),
          open
        ),
        command(
          "Tilesets",
          "view:tilesets",
          accelerator(workspaceShortcuts.tilesets),
          open
        ),
        command(
          "Jobs",
          "view:jobs",
          accelerator(workspaceShortcuts.jobs),
          open
        ),
        command(
          "Art Direction",
          "view:art-direction",
          accelerator(workspaceShortcuts["art-direction"]),
          open
        ),
        { type: "separator" },
        { role: "togglefullscreen" },
        ...(app.isPackaged
          ? []
          : [{ role: "reload" as const }, { role: "toggleDevTools" as const }]),
      ],
    },
    { role: "windowMenu" },
    {
      role: "help",
      submenu: [
        command(
          "Keyboard Shortcuts",
          "help:shortcuts",
          accelerator(workspaceShortcuts.help)
        ),
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}
