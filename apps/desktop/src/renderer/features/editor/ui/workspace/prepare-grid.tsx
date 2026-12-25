import { maxPixelGridTargetEdge } from "@gameartcraft/contracts";

import { selectTool } from "../../store/editor-store";
import { useEditorEnv } from "./editor-env";
import { ActionButton, Notice } from "./inspector-kit";

export const prepareGridTitle = "Prepare the pixel grid first";

/** Pixel art this large still holds the raw image that Grid turns into pixels. */
export function needsGrid(
  hd: boolean,
  { width, height }: { width: number; height: number }
) {
  return !hd && Math.max(width, height) > maxPixelGridTargetEdge;
}

export function PrepareGrid({ message }: { message: string }) {
  const { store } = useEditorEnv();
  return (
    <>
      <Notice tone="warning" title={prepareGridTitle}>
        {message}
      </Notice>
      <ActionButton
        onClick={() => {
          store.setState((state) => selectTool(state, "grid"));
        }}
      >
        Open Grid
      </ActionButton>
    </>
  );
}
