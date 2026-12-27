import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@gameartcraft/ui/components/alert-dialog";
import { Button } from "@gameartcraft/ui/components/button";
import { useLayoutEffect } from "react";

import { useDraftBoundary } from "../../../editor/ui/workspace/draft-guard";
import {
  changeRow,
  failureReason,
  savedChanges,
} from "../../store/clip-changes";
import { useClipEditor, useClipState } from "./clip-editor-env";
import { ClipDot } from "./clip-editor-shell";

/** Asks before an edit that never reached the disk is lost. The project's
 * leave guard and the quit question reach it through the draft boundary. */
export function LeaveDialog() {
  const { document, names, store, act, pending, settled } = useClipEditor();
  const boundary = useDraftBoundary();
  const leave = useClipState((state) => state.leave);
  const { unsaved, base } = document;
  const dirty = unsaved !== null;
  useLayoutEffect(
    () =>
      dirty
        ? boundary.register((proceed) => {
            store.setState((state) => ({ ...state, leave: proceed }));
          }, "library")
        : undefined,
    [boundary, dirty, store]
  );
  const close = () => {
    store.setState((state) => ({ ...state, leave: undefined }));
  };
  const saved = savedChanges(document);
  const lost = unsaved?.changes ?? [];
  const settle = async (type: "save" | "dropUnsaved") => {
    const next = await act({ type });
    if (next?.unsaved === null) {
      close();
      leave?.();
    }
  };
  return (
    <AlertDialog
      open={leave !== undefined && dirty}
      onOpenChange={(open) => {
        if (!open) {
          close();
        }
      }}
    >
      <AlertDialogContent className="clip-leave">
        <AlertDialogHeader>
          <AlertDialogTitle>Leave without your last change?</AlertDialogTitle>
          <AlertDialogDescription>
            {unsaved?.reason === "DISK_FULL"
              ? "The disk is full"
              : "The project folder can’t be written"}
            , so the last change to {names.clip} isn’t in the project. If you
            leave now, that change is lost.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ul>
          <li>
            <ClipDot tone="danger" />
            <span>
              {lost.length === 0
                ? "Your last undo"
                : lost
                    .map((change) => {
                      const { label, value } = changeRow(change);
                      return change.type === "duration"
                        ? `${label}, ${value}`
                        : changeRow(change).phrase;
                    })
                    .join(", ")}
            </span>
            <small>would be lost</small>
          </li>
          {saved.length > 0 && (
            <li>
              <ClipDot tone="edit" />
              <span>
                {saved.map((change) => changeRow(change).phrase).join(", ")}
              </span>
              <small>saved</small>
            </li>
          )}
          <li>
            <ClipDot tone={base.revision === null ? "review" : "approved"} />
            <span>{names.base}</span>
            <small>unchanged</small>
          </li>
        </ul>
        {unsaved !== null && settled?.type === "save" && (
          <p role="alert">Still not saved: {failureReason(unsaved.reason)}.</p>
        )}
        <div className="clip-leave-actions">
          <Button
            disabled={pending !== undefined}
            focusableWhenDisabled
            onClick={() => {
              void settle("save");
            }}
          >
            {pending?.type === "save" ? "Saving…" : "Save again"}
          </Button>
          <AlertDialogCancel>Stay here</AlertDialogCancel>
          <Button
            variant="ghost"
            disabled={pending !== undefined}
            focusableWhenDisabled
            onClick={() => {
              void settle("dropUnsaved");
            }}
          >
            Leave without it
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
