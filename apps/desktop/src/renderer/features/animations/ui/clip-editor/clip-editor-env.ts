import type {
  ClipDocument,
  ClipFrame,
  ClipTarget,
  Project,
} from "@gameartcraft/contracts";
import { useSelector } from "@tanstack/react-store";
import type { Store } from "@tanstack/react-store";
import { createContext, useContext } from "react";
import type { ReactNode } from "react";

import { usePixelRatio } from "../../../image-viewer/ui/preview-scale";
import type { ClipPictures } from "../../canvas/clip-painter";
import type { ClipClock } from "../../store/clip-clock-store";
import { selectedFrame, stageScale } from "../../store/clip-editor-store";
import type {
  ClipEditorState,
  ClipEditorStore,
} from "../../store/clip-editor-store";
import { clipTimeline } from "../../store/clip-timeline";
import type { ClipTimeline } from "../../store/clip-timeline";
import { loopScale, sharedCanvas } from "../../store/loop-tracks";
import type { SheetRevision } from "../../store/sheet-store";
import type { ClipNames } from "./clip-names";
import type { ClipEditing, ClipsQueryUtils } from "./use-clip-document";

/** The approved Revision whose Godot delivery is asked for, and the ways out
 * of it. */
export interface GodotPlace {
  assetId: string;
  revision: SheetRevision;
  names: ClipNames;
  from: "Library" | "Jobs";
  /** Leaves the clip for the view it was opened from. */
  onLeave: () => void;
  /** Returns to the sprite sheet. */
  onBack: () => void;
}
/** Whether a clip shows as its sprite sheet, or as that sheet's Godot delivery. */
export type SheetPage = boolean | "godot";

export type RenderGodot = (place: GodotPlace) => ReactNode;

/** What every part of one open clip reads. */
interface ClipEditorEnv extends ClipEditing {
  clips: ClipsQueryUtils;
  projectId: string;
  records?: Project["generationRecords"];
  /** The target the document was opened with; its query key. */
  opened: ClipTarget;
  document: ClipDocument;
  pictures: ClipPictures;
  names: ClipNames;
  store: ClipEditorStore;
  clock: Store<ClipClock>;
  /** Switches the editor to another clip, such as a separate Asset. */
  openTarget: (target: ClipTarget) => void;
  renderGodot: RenderGodot;
}

const Env = createContext<ClipEditorEnv | null>(null);
export const ClipEditorProvider = Env.Provider;

export function useClipEditor() {
  const env = useContext(Env);
  if (env === null) {
    throw new Error("Clip editor parts must render inside the clip editor");
  }
  return env;
}

export function useClipState<T>(select: (state: ClipEditorState) => T) {
  return useSelector(useClipEditor().store, select);
}

/** The edited frames, with the duration under the pointer while an edge is
 * dragged. */
export function useEditedFrames(): readonly ClipFrame[] {
  const { document } = useClipEditor();
  const resize = useClipState((state) => state.resize);
  return resize === undefined
    ? document.edit.frames
    : document.edit.frames.map((frame) =>
        frame.id === resize.frame
          ? { ...frame, durationMs: resize.durationMs }
          : frame
      );
}

function useClipTimeline() {
  return clipTimeline(useEditedFrames());
}

/** Where a clip at rest stands: on the paused moment while it lies inside
 * the selected frame, otherwise on that frame's start. A clip that played
 * once rests on its end. */
function restingMs(timeline: ClipTimeline, ms: number, selected: number) {
  const { lengthMs } = timeline;
  const inside =
    ms === lengthMs
      ? timeline.playing.at(-1)?.id === selected
      : ms < lengthMs && timeline.frameAt(ms)?.id === selected;
  return inside ? ms : timeline.startOf(selected);
}

/** The frame on the stage and what playback does. The frame only changes
 * when another one starts, so callers don't render on every tick. */
export function useClipPlayback() {
  const { document, store, clock } = useClipEditor();
  const timeline = useClipTimeline();
  const selected = selectedFrame(
    document,
    useClipState((state) => state.selected)
  );
  const playing = useSelector(clock, (state) => state.playing);
  const playingId = useSelector(clock, (state) =>
    state.playing ? timeline.frameAt(state.ms)?.id : undefined
  );
  const { frames } = timeline;
  const shown =
    frames.find(({ id }) => id === (playingId ?? selected?.id)) ?? frames[0];
  const select = (id: number | undefined) => {
    store.setState((state) => ({ ...state, selected: id }));
  };
  const seek = (ms: number) => {
    clock.setState((state) => ({ ...state, ms, playing: false }));
    select(timeline.frameAt(ms)?.id);
  };
  const showFrame = (id: number) => {
    clock.setState((state) => ({
      ...state,
      ms: timeline.startOf(id),
      playing: false,
    }));
    select(id);
  };
  const stop = () => {
    seek(Math.floor(clock.get().ms));
  };
  const start = () => {
    const { ms } = clock.get();
    const from =
      selected === undefined ? ms : restingMs(timeline, ms, selected.id);
    clock.setState((state) => ({
      ...state,
      ms: from < timeline.lengthMs ? from : 0,
      playing: true,
    }));
  };
  return {
    timeline,
    shown,
    selected,
    playing,
    seek,
    showFrame,
    stop,
    toggle: () => {
      if (clock.get().playing) {
        stop();
      } else {
        start();
      }
    },
    first: () => {
      const [frame] = timeline.playing;
      if (frame !== undefined) {
        showFrame(frame.id);
      }
    },
    last: () => {
      const frame = timeline.playing.at(-1);
      if (frame !== undefined) {
        showFrame(frame.id);
      }
    },
  };
}

/** The position to show, on every tick. */
export function useClipPosition() {
  const { document, clock } = useClipEditor();
  const timeline = useClipTimeline();
  const selected = selectedFrame(
    document,
    useClipState((state) => state.selected)
  );
  return useSelector(clock, (state) =>
    state.playing || selected === undefined
      ? state.ms
      : restingMs(timeline, state.ms, selected.id)
  );
}

/** Device pixels for one picture pixel on the stage. */
export function useStageScale(canvas?: { width: number; height: number }) {
  const { document } = useClipEditor();
  const zoom = useClipState((state) => state.zoom);
  const stage = useClipState((state) => state.stage);
  const looping = useClipState((state) => state.mode === "loop");
  const dpr = usePixelRatio();
  return looping
    ? loopScale(
        { zoom, stage },
        sharedCanvas([document.base, document.edit]),
        dpr
      )
    : stageScale({ zoom, stage }, canvas ?? document.edit.canvas, dpr);
}
