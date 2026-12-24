import { useSelector } from "@tanstack/react-store";
import { useCallback } from "react";

import type { ToolSettings } from "../../store/editor-store";
import { useEditorEnv } from "./editor-env";

export function useToolSettings<Tool extends keyof ToolSettings>(tool: Tool) {
  const { store } = useEditorEnv();
  const value = useSelector(store, (state) => state.settings[tool]);
  const set = useCallback(
    (next: ToolSettings[Tool] | undefined) => {
      store.setState((state) => ({
        ...state,
        settings: { ...state.settings, [tool]: next },
      }));
    },
    [store, tool]
  );
  return [value, set] as const;
}
