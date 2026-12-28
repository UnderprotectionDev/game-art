import type { Candidate, LibraryRecord } from "@gameartcraft/contracts";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@gameartcraft/ui/components/alert-dialog";
import { ErrorBoundary } from "@gameartcraft/ui/components/error-boundary";
import { useQuery } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import type { Store } from "@tanstack/react-store";
import { useEffect, useId, useLayoutEffect, useMemo, useRef } from "react";
import type { ReactNode, RefObject } from "react";

import { hdDeliveryOf } from "../../../image-viewer/ui/hd-delivery-summary";
import { imageCenter } from "../../canvas/stage-pan";
import {
  hasUnsavedWork,
  openSettings,
  initialEditorState,
  selectTool,
} from "../../store/editor-store";
import type { EditorState, EditorTool } from "../../store/editor-store";
import { AlphaTool } from "./alpha-tool";
import { CutoutTool } from "./cutout-tool";
import { useDraftBoundary } from "./draft-guard";
import type { EditorSurface } from "./draft-guard";
import { useEditorSaving } from "./editor-current";
import { EditorEnvProvider, useEditorEnv } from "./editor-env";
import type { EditorEnv, PendingChange } from "./editor-env";
import { EraserTool } from "./eraser-tool";
import { GridTool } from "./grid-tool";
import { HdSizeTool } from "./hd-size-tool";
import { InspectTool } from "./inspect-tool";
import {
  ActionButton,
  InspectorActions,
  InspectorPanel,
  InspectorSection,
  Notice,
} from "./inspector-kit";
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
  | "pendingChanges"
  | "store"
  | "focus"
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
  back: (latest?: Candidate) => void,
  surface: EditorSurface
) {
  const dirty = useSelector(store, hasUnsavedWork);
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
      // The Library opens on the result that was on screen.
      back(store.get().steps.at(-1)?.result);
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

const settingNames: Partial<Record<EditorTool, string>> = {
  grid: "Grid",
  scale: "Scale",
  alpha: "Alpha",
  cutout: "Cutout",
  palette: "Palette remap",
};
const toolList = new Intl.ListFormat("en", { type: "conjunction" });

/** Changed settings and a remap preview survive a tool switch, so only leaving
 * the editor asks about them. Strokes and mappings ask first. */
function LeaveUnapplied() {
  const { store, pendingChanges, onBack, cancelLeave } = useEditorEnv();
  const applying = useEditorSaving();
  const open = useSelector(
    store,
    (state) =>
      state.leaveRequested === true &&
      (state.drafts?.length ?? 0) === 0 &&
      hasUnsavedWork(state)
  );
  // Only a change that is on screen can be applied from here.
  const shown = useSelector(store, (state) => {
    const [only, ...others] = openSettings(state);
    return others.length === 0 && only === state.tool ? only : undefined;
  });
  const change = useSelector(pendingChanges, (changes) => {
    const pending = shown && changes[shown];
    return pending?.kind === "preview" && pending.ready ? pending : undefined;
  });
  const handleApply = async () => {
    if (change === undefined) {
      return;
    }
    const saved = await change.apply();
    // The tool explains a failed save.
    (saved ? onBack : cancelLeave)();
  };
  const names = useSelector(store, (state) =>
    toolList.format(
      openSettings(state).flatMap((tool) => settingNames[tool] ?? [])
    )
  );
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !applying) {
          cancelLeave();
        }
      }}
    >
      <AlertDialogContent className="w-[480px]">
        <AlertDialogHeader>
          <AlertDialogTitle>Leave without applying?</AlertDialogTitle>
          <AlertDialogDescription>
            Your {names} settings changed but were not applied. Leaving discards
            them. Every saved result stays in the Library.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter
          className={
            change === undefined
              ? undefined
              : "grid grid-cols-[112px_minmax(0,1fr)_minmax(0,1fr)] *:min-w-0 *:px-2"
          }
        >
          <AlertDialogCancel disabled={applying}>
            Keep editing
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={applying}
            onClick={() => {
              onBack();
            }}
          >
            Discard settings
          </AlertDialogAction>
          {change !== undefined && (
            <AlertDialogAction
              variant="default"
              disabled={applying}
              aria-busy={applying}
              onClick={() => {
                void handleApply();
              }}
            >
              {applying ? "Applying…" : "Apply and leave"}
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** A size saved in Grid is the user's latest choice for this image. */
function useGridTarget(
  store: Store<EditorState>,
  record: LibraryRecord | undefined
) {
  const session = useSelector(store, (state) =>
    state.steps.findLast((step) => step.tool === "grid")
  );
  const saved =
    session ??
    record?.steps.find((step) => step.local?.operation === "pixelGrid");
  const width = saved?.result.width;
  const height = saved?.result.height;
  return useMemo(
    () =>
      width === undefined || height === undefined
        ? undefined
        : { width, height },
    [width, height]
  );
}

/** A tool change or a save replaces the focused control. Focus then moves to
 * the shown tool's dock button, or to the title when the editor opens. */
function useKeptFocus(
  root: RefObject<HTMLElement | null>,
  /** Changes with the mounted controls. */
  shown: string
) {
  const previous = useRef<string>(undefined);
  useEffect(() => {
    const target =
      previous.current === undefined || previous.current === shown
        ? "h1"
        : ".editor-dock [aria-pressed='true']";
    previous.current = shown;
    let focused: HTMLElement | null = null;
    const focusTarget = () => {
      const { activeElement } = document;
      if (
        activeElement === document.body ||
        activeElement?.closest("[hidden]") instanceof Element
      ) {
        focused =
          root.current?.querySelector<HTMLElement>(
            `.editor-tool-mount:not([hidden]) ${target}`
          ) ?? null;
        focused?.focus({ preventScroll: true });
      }
    };
    // The browser drops the focus of a hidden control with the next frame.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(focusTarget);
    });
    // A tool that finishes loading brings or replaces its header.
    const replaced = new MutationObserver(() => {
      if (focused?.isConnected !== true) {
        focusTarget();
      }
    });
    if (root.current !== null) {
      replaced.observe(root.current, { childList: true, subtree: true });
    }
    return () => {
      cancelAnimationFrame(frame);
      replaced.disconnect();
    };
  }, [root, shown]);
}

