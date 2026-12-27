import type {
  ClipDocument,
  ClipTarget,
  OpenedClip,
  Project,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { useCreateStore } from "@tanstack/react-store";
import { useRef } from "react";
import type { ReactNode, RefObject } from "react";

import {
  acceptsShortcuts,
  clipShortcuts,
  editorShortcuts,
} from "../../../../shortcuts";
import type { RevisionEntry } from "../../../candidates/ui/import-session";
import { BlockedApprove } from "../../../editor/ui/workspace/editor-frame";
import { initialClock } from "../../store/clip-clock-store";
import type { ClipClock } from "../../store/clip-clock-store";
import { initialClipEditor, isApproved } from "../../store/clip-editor-store";
import type { ClipEditorState } from "../../store/clip-editor-store";
import { AlignMode } from "./align-mode";
import { ApproveClip } from "./approve-clip";
import { ChangeBar } from "./change-bar";
import {
  ClipEditorProvider,
  useClipEditor,
  useClipPlayback,
  useClipState,
  useStageScale,
} from "./clip-editor-env";
import {
  ClipEditorHeader,
  ClipModeRow,
  ClipZoom,
  zoomStep,
} from "./clip-editor-shell";
import type { ClipChip } from "./clip-editor-shell";
import { clipNames } from "./clip-names";
import type { ClipNames } from "./clip-names";
import { useDurationForm, useInvalidDuration } from "./duration-form";
import type { DurationForm } from "./duration-form";
import { LeaveDialog } from "./leave-dialog";
import { LoopMode } from "./loop-mode";
import { TimelineMode } from "./timeline-mode";
import { useClipClock } from "./use-clip-clock";
import {
  clipErrorMessage,
  targetId,
  useClipEditing,
  useOpenedClip,
} from "./use-clip-document";
import type { ClipsQueryUtils } from "./use-clip-document";

export interface ClipEditorProps {
  onShowInLibrary?: (entry: RevisionEntry) => void;
  clips: ClipsQueryUtils;
  projectId: string;
  records?: Project["generationRecords"];
  target: ClipTarget;
  /** The view Back returns to. */
  from: "Library" | "Jobs";
  onBack: () => void;
  /** Opens another clip here, such as an Asset approved apart. */
  onOpenTarget: (target: ClipTarget) => void;
}

/** Where the clip comes from and what it is now. */
function clipChips(
  document: ClipDocument,
  names: ClipNames
): readonly [ClipChip, ClipChip] {
  const { base, previous, edit } = document;
  const asset = names.asset === undefined ? "" : `${names.asset} / `;
  if (isApproved(document)) {
    return [
      previous
        ? {
            tone: "kept",
            title: `${asset}${names.previous ?? ""}`,
            detail: `kept · ${previous.lengthMs} ms`,
          }
        : {
            tone: "kept",
            title: names.candidate,
            detail: "generated clip",
          },
      {
        tone: "active",
        title: `${asset}${names.base}`,
        detail: `approved, active · ${base.lengthMs} ms`,
      },
    ];
  }
  return [
    base.revision
      ? {
          tone: "approved",
          title: `${asset}${names.base}`,
          detail: `approved · ${base.lengthMs} ms`,
        }
      : {
          tone: "review",
          title: names.base,
          detail: `generated · ${base.lengthMs} ms`,
        },
    {
      tone: "edit",
      title: "Working edit",
      detail: `not approved · ${edit.lengthMs} ms`,
    },
  ];
}

function PrimaryAction({ duration }: { duration: DurationForm }) {
  const { document, names, store } = useClipEditor();
  const invalid = useInvalidDuration(duration);
  const approving = useClipState((state) => state.approving);
  if (isApproved(document)) {
    return (
      <BlockedApprove
        label="Make sheet"
        reason="Sprite sheets are not available in this version yet."
      />
    );
  }
  const label = `Approve as ${names.next}…`;
  if (invalid || approving) {
    return (
      <BlockedApprove
        label={label}
        reason={
          invalid
            ? "Correct the duration first."
            : "Decide in the approval review below."
        }
      />
    );
  }
  return (
    <Button
      size="compact"
      onClick={() => {
        store.setState((state) => ({ ...state, approving: true }));
      }}
    >
      {label}
    </Button>
  );
}

/** Undo, zoom and playback keys, in every mode. */
function useClipShortcuts(surface: RefObject<HTMLElement | null>) {
  const { document, store, act } = useClipEditor();
  const { toggle } = useClipPlayback();
  const scale = useStageScale();
  const enabled = () => acceptsShortcuts(surface.current);
  const zoom = (next: ClipEditorState["zoom"]) => () => {
    store.setState((state) => ({ ...state, zoom: next }));
  };
  const zoomBy = (direction: 1 | -1) =>
    zoom(zoomStep(scale, direction, window.devicePixelRatio || 1));
  useHotkeys(
    [
      {
        hotkey: editorShortcuts.undo,
        callback: () => {
          void act({ type: "undo" });
        },
        options: { enabled: () => document.canUndo && enabled() },
      },
      {
        hotkey: editorShortcuts.redo,
        callback: () => {
          void act({ type: "redo" });
        },
        options: { enabled: () => document.canRedo && enabled() },
      },
      { hotkey: editorShortcuts.zoomIn, callback: zoomBy(1) },
      { hotkey: editorShortcuts.zoomInShifted, callback: zoomBy(1) },
      { hotkey: editorShortcuts.zoomOut, callback: zoomBy(-1) },
      { hotkey: editorShortcuts.fit, callback: zoom("fit") },
      { hotkey: editorShortcuts.actual, callback: zoom("actual") },
      {
        hotkey: clipShortcuts.play,
        callback: (event) => {
          // Loop mode plays both sides on its own clock.
          if (store.get().mode === "loop") {
            return;
          }
          // A focused control keeps its own Space.
          if (
            event.target instanceof Element &&
            event.target.closest("button, a, input, textarea, select") !== null
          ) {
            return;
          }
          event.preventDefault();
          toggle();
        },
        options: { preventDefault: false },
      },
    ],
    {
      enabled,
      ignoreInputs: true,
      ignoreDefaultPrevented: true,
      conflictBehavior: "allow",
    }
  );
}

function EditorSurface({
  from,
  onBack,
  onShowInLibrary,
}: Pick<ClipEditorProps, "from" | "onBack" | "onShowInLibrary">) {
  const { document, names, store, clock } = useClipEditor();
  const mode = useClipState((state) => state.mode);
  const approving = useClipState((state) => state.approving);
  const { timeline } = useClipPlayback();
  const surface = useRef<HTMLElement>(null);
  const duration = useDurationForm();
  useClipShortcuts(surface);
  useClipClock(
    clock,
    { lengthMs: timeline.lengthMs, loops: document.edit.plays === "loop" },
    () => {
      store.setState((state) => ({
        ...state,
        selected: timeline.playing.at(-1)?.id,
      }));
    }
  );
  const views: Record<ClipEditorState["mode"], ReactNode> = {
    timeline: <TimelineMode surface={surface} duration={duration} />,
    loop: <LoopMode />,
    align: <AlignMode />,
  };
  return (
    <section
      ref={surface}
      className="clip-editor"
      aria-label={`Clip editor, ${names.title}`}
    >
      <ClipEditorHeader
        trail={[from, names.character, "Animations"]}
        onBack={() => {
          if (document.unsaved === null) {
            onBack();
          } else {
            store.setState((state) => ({ ...state, leave: onBack }));
          }
        }}
        title={names.title}
        subtitle={`Clip · ${document.edit.frames.length} total ${document.edit.frames.length === 1 ? "frame" : "frames"}`}
        chips={clipChips(document, names)}
        primary={<PrimaryAction duration={duration} />}
      />
      <ClipModeRow
        mode={mode}
        onMode={(next) => {
          if (next === mode && !approving) {
            return;
          }
          store.setState((state) => ({
            ...state,
            mode: next,
            approving: false,
          }));
          clock.setState((state) => ({
            ...state,
            playing: next !== "loop" && state.playing,
          }));
        }}
        bar={<ChangeBar onShowInLibrary={onShowInLibrary} />}
        zoom={<ClipZoom store={store} scale={useStageScale()} />}
      />
      {approving ? <ApproveClip surface={surface} /> : views[mode]}
      <LeaveDialog />
    </section>
  );
}

function OpenClip({
  opened,
  ...props
}: ClipEditorProps & { opened: OpenedClip }) {
  const { clips, projectId, records, target, onOpenTarget } = props;
  const { document, pictures } = opened;
  const store = useCreateStore<ClipEditorState>({
    ...initialClipEditor,
    // By name, so a move doesn't hand the selection to another frame.
    selected: document.edit.frames[0]?.id,
  });
  const clock = useCreateStore<ClipClock>(initialClock);
  const editing = useClipEditing(clips, projectId, target, document);
  return (
    <ClipEditorProvider
      value={{
        ...editing,
        clips,
        projectId,
        records,
        opened: target,
        document,
        pictures,
        names: clipNames(document, records),
        store,
        clock,
        openTarget: onOpenTarget,
      }}
    >
      <EditorSurface {...props} />
    </ClipEditorProvider>
  );
}

/** The clip editor: one generated or approved clip as a full surface. */
export function ClipEditor(props: ClipEditorProps) {
  const { clips, projectId, target, from, onBack } = props;
  const opened = useOpenedClip(clips, projectId, target);
  if (opened.data) {
    return <OpenClip key={targetId(target)} {...props} opened={opened.data} />;
  }
  return (
    <section className="clip-editor" aria-label="Clip editor">
      <ClipEditorHeader
        trail={[from, "Animations"]}
        onBack={onBack}
        title="Clip"
        subtitle={opened.isError ? "not opened" : "opening…"}
      />
      <div className="clip-editor-message">
        {opened.isError ? (
          <div role="alert">
            <h2>This clip didn’t open</h2>
            <p>
              {clipErrorMessage(opened.error, "The clip can’t be read.")} Its
              files stay as they are.
            </p>
            <Button
              variant="secondary"
              size="compact"
              disabled={opened.isFetching}
              focusableWhenDisabled
              onClick={() => {
                void opened.refetch();
              }}
            >
              Try again
            </Button>
          </div>
        ) : (
          <output>Opening the clip…</output>
        )}
      </div>
    </section>
  );
}
