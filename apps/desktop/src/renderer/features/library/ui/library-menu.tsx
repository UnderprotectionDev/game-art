import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@gameartcraft/ui/components/context-menu";
import type { ReactNode } from "react";

import { aiEditReason } from "../../candidates/ui/approved-revision";
import type { LibraryDetailActions } from "./library-detail";
import type { LibraryItem } from "./library-state";

interface LibraryMenuActions {
  actions?: LibraryDetailActions;
  onOpen: () => void;
  onEdit: () => void;
  onRecord: () => void;
}

function AssetMenu({
  item,
  actions,
  onEdit,
}: Pick<LibraryMenuActions, "actions" | "onEdit"> & {
  item: Extract<LibraryItem, { kind: "revision" }>;
}) {
  const { assetId, revisionId } = item.entry.approvedRevision;
  const active = item.entry.activeRevision === true;
  const aiReason = actions?.aiUnavailableReason;
  const editReason = aiEditReason(item.entry, aiReason);
  return (
    <>
      <ContextMenuItem disabled={!active} onClick={onEdit}>
        Edit locally
      </ContextMenuItem>
      <ContextMenuItem
        disabled={!active || !actions || editReason !== undefined}
        title={editReason}
        onClick={() => {
          actions?.onAiEdit(revisionId);
        }}
      >
        AI edit…
      </ContextMenuItem>
      <ContextMenuItem
        disabled={!actions || aiReason !== undefined}
        title={aiReason}
        onClick={() => {
          actions?.onReference(revisionId);
        }}
      >
        Use as reference…
      </ContextMenuItem>
      <ContextMenuItem
        disabled={!actions?.onExport}
        onClick={() => {
          actions?.onExport?.(item.entry);
        }}
      >
        Export PNG…
      </ContextMenuItem>
      {actions?.godot && (
        <ContextMenuItem
          disabled={actions.godot.available?.(item.entry) === false}
          onClick={() => {
            actions.godot?.onDeliver(item.entry);
          }}
        >
          {actions.godot.label(item.entry)}
        </ContextMenuItem>
      )}
      <ContextMenuSeparator />
      <ContextMenuItem
        disabled={!actions?.onRename}
        onClick={() => {
          actions?.onRename?.({ assetId, name: item.name });
        }}
      >
        Rename…
      </ContextMenuItem>
    </>
  );
}

function CandidateMenu({
  item,
  actions,
  onEdit,
}: Pick<LibraryMenuActions, "actions" | "onEdit"> & {
  item: Exclude<LibraryItem, { kind: "revision" }>;
}) {
  const { changeSetAside } = actions ?? {};
  return (
    <>
      <ContextMenuItem onClick={onEdit}>Open in Editor</ContextMenuItem>
      {changeSetAside && item.waiting && (
        <ContextMenuItem
          onClick={() => {
            changeSetAside([item.candidate.resultId], !item.aside);
          }}
        >
          {item.aside ? "Bring back" : "Set aside"}
        </ContextMenuItem>
      )}
    </>
  );
}

/** The right-click menu of every Library tile. The tile under the pointer is
 * selected first, so the menu and the inspector act on the same result. */
export function LibraryMenu({
  item,
  actions,
  onSelect,
  onOpen,
  onEdit,
  onRecord,
  children,
}: LibraryMenuActions & {
  item: LibraryItem | undefined;
  onSelect: (resultId: string) => void;
  children: ReactNode;
}) {
  return (
    <ContextMenu>
      <ContextMenuTrigger
        className="library-menu-area"
        onContextMenuCapture={(event) => {
          const tile =
            event.target instanceof Element
              ? event.target.closest('[id^="library-result-"]')
              : null;
          if (tile === null) {
            // Only tiles have a menu.
            event.stopPropagation();
            return;
          }
          onSelect(tile.id.slice("library-result-".length));
        }}
      >
        {children}
      </ContextMenuTrigger>
      <ContextMenuContent>
        {item && (
          <>
            <ContextMenuItem onClick={onOpen}>
              {item.kind === "revision" ? "Open Asset" : "Open"}
            </ContextMenuItem>
            {item.kind === "revision" ? (
              <AssetMenu item={item} actions={actions} onEdit={onEdit} />
            ) : (
              <CandidateMenu item={item} actions={actions} onEdit={onEdit} />
            )}
            <ContextMenuItem onClick={onRecord}>Open Record</ContextMenuItem>
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
}
