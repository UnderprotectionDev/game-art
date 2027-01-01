import type { GodotClipContent, SpriteSheet } from "@gameartcraft/contracts";
import { TabsContent } from "@gameartcraft/ui/components/tabs";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useCallback, useMemo } from "react";
import type { ReactNode } from "react";

import { initialClock } from "../../../animations/store/clip-clock-store";
import type { ClipClock } from "../../../animations/store/clip-clock-store";
import { stageScale } from "../../../animations/store/clip-editor-store";
import { clipTimeline } from "../../../animations/store/clip-timeline";
import { initialSheet } from "../../../animations/store/sheet-store";
import type { SheetState } from "../../../animations/store/sheet-store";
import { ClipZoom } from "../../../animations/ui/clip-editor/clip-editor-shell";
import { useStageMeasure } from "../../../animations/ui/clip-editor/clip-stage";
import { clipErrorMessage } from "../../../animations/ui/clip-editor/use-clip-document";
import { GroundChoice } from "../../../animations/ui/sprite-sheet/ground-choice";
import {
  SheetProvider,
  sheetPictures,
} from "../../../animations/ui/sprite-sheet/sheet-env";
import { useSheetShortcuts } from "../../../animations/ui/sprite-sheet/sheet-shortcuts";
import { PlayingCell } from "../../../animations/ui/sprite-sheet/sheet-stage";
import type { StageZoom } from "../../../editor/store/editor-store";
import { usePixelRatio } from "../../../image-viewer/ui/preview-scale";
import { useSheetPicture } from "./clip-env";
import type { ShownClip } from "./clip-env";
import { ViewerTabs } from "./delivery-viewer";
import { FrameStrip } from "./frame-strip";
import type { Strip } from "./frame-strip";

const grounds = ["checker", "dark", "light"] as const;
const playback = "Playback";
/** The strip's room in a wide panel, the padding beside it, and the largest a
 * fitted cell gets. */
const widestStrip = 560;
const stripPadding = 38;
const largestCell = 80;
/** Room for "160 ms" under a cell. */
const narrowestCell = 48;

export interface StripsTab {
  name: string;
  layout: "single" | "compare" | "receipt" | "disk";
  strips: readonly Strip[];
  /** Largest edge of a fitted cell, in CSS px. */
  largest?: number;
  /** Changes what the strips show, below them. */
  choice?: ReactNode;
  /** What the strips mean, below them. */
  children?: (cellWidth: number) => ReactNode;
}

/** A view that isn't made of strips. */
export interface PanelTab {
  name: string;
  /** CSS px for one picture pixel at which its pictures fit. */
  fit: number;
  panel: (view: {
    css: number;
    ground: string;
    /** Changes to another tab. */
    open: (name: string) => void;
  }) => ReactNode;
}
export type ViewerTab = StripsTab | PanelTab;

/** CSS px for one picture pixel at which every strip fits. One scale for
 * all of them, so a changed cell size shows. Enlarged pixels stay square. */
function fitStrips(
  { strips, largest = largestCell }: StripsTab,
  viewerWidth: number
) {
  const stripRoom =
    viewerWidth > 0
      ? Math.min(widestStrip, viewerWidth - 2 * stripPadding)
      : widestStrip;
  const scale = Math.min(
    ...strips.map(({ clip: { cell, frames } }) =>
      Math.max(
        Math.min(
          Math.floor(Math.min(largest, stripRoom / frames.length)) / cell.width,
          largest / cell.height
        ),
        narrowestCell / cell.width
      )
    )
  );
  return scale > 1 ? Math.floor(scale) : scale;
}

/** The sheet with only what was delivered, in the delivered durations. */
function deliveredSheet(
  sheet: SpriteSheet,
  { frames, plays }: GodotClipContent
): SpriteSheet {
  const { track } = sheet;
  return {
    ...sheet,
    track: {
      ...track,
      plays,
      frames: frames.flatMap(({ id, durationMs }) =>
        track.frames
          .filter((frame) => frame.id === id)
          .map((frame) => ({ ...frame, hidden: false, durationMs }))
      ),
    },
  };
}

