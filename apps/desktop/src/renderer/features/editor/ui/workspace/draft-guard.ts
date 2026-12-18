import { useSelector } from "@tanstack/react-store";
import { useEffect } from "react";

import { markDraft } from "../../store/editor-store";
import type { EditorTool } from "../../store/editor-store";
import { useEditorEnv } from "./editor-env";

/** Records whether `tool` holds unsaved work, so leaving the editor asks. */
export function useReportDraft(tool: EditorTool, dirty: boolean) {
  const { store } = useEditorEnv();
  useEffect(() => {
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
