import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useMemo } from "react";
import type { ReactNode } from "react";

import { initialEditorState } from "../../store/editor-store";
import type { EditorTool } from "../../store/editor-store";
import { AlphaTool } from "./alpha-tool";
import { CutoutTool } from "./cutout-tool";
import { EditorEnvProvider } from "./editor-env";
import type { EditorEnv } from "./editor-env";
import { EraserTool } from "./eraser-tool";
import { GridTool } from "./grid-tool";
import { HdSizeTool } from "./hd-size-tool";
import { InspectTool } from "./inspect-tool";
import { PaletteTool } from "./palette-tool";
import { ScaleTool } from "./scale-tool";
import { VariantTool } from "./variant-tool";

import "./editor.css";
import "./cutout-alpha.css";

const tools: Record<EditorTool, () => ReactNode> = {
  inspect: () => <InspectTool />,
  grid: () => <GridTool />,
  scale: () => <ScaleTool />,
  hd: () => <HdSizeTool />,
  cutout: () => <CutoutTool />,
  alpha: () => <AlphaTool />,
  palette: () => <PaletteTool />,
  eraser: () => <EraserTool />,
  variant: () => <VariantTool />,
};

export type EditorWorkspaceProps = Omit<EditorEnv, "store"> & {
  initialTool?: EditorTool;
};

/** One open image editor. Tools keep their drafts while another tool is
 * shown; a tool restarts from the newest saved result when one is added. */
export function EditorWorkspace({
  initialTool = "inspect",
  ...props
}: EditorWorkspaceProps) {
  const store = useCreateStore(
    initialEditorState(initialTool, props.identity.kind === "revision")
  );
  const tool = useSelector(store, (state) => state.tool);
  const visited = useSelector(store, (state) => state.visited);
  const current = useSelector(
    store,
    (state) => state.steps.at(-1)?.result.resultId ?? props.input.resultId
  );
  const env = useMemo<EditorEnv>(() => ({ ...props, store }), [props, store]);
  return (
    <EditorEnvProvider value={env}>
      <section
        className="editor-workspace"
        aria-label="Image editor"
        data-result-id={current}
      >
        {visited.map((id) => (
          <div
            key={`${id}-${current}`}
            className="editor-tool-mount"
            hidden={id !== tool}
          >
            {tools[id]()}
          </div>
        ))}
      </section>
    </EditorEnvProvider>
  );
}
