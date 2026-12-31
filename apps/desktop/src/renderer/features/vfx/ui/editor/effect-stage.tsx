import { useSelector } from "@tanstack/react-store";
import { useCallback } from "react";
import type { CSSProperties, ReactNode } from "react";

import { stageScale } from "../../../animations/store/clip-editor-store";
import { zoomStep } from "../../../animations/ui/clip-editor/clip-editor-shell";
import { useStageMeasure } from "../../../animations/ui/clip-editor/clip-stage";
import type { StagePan } from "../../../editor/store/editor-store";
import { boundedPan } from "../../../editor/ui/workspace/stage-viewport";
import { createWheelSteps } from "../../../image-viewer/canvas/wheel-steps";
import { usePixelRatio } from "../../../image-viewer/ui/preview-scale";
import { GroundPane } from "../ground-pane";
import type { Ground } from "../ground-pane";
import { useEffectEditor } from "./effect-editor-env";

export interface Pane {
  id: string;
  ground: Ground | "none";
  colour?: string;
  picture: string | undefined;
  alt: string;
  label: string;
  note?: string;
  children?: (scale: number) => ReactNode;
}

/** How the panes of one page share the stage. */
export interface StageView {
  panes: readonly Pane[];
  columns: number;
  /** Lower stages leave room for what is under them. */
  height?: "loops" | "variant";
  /** Screen pixels for one picture pixel, until the user zooms. */
  startScale?: number;
  /** Starts with the upper edge of the picture in view. */
  fromTop?: boolean;
  /** The part of the picture to start on. The centre without one. */
  startAt?: { x: number; y: number; width: number; height: number } | null;
  /** Over the panes, such as a note about the preview. */
  over?: ReactNode;
}

const noRoom = { width: 0, height: 0 };
const topRoom = 18;
/** The pane width that start scales are chosen for. */
const fullPane = 500;
const panKeys: Partial<Record<string, StagePan>> = {
  ArrowLeft: { x: 48, y: 0 },
  ArrowRight: { x: -48, y: 0 },
  ArrowUp: { x: 0, y: 48 },
  ArrowDown: { x: 0, y: -48 },
};

/** A small pane starts closer to the whole picture, to still show the spot. */
const closeUp = (scale: number, paneWidth: number) =>
  Math.min(scale, Math.max(1, Math.floor((scale * paneWidth) / fullPane)));

/** Zoom and place of the pictures; every pane shows the same spot. */
export function useStageView({
  panes,
  columns,
  startScale,
  fromTop = false,
  startAt,
}: StageView) {
  const { store, effect } = useEffectEditor();
  const dpr = usePixelRatio();
  const stage = useSelector(store, (state) => state.stage);
  const zoom = useSelector(store, (state) => state.zoom);
  const pan = useSelector(store, (state) => state.pan);
  const size = { width: effect.pictureSize, height: effect.pictureSize };
  const rows = Math.ceil(panes.length / columns);
  const pane = { width: stage.width / columns, height: stage.height / rows };
  const startZoom =
    startScale === undefined ? "fit" : closeUp(startScale, pane.width) * dpr;
  const deviceScale = stageScale(
    { zoom: zoom ?? startZoom, stage: pane },
    size,
    dpr,
    noRoom
  );
  const scale = deviceScale / dpr;
  const drawn = effect.pictureSize * scale;
  const top =
    fromTop && drawn > pane.height
      ? (topRoom - (pane.height - drawn) / 2) / drawn
      : 0;
  const start = startAt
    ? {
        x: 0.5 - (startAt.x + startAt.width / 2) / size.width,
        y: 0.5 - (startAt.y + startAt.height / 2) / size.height,
      }
    : { x: 0, y: top };
  const place = boundedPan(pan ?? start, size, scale, pane);
  return {
    zoom: zoom ?? startZoom,
    deviceScale,
    scale,
    place,
    shift: {
      x: Math.round(place.x * drawn),
      y: Math.round(place.y * drawn),
    },
    moveBy: (from: StagePan, dx: number, dy: number) => {
      store.setState((state) => ({
        ...state,
        pan: boundedPan(
          { x: from.x + dx / drawn, y: from.y + dy / drawn },
          size,
          scale,
          pane
        ),
      }));
    },
  };
}
export type StagePlace = ReturnType<typeof useStageView>;

export function EffectStage({
  view,
  place,
}: {
  view: StageView;
  place: StagePlace;
}) {
  const { store, effect } = useEffectEditor();
  const measure = useStageMeasure(store);
  const { deviceScale } = place;
  const columns: CSSProperties & Record<"--columns", number> = {
    "--columns": view.columns,
  };
  const attach = useCallback(
    (element: HTMLElement | null) => {
      const stop = measure(element);
      const steps = createWheelSteps();
      const zoom = (event: WheelEvent) => {
        event.preventDefault();
        const direction = steps(event);
        if (direction !== 0) {
          store.setState((state) => ({
            ...state,
            zoom: zoomStep(
              deviceScale,
              direction,
              window.devicePixelRatio || 1
            ),
          }));
        }
      };
      element?.addEventListener("wheel", zoom, { passive: false });
      return () => {
        stop();
        element?.removeEventListener("wheel", zoom);
      };
    },
    [measure, store, deviceScale]
  );
  return (
    <div className="vfx-stage-wrap" data-height={view.height}>
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- The canvas viewport pans by drag and arrow keys, like the clip stage. */}
      <fieldset
        ref={attach}
        className="vfx-stage"
        style={columns}
        data-columns={view.columns}
        aria-label="Canvas"
        aria-description="Scroll to zoom, drag or use arrow keys to pan."
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Keyboard pan belongs to this focusable canvas viewport.
        tabIndex={0}
        onKeyDown={(event) => {
          const step = panKeys[event.key];
          if (step && event.target === event.currentTarget) {
            event.preventDefault();
            place.moveBy(place.place, step.x, step.y);
          }
        }}
        onPointerDown={(event) => {
          if (event.button !== 0 && event.button !== 1) {
            return;
          }
          const from = place.place;
          const { clientX, clientY, currentTarget, pointerId } = event;
          currentTarget.setPointerCapture(pointerId);
          const move = (moved: PointerEvent) => {
            place.moveBy(
              from,
              moved.clientX - clientX,
              moved.clientY - clientY
            );
          };
          const done = () => {
            currentTarget.removeEventListener("pointermove", move);
            currentTarget.removeEventListener("lostpointercapture", done);
          };
          currentTarget.addEventListener("pointermove", move);
          currentTarget.addEventListener("lostpointercapture", done);
        }}
      >
        {view.panes.map(({ id, children, ...pane }) => (
          <GroundPane
            key={id}
            {...pane}
            size={effect.pictureSize}
            scale={place.scale}
            shift={place.shift}
          >
            {children?.(place.scale)}
          </GroundPane>
        ))}
      </fieldset>
      {view.over}
    </div>
  );
}
