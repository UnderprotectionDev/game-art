import { useSelector } from "@tanstack/react-store";
import { createContext, useContext, useLayoutEffect } from "react";

import { markDraft } from "../../store/editor-store";
import type { EditorTool } from "../../store/editor-store";
import { useEditorEnv } from "./editor-env";

type RequestLeave = (proceed: () => void) => void;

/** Project-level actions can unmount an editor even when its tab is hidden. */
export function createDraftBoundary() {
  const editors = new Set<RequestLeave>();
  return {
    register(request: RequestLeave) {
      editors.add(request);
      return () => {
        editors.delete(request);
      };
    },
    hasDrafts: () => editors.size > 0,
    request(proceed: () => void) {
      const pending = [...editors];
      const next = () => {
        const ask = pending.shift();
        if (ask) {
          ask(next);
        } else {
          proceed();
        }
      };
      next();
    },
  };
}

export const DraftBoundary = createContext(createDraftBoundary());
export function useDraftBoundary() {
  return useContext(DraftBoundary);
}

/** Records whether `tool` holds unsaved work, so leaving the editor asks. */
export function useReportDraft(tool: EditorTool, dirty: boolean) {
  const { store } = useEditorEnv();
  useLayoutEffect(() => {
    store.setState((state) => markDraft(state, tool, dirty));
    return () => {
      store.setState((state) => markDraft(state, tool, false));
    };
  }, [store, tool, dirty]);
}

/** True while a leave request waits on this tool's unsaved work. */
export function useLeaveRequest(tool: EditorTool) {
  const { store } = useEditorEnv();
  return useSelector(
    store,
    (state) => state.leaveRequested === true && state.drafts?.[0] === tool
  );
}
