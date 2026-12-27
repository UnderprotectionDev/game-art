import { bindDrag } from "@ui-sdk/core";
import type { BindDragOptions } from "@ui-sdk/core";
import { useCallback } from "react";
import type { PointerEvent } from "react";

import type { ClipEditorStore } from "../../store/clip-editor-store";
import { useClipEditor } from "./clip-editor-env";

/** Stops following the pointer and takes back what the gesture showed. */
function dropGesture(store: ClipEditorStore) {
  store.get().stopGesture?.();
  store.setState((state) => ({
    ...state,
    stopGesture: undefined,
    move: undefined,
    resize: undefined,
  }));
}

/** Follows a press on the lanes until it ends, or until the lanes leave the
 * screen. The lanes follow one pointer at a time. */
export function useLaneGesture() {
  const { store } = useClipEditor();
  return (event: PointerEvent<HTMLElement>, options: BindDragOptions) => {
    if (store.get().stopGesture !== undefined) {
      dropGesture(store);
    }
    const stopGesture = bindDrag(event.currentTarget, event.nativeEvent, {
      ...options,
      onEnd: (last, canceled) => {
        store.setState((state) => ({ ...state, stopGesture: undefined }));
        options.onEnd(last, canceled);
      },
    });
    store.setState((state) => ({ ...state, stopGesture }));
  };
}

/** Ends a gesture together with the element it is attached to. */
export function useGestureTeardown(store: ClipEditorStore) {
  return useCallback(
    () => () => {
      dropGesture(store);
    },
    [store]
  );
}
