import { useQuery } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useId, useLayoutEffect, useMemo, useRef } from "react";
import type { ReactNode } from "react";

import { hdDeliveryOf } from "../../../image-viewer/ui/hd-delivery-summary";
import { initialEditorState, selectTool } from "../../store/editor-store";
import type { EditorTool } from "../../store/editor-store";
import { AlphaTool } from "./alpha-tool";
import { CutoutTool } from "./cutout-tool";
import { useDraftBoundary } from "./draft-guard";
import type { EditorSurface } from "./draft-guard";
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

export type EditorWorkspaceProps = Omit<
  EditorEnv,
  | "cancelLeave"
  | "store"
  | "editorId"
  | "isOpen"
  | "hd"
  | "hdDelivery"
  | "hdResizeResultId"
  | "hdSource"
> & {
  surface: EditorSurface;
  hd?: boolean;
  initialTool?: EditorTool;
};

function useEditorLeave(
  store: EditorEnv["store"],
  back: () => void,
  surface: EditorSurface
) {
  const dirty = useSelector(store, (state) => Boolean(state.drafts?.length));
  const boundary = useDraftBoundary();
  const pending = useRef<(() => void) | undefined>(undefined);
  useLayoutEffect((): (() => void) | undefined => {
    if (!dirty) {
      return () => {
        /* No unsaved work. */
      };
    }
    return boundary.register((proceed) => {
      pending.current = proceed;
      store.setState((state) => ({
        ...state,
        leaveRequested: true,
        nextTool: undefined,
      }));
    }, surface);
  }, [boundary, dirty, store, surface]);

  const finishLeave = () => {
    const { nextTool } = store.get();
    const proceed = pending.current;
    pending.current = undefined;
    if (proceed) {
      // Keep the draft registered until navigation commits. Closing a project
      // can still be cancelled at another editor's prompt.
      store.setState((state) => ({ ...state, leaveRequested: false }));
      proceed();
    } else if (nextTool) {
      // Remount the discarded tool. A saved step already has a new result key.
      store.setState((state) =>
        selectTool(
          {
            ...state,
            drafts: [],
            leaveRequested: false,
            nextTool: undefined,
            visited: [nextTool],
          },
          nextTool
        )
      );
    } else {
      back();
    }
  };
  const cancelLeave = () => {
    pending.current = undefined;
    store.setState((state) => ({
      ...state,
      leaveRequested: false,
      nextTool: undefined,
    }));
  };
  return { finishLeave, cancelLeave };
}

/** One open image editor. Tools keep their drafts while another tool is
 * shown; a tool restarts from the newest saved result when one is added. */
export function EditorWorkspace({
  initialTool = "inspect",
  surface,
  ...props
}: EditorWorkspaceProps) {
  const editorId = useId();
  const open = useRef(false);
  useLayoutEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);
  const store = useCreateStore(
    initialEditorState(
      initialTool,
      props.correctionUnavailable?.kind === "replaced" &&
        initialTool !== "variant"
    )
  );
  const tool = useSelector(store, (state) => state.tool);
  const visited = useSelector(store, (state) => state.visited);
  const { finishLeave, cancelLeave } = useEditorLeave(
    store,
    props.onBack,
    surface
  );
  const last = useSelector(store, (state) => state.steps.at(-1));
  const current = last?.result.resultId ?? props.input.resultId;
  const pixelGridApplied = useSelector(store, (state) =>
    state.steps.some((step) => step.tool === "grid")
  );
  const record = useQuery(
    props.catalog.record.queryOptions({
      input: { projectId: props.projectId, resultId: current },
      networkMode: "always",
      retry: false,
      staleTime: Number.POSITIVE_INFINITY,
    })
  );
  const hdDelivery = hdDeliveryOf(record.data);
  const hdSource =
    hdDelivery === undefined ? undefined : record.data?.steps.at(-1)?.result;
  const hdResizeResultId =
    last?.tool === "hd" || record.data?.steps[0].local?.operation === "hdResize"
      ? current
      : undefined;
  const hd =
    !pixelGridApplied && (props.hd === true || hdDelivery !== undefined);
  const hdTarget =
    last?.tool === "hd" ? last.result : hdDelivery?.resize?.targetSize;
  const env = useMemo<EditorEnv>(
    () => ({
      ...props,
      onBack: finishLeave,
      cancelLeave,
      editorId,
      isOpen: () => open.current,
      store,
      hd,
      hdDelivery,
      hdSource,
      hdResizeResultId,
      target: hdTarget ?? props.target ?? hdDelivery?.targetSize,
    }),
    [
      props,
      finishLeave,
      cancelLeave,
      editorId,
      store,
      hd,
      hdDelivery,
      hdSource,
      hdResizeResultId,
      hdTarget,
    ]
  );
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