/** Shown in place of a tool that failed; the other tools keep working. */
function ToolFailed({ tool }: { tool: EditorTool }) {
  const { store, onBack } = useEditorEnv();
  return (
    <InspectorPanel title="This tool stopped working">
      <InspectorSection rule="none">
        <Notice tone="danger" role="alert" title="Your saved results are safe">
          Only changes you had not applied in this tool are lost.
        </Notice>
      </InspectorSection>
      <InspectorActions>
        <ActionButton
          variant="secondary"
          onClick={() => {
            onBack();
          }}
        >
          Back to Library
        </ActionButton>
        {tool !== "inspect" && (
          <ActionButton
            onClick={() => {
              // Its unapplied changes went with it, so nothing needs asking.
              // The dock mounts it anew.
              store.setState((state) =>
                selectTool(
                  {
                    ...state,
                    drafts: [],
                    visited: state.visited.filter((id) => id !== tool),
                  },
                  "inspect"
                )
              );
            }}
          >
            Open Inspect
          </ActionButton>
        )}
      </InspectorActions>
    </InspectorPanel>
  );
}

/** One open image editor. Tools keep their drafts while another tool is
 * shown; a tool restarts when another saved result becomes current. */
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
      // Only the active Revision takes corrections; a replaced one is viewed.
      props.correctionUnavailable?.kind === "replaced" &&
        initialTool !== "variant"
    )
  );
  const focus = useCreateStore(imageCenter);
  const pendingChanges = useCreateStore<
    Partial<Record<EditorTool, PendingChange>>
  >({});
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
  const gridTarget = useGridTarget(store, record.data);
  const root = useRef<HTMLElement>(null);
  useKeptFocus(root, `${tool}|${current}`);
  const env = useMemo<EditorEnv>(
    () => ({
      ...props,
      onBack: finishLeave,
      cancelLeave,
      pendingChanges,
      editorId,
      isOpen: () => open.current,
      store,
      focus,
      hd,
      hdDelivery,
      hdSource,
      hdResizeResultId,
      target:
        hdTarget ??
        (hd ? undefined : gridTarget) ??
        props.target ??
        hdDelivery?.targetSize,
    }),
    [
      props,
      finishLeave,
      cancelLeave,
      pendingChanges,
      editorId,
      store,
      focus,
      hd,
      hdDelivery,
      hdSource,
      hdResizeResultId,
      hdTarget,
      gridTarget,
    ]
  );
  return (
    <EditorEnvProvider value={env}>
      <section
        ref={root}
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
            <ErrorBoundary fallback={<ToolFailed tool={id} />}>
              {tools[id]()}
            </ErrorBoundary>
          </div>
        ))}
        <LeaveUnapplied />
      </section>
    </EditorEnvProvider>
  );
}
