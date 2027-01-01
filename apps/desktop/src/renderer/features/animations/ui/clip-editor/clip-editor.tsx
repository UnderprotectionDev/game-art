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
import type { SheetRevision } from "../../store/sheet-store";
import { SpriteSheet } from "../sprite-sheet/sprite-sheet";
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
import type { RenderGodot, SheetPage } from "./clip-editor-env";
import { ClipEditorHeader, ClipModeRow, ClipZoom } from "./clip-editor-shell";
import type { ClipChip } from "./clip-editor-shell";
import { keepsSpace, zoomHotkeys } from "./clip-keys";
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
  /** Opens the direction review, the only place that approves a direction's
   * first clip or its redraw. */
  onReview?: (jobId: string, resultId: string) => void;
  /** Shows the sprite sheet of an approved clip in place of the editor. */
  sheet?: SheetPage;
  /** Starts with the approval panel open. */
  approve?: boolean;
  onSheet: (page: SheetPage) => void;
  /** The Godot delivery of the sheet's Revision, in place of the sheet. */
  renderGodot: RenderGodot;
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

function PrimaryAction({
  duration,
  onMakeSheet,
  onDeliver,
  onReview,
}: {
  duration: DurationForm;
  onMakeSheet: () => void;
  onDeliver: () => void;
  onReview?: () => void;
}) {
  const { document, names, store } = useClipEditor();
  const invalid = useInvalidDuration(duration);
  const approving = useClipState((state) => state.approving);
  if (isApproved(document)) {
    return (
      <>
        <Button
          ref={(button: HTMLElement | null) => {
            if (button && store.get().sheetClosed) {
              store.setState((state) => ({ ...state, sheetClosed: false }));
              button.focus();
            }
          }}
          size="compact"
          variant="secondary"
          onClick={onMakeSheet}
        >
          Make sheet
        </Button>
        <Button
          ref={(button: HTMLElement | null) => {
            if (button && store.get().justApproved) {
              store.setState((state) => ({ ...state, justApproved: false }));
              button.focus();
            }
          }}
          size="compact"
          onClick={onDeliver}
        >
          Deliver to Godot…
        </Button>
      </>
    );
  }
  const label = onReview ? "Review to approve" : `Approve as ${names.next}…`;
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
      onClick={
        onReview ??
        (() => {
          store.setState((state) => ({ ...state, approving: true }));
        })
      }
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
      ...zoomHotkeys(scale, (zoom) => {
        store.setState((state) => ({ ...state, zoom }));
      }),
      {
        hotkey: clipShortcuts.play,
        callback: (event) => {
          // Loop mode plays both sides on its own clock.
          if (store.get().mode === "loop" || keepsSpace(event)) {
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

/** Leaves the clip, or asks first while a change isn't saved. */
function useLeave(onBack: () => void) {
  const { document, store } = useClipEditor();
  return () => {
    if (document.unsaved === null) {
      onBack();
    } else {
      store.setState((state) => ({ ...state, leave: onBack }));
    }
  };
}

function EditorSurface({
  from,
  onBack,
  onShowInLibrary,
  onSheet,
  onReview,
}: Pick<
  ClipEditorProps,
  "from" | "onBack" | "onShowInLibrary" | "onSheet" | "onReview"
>) {
  const { document, names, store, clock } = useClipEditor();
  const zoom = useClipState((state) => state.zoom);
  const leave = useLeave(onBack);
  const { jobId, resultId } = document.origin;
  const review = useLeave(() => {
    onReview?.(jobId, resultId);
  });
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
        trail={
          names.effect
            ? [from, "Effects"]
            : [from, names.character, "Animations"]
        }
        onBack={leave}
        title={names.title}
        subtitle={`Clip · ${document.edit.frames.length} total ${document.edit.frames.length === 1 ? "frame" : "frames"}`}
        chips={clipChips(document, names)}
        primary={
          <PrimaryAction
            duration={duration}
            onReview={
              onReview && document.direction && document.base.revision === null
                ? review
                : undefined
            }
            onMakeSheet={() => {
              clock.setState((state) => ({ ...state, playing: false }));
              onSheet(true);
            }}
            onDeliver={() => {
              clock.setState((state) => ({ ...state, playing: false }));
              onSheet("godot");
            }}
          />
        }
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
        zoom={
          <ClipZoom
            zoom={zoom}
            scale={useStageScale()}
            onZoom={(next) => {
              store.setState((state) => ({ ...state, zoom: next }));
            }}
          />
        }
      />
      {approving ? <ApproveClip surface={surface} /> : views[mode]}
    </section>
  );
}

function SheetSurface({
  assetId,
  active,
  from,
  onBack,
  sheet,
  onSheet,
}: Pick<ClipEditorProps, "from" | "onBack" | "sheet" | "onSheet"> & {
  assetId: string;
  active: SheetRevision;
}) {
  const { document, store } = useClipEditor();
  const leave = useLeave(onBack);
  return (
    <SpriteSheet
      {...{ assetId, active, from }}
      godot={sheet === "godot"}
      onGodot={(open) => {
        onSheet(open ? "godot" : true);
      }}
      onLeave={leave}
      onBack={() => {
        // Make sheet is there only while nothing waits for approval.
        store.setState((state) => ({
          ...state,
          sheetClosed: isApproved(document),
        }));
        onSheet(false);
      }}
      onOpenFrame={(selected) => {
        store.setState((state) => ({
          ...state,
          selected,
          mode: "timeline",
          approving: false,
        }));
        onSheet(false);
      }}
    />
  );
}

function OpenClip({
  opened,
  ...props
}: ClipEditorProps & { opened: OpenedClip }) {
  const { clips, projectId, records, target, onOpenTarget, renderGodot } =
    props;
  const { sheet = false } = props;
  const { document, pictures } = opened;
  const active = document.base.revision;
  const store = useCreateStore<ClipEditorState>({
    ...initialClipEditor,
    approving: props.approve === true,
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
        renderGodot,
      }}
    >
      {sheet !== false && active && document.target.kind === "asset" ? (
        <SheetSurface
          {...props}
          active={active}
          assetId={document.target.assetId}
        />
      ) : (
        <EditorSurface {...props} />
      )}
      <LeaveDialog />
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
