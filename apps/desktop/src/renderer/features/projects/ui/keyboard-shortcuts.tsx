import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@gameartcraft/ui/components/dialog";
import { Kbd } from "@gameartcraft/ui/components/kbd";
import { useFormatForDisplay } from "@tanstack/react-hotkeys";

import {
  clipShortcuts,
  editorShortcuts,
  libraryShortcuts,
  referenceShortcuts,
  saveShortcut,
  toolShortcuts,
  workspaceShortcuts,
} from "../../../shortcuts";

const groups = [
  {
    name: "Anywhere",
    rows: [
      ["Library", workspaceShortcuts.library],
      ["Generate", workspaceShortcuts.generate],
      ["Tilesets", workspaceShortcuts.tilesets],
      ["Jobs", workspaceShortcuts.jobs],
      ["Art Direction", workspaceShortcuts["art-direction"]],
      ["Search assets", workspaceShortcuts.search],
      ["Save", saveShortcut],
      ["Import PNG", workspaceShortcuts.importPng],
      ["Open project", workspaceShortcuts.openProject],
      ["Create project", workspaceShortcuts.createProject],
      ["Close project", workspaceShortcuts.closeProject],
      ["Keyboard shortcuts", workspaceShortcuts.help],
    ],
  },
  {
    name: "Image editor",
    rows: [
      ["Undo", editorShortcuts.undo],
      ["Redo", editorShortcuts.redo],
      ["Zoom in", editorShortcuts.zoomIn],
      ["Zoom out", editorShortcuts.zoomOut],
      ["Fit", editorShortcuts.fit],
      ["Actual pixels", editorShortcuts.actual],
      ["Before / After", editorShortcuts.before],
      ["Split view", editorShortcuts.split],
      ["Back", editorShortcuts.back],
    ],
  },
  {
    name: "Editor tools",
    rows: [
      ["Inspect", toolShortcuts.inspect],
      ["Grid", toolShortcuts.grid],
      ["Scale · HD size", toolShortcuts.scale],
      ["Cutout", toolShortcuts.cutout],
      ["Alpha", toolShortcuts.alpha],
      ["Palette", toolShortcuts.palette],
      ["Eraser", toolShortcuts.eraser],
      ["Variant", toolShortcuts.variant],
      ["Nine-slice", toolShortcuts.nineSlice],
    ],
  },
  {
    name: "Clip editor",
    rows: [
      ["Play or pause", clipShortcuts.play],
      ["Move frame earlier", clipShortcuts.earlier],
      ["Move frame later", clipShortcuts.later],
      ["Previous sprite sheet cell", clipShortcuts.previousCell],
      ["Next sprite sheet cell", clipShortcuts.nextCell],
      ["Undo", editorShortcuts.undo],
      ["Redo", editorShortcuts.redo],
      ["Close approval", editorShortcuts.back],
    ],
  },
  {
    name: "Library",
    rows: [
      ["Next tile", libraryShortcuts.next],
      ["Tile below", libraryShortcuts.below],
      ["Open the selected tile", libraryShortcuts.open],
    ],
  },
  {
    name: "Reference images",
    rows: [
      ["Generate", referenceShortcuts.generate],
      ["Answer Yes", referenceShortcuts.yes],
      ["Answer No", referenceShortcuts.no],
    ],
  },
] as const;

export function KeyboardShortcuts({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const display = useFormatForDisplay();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="keyboard-shortcuts">
        <DialogTitle>Keyboard shortcuts</DialogTitle>
        <DialogDescription>
          Scroll or pinch to zoom an image. Drag to pan. While a tool draws,
          hold Space and drag.
        </DialogDescription>
        <div className="keyboard-shortcuts-groups">
          {groups.map((group) => (
            <section key={group.name} aria-label={group.name}>
              <h2>{group.name}</h2>
              <dl>
                {group.rows.map(([label, hotkey]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>
                      <Kbd>{display(hotkey).replace("␣", "Space")}</Kbd>
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
