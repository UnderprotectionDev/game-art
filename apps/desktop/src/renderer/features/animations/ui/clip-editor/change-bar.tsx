import { Button } from "@gameartcraft/ui/components/button";
import { useQuery } from "@tanstack/react-query";

import { ariaShortcut, editorShortcuts } from "../../../../shortcuts";
import { RedoIcon, UndoIcon } from "../../../editor/ui/workspace/tool-icons";
import {
  changeRow,
  changeSummary,
  failureReason,
} from "../../store/clip-changes";
import { isApproved } from "../../store/clip-editor-store";
import { unitDuration } from "../../store/clip-timeline";
import { clipReference } from "../clip-reference";
import { clipDisplayName } from "../motion-presets";
import type { ClipEditorProps } from "./clip-editor";
import { useClipEditor } from "./clip-editor-env";
import { ClipStatusBar } from "./clip-editor-shell";
import { clipErrorMessage, clipListQuery } from "./use-clip-document";

function HistoryButtons() {
  const { document, act } = useClipEditor();
  return (
    <span className="clip-history">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Undo"
        aria-keyshortcuts={ariaShortcut(editorShortcuts.undo)}
        disabled={!document.canUndo}
        focusableWhenDisabled
        onClick={() => {
          void act({ type: "undo" });
        }}
      >
        <UndoIcon />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Redo"
        aria-keyshortcuts={ariaShortcut(editorShortcuts.redo)}
        disabled={!document.canRedo}
        focusableWhenDisabled
        onClick={() => {
          void act({ type: "redo" });
        }}
      >
        <RedoIcon />
      </Button>
    </span>
  );
}

/** "Walk stays on R1", for a clip approved apart from another. */
function useOriginalNote() {
  const { clips, projectId, document } = useClipEditor();
  const { target, origin } = document;
  const list = useQuery({
    ...clipListQuery(clips, projectId),
    enabled: isApproved(document),
  });
  const own = list.data?.clips.find(
    ({ assetId }) => target.kind === "asset" && assetId === target.assetId
  );
  const original = list.data?.clips.find(
    (clip) => !clip.separate && clip.origin.resultId === origin.resultId
  );
  return own?.separate === true && original !== undefined
    ? `A separate Asset · ${clipDisplayName(original.name)} stays on R${original.active.number}`
    : undefined;
}

/** What changed since the base, and whether the project holds it. */
export function ChangeBar({
  onShowInLibrary,
}: Pick<ClipEditorProps, "onShowInLibrary">) {
  const { document, records, names, act, failure, pending, settled } =
    useClipEditor();
  const { changes, unsaved, base } = document;
  const original = useOriginalNote();
  if (unsaved !== null) {
    const reason = failureReason(unsaved.reason);
    const what =
      unsaved.changes.length === 0
        ? "Undone changes"
        : unsaved.changes.map((change) => changeRow(change).label).join(", ");
    return (
      <ClipStatusBar
        alert
        tone="danger"
        title={
          settled?.type === "save" ? "Still not saved" : "Last change not saved"
        }
        detail={`${what} · ${reason}`}
      >
        <Button
          variant="link"
          disabled={pending?.type === "save"}
          focusableWhenDisabled
          onClick={() => {
            void act({ type: "save" });
          }}
        >
          Save again
        </Button>
        <HistoryButtons />
      </ClipStatusBar>
    );
  }
  if (failure !== null) {
    return (
      <ClipStatusBar
        alert
        tone="danger"
        title="That change wasn’t made"
        detail={clipErrorMessage(failure, "The clip couldn’t be changed.")}
      >
        <HistoryButtons />
      </ClipStatusBar>
    );
  }
  if (document.editUnreadable) {
    return (
      <ClipStatusBar
        tone="danger"
        title="The working edit can’t be read"
        detail={`Its file is kept · ${names.base} opens without it, read-only`}
      />
    );
  }
  if (changes.length === 0) {
    const character = isApproved(document)
      ? clipReference(records, document.origin.referenceRevisionId)
      : null;
    return (
      <ClipStatusBar
        tone={isApproved(document) ? "active" : "review"}
        title={
          isApproved(document) ? `${names.base} is saved` : "Not approved yet"
        }
        detail={
          isApproved(document)
            ? (original ?? "Order, times and pivots are as you approved them")
            : `Plays as ${names.base} was generated`
        }
      >
        {character && onShowInLibrary && (
          <Button
            variant="link"
            disabled={pending !== undefined}
            onClick={() => {
              onShowInLibrary(character.entry);
            }}
          >
            Show in Library
          </Button>
        )}
        {(document.canUndo || document.canRedo || !isApproved(document)) && (
          <HistoryButtons />
        )}
      </ClipStatusBar>
    );
  }
  return (
    <ClipStatusBar
      tone="edit"
      title={`${changes.length} ${changes.length === 1 ? "change" : "changes"} since ${names.base}`}
      detail={changeSummary(changes, unitDuration(base.frames))}
    >
      <Button
        variant="link"
        onClick={() => {
          void act({ type: "discard" });
        }}
      >
        Discard edit
      </Button>
      <HistoryButtons />
    </ClipStatusBar>
  );
}