/** The picture side: strips under named tabs, and the clip playing. */
export function ClipViewer({
  tabs,
  clip,
  playable = true,
  playsHint,
  choice,
}: {
  tabs: readonly ViewerTab[];
  /** What Playback plays. */
  clip: ShownClip;
  /** Changes what Playback plays. */
  choice?: ReactNode;
  playable?: boolean;
  playsHint?: string;
}) {
  const names = [
    ...tabs.map(({ name }) => name),
    ...(playable ? [playback] : []),
  ];
  const [first] = names;
  const picked = useCreateStore(first);
  const tab = useSelector(picked);
  const surface = useCreateStore<HTMLElement | null>(null);
  const viewer = useCreateStore({ stage: { width: 0, height: 0 } });
  const viewerWidth = useSelector(viewer, (state) => state.stage.width);
  const measure = useStageMeasure(viewer);
  const attach = useCallback(
    (node: HTMLElement | null) => {
      surface.setState(() => node);
      // The tabs take no box of their own, so the panel in them is measured.
      const stop = measure(
        node?.querySelector<HTMLElement>(":scope > .godot-viewer") ?? null
      );
      return () => {
        stop();
        surface.setState(() => null);
      };
    },
    [surface, measure]
  );
  // Paper's strips stand on the panel itself, which is the dark ground.
  const store = useCreateStore<SheetState>({ ...initialSheet, ground: "dark" });
  const clock = useCreateStore<ClipClock>(initialClock);
  const { zoom, stage, ground } = useSelector(store);
  const dpr = usePixelRatio();
  const picture = useSheetPicture(clip);
  const content = useMemo(() => {
    if (picture.data === undefined) {
      return null;
    }
    const sheet = deliveredSheet(picture.data, clip);
    const timeline = clipTimeline(sheet.track.frames);
    return {
      sheet,
      timeline,
      pictures: sheetPictures(sheet),
      grid: { count: timeline.playing.length, cell: sheet.track.canvas },
    };
  }, [picture.data, clip]);
  const playing = tab === playback;
  const shown = tabs.find(({ name }) => name === tab);
  const empty =
    !playing &&
    (shown === undefined || ("strips" in shown && shown.strips.length === 0));
  const tabScale = (view: ViewerTab) =>
    zoom === "fit"
      ? ("strips" in view ? fitStrips(view, viewerWidth) : view.fit) * dpr
      : stageScale({ zoom, stage }, clip.cell, dpr);
  const scale =
    shown === undefined
      ? stageScale({ zoom, stage }, clip.cell, dpr, { width: 0, height: 0 })
      : tabScale(shown);
  const setZoom = (next: StageZoom) => {
    store.setState((state) => ({ ...state, zoom: next }));
  };
  useSheetShortcuts(surface, {
    clock,
    scale,
    onZoom: setZoom,
    timeline: playing ? content?.timeline : undefined,
  });
  const open = (name: string) => {
    picked.setState(() => name);
    clock.setState((state) => ({ ...state, playing: false }));
  };
  return (
    <ViewerTabs
      ref={attach}
      label="Clip"
      {...{ names, tab }}
      onTab={open}
      hint={playing ? playsHint : undefined}
      controls={
        !empty && (
          <>
            <GroundChoice store={store} choices={grounds} />
            <ClipZoom zoom={zoom} scale={scale} onZoom={setZoom} />
          </>
        )
      }
    >
      {tabs.map((view) =>
        "strips" in view ? (
          <TabsContent
            key={view.name}
            value={view.name}
            className="godot-strips"
            data-layout={view.layout}
          >
            {view.strips.map((strip) => (
              <FrameStrip
                key={strip.label}
                {...{ strip, ground }}
                scale={tabScale(view)}
              />
            ))}
            {view.children?.(
              view.strips.length === 0
                ? 0
                : (tabScale(view) / dpr) * view.strips[0].clip.cell.width
            )}
            {view.choice}
          </TabsContent>
        ) : (
          <TabsContent
            key={view.name}
            value={view.name}
            className="godot-panel"
          >
            {view.panel({ css: tabScale(view) / dpr, ground, open })}
          </TabsContent>
        )
      )}
      {playable && (
        <TabsContent value={playback} className="sheet-stage godot-playback">
          {choice}
          {content === null ? (
            <p role={picture.isError ? "alert" : "status"}>
              {picture.isError
                ? clipErrorMessage(picture.error, "The clip can’t be read.")
                : "Reading the picture…"}
            </p>
          ) : (
            <SheetProvider value={{ ...content, store, clock }}>
              <PlayingCell scale={scale} />
            </SheetProvider>
          )}
        </TabsContent>
      )}
    </ViewerTabs>
  );
}
