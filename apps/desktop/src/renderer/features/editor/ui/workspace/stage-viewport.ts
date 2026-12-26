import { useCreateStore } from "@tanstack/react-store";
import { useCallback, useLayoutEffect } from "react";
import type { CSSProperties } from "react";

import { createWheelSteps } from "../../../image-viewer/canvas/wheel-steps";
import { stepZoom } from "../../store/editor-store";
import type { StagePan } from "../../store/editor-store";
import { useEditorEnv } from "./editor-env";

interface Size {
  width: number;
  height: number;
}

const edgeRoom = 40;
const keyboardStep = 48;
const keyboardMoves: Partial<Record<string, StagePan>> = {
  ArrowLeft: { x: keyboardStep, y: 0 },
  ArrowRight: { x: -keyboardStep, y: 0 },
  ArrowUp: { x: 0, y: keyboardStep },
  ArrowDown: { x: 0, y: -keyboardStep },
};

function boundedShare(share: number, rendered: number, pane: number) {
  const limit =
    rendered > pane ? ((rendered - pane) / 2 + edgeRoom) / rendered : 0;
  return Math.max(-limit, Math.min(limit, share));
}

/** Pan is a share of the image, so Before and After stay on the same spot. */
export function boundedPan(
  pan: StagePan,
  image: Size,
  scale: number,
  pane: Size
): StagePan {
  return {
    x: boundedShare(pan.x, image.width * scale, pane.width),
    y: boundedShare(pan.y, image.height * scale, pane.height),
  };
}

export function panStyle(
  pan: StagePan,
  image: Size,
  scale: number,
  pane: Size
): CSSProperties & Record<"--stage-pan-x" | "--stage-pan-y", string> {
  const { x, y } = boundedPan(pan, image, scale, pane);
  return {
    "--stage-pan-x": `${Math.round(x * image.width * scale)}px`,
    "--stage-pan-y": `${Math.round(y * image.height * scale)}px`,
  };
}

/** Wheel and pinch zoom around the pointer. Dragging pans: with the primary
 * button where the tool does not draw, else with Space or the middle button. */
export function useStageViewport(shown: {
  image: Size | undefined;
  pane: Size;
  scale: number;
}) {
  const { store } = useEditorEnv();
  const view = useCreateStore(shown);
  useLayoutEffect(() => {
    view.setState(() => shown);
  });

  return useCallback(
    (stage: HTMLElement | null) => {
      if (stage === null) {
        return () => {
          /* No stage attached. */
        };
      }
      const panBy = (dx: number, dy: number, from: StagePan) => {
        const { image, pane, scale } = view.get();
        if (image === undefined) {
          return;
        }
        const pan = boundedPan(
          {
            x: from.x + dx / (image.width * scale),
            y: from.y + dy / (image.height * scale),
          },
          image,
          scale,
          pane
        );
        store.setState((state) => ({ ...state, pan }));
      };
      const currentPan = () => {
        const { image, pane, scale } = view.get();
        return image === undefined
          ? { x: 0, y: 0 }
          : boundedPan(store.get().pan, image, scale, pane);
      };
      const zoomAt = (
        direction: 1 | -1,
        target: Element,
        event: WheelEvent
      ) => {
        const { image, pane, scale } = view.get();
        const next = stepZoom(scale, direction, window.devicePixelRatio);
        if (image === undefined || next === scale) {
          return;
        }
        const rect = target.getBoundingClientRect();
        const from = currentPan();
        const share = (position: number, size: number, offset: number) =>
          position / (size * next) - (position / (size * scale) - offset);
        const pan = boundedPan(
          {
            x: share(
              event.clientX - rect.left - rect.width / 2,
              image.width,
              from.x
            ),
            y: share(
              event.clientY - rect.top - rect.height / 2,
              image.height,
              from.y
            ),
          },
          image,
          next,
          pane
        );
        store.setState((state) => ({
          ...state,
          zoom: next * window.devicePixelRatio,
          pan,
        }));
      };
      let space = { held: false, panned: false };
      const down = (event: KeyboardEvent) => {
        if (event.code === "Space" && !event.repeat) {
          space = { held: true, panned: false };
        }
      };
      const up = (event: KeyboardEvent) => {
        if (event.code === "Space") {
          if (space.panned) {
            // The focused button would otherwise be pressed by this release.
            event.preventDefault();
          }
          space = { held: false, panned: false };
        }
      };
      const blur = () => {
        space = { held: false, panned: false };
      };
      window.addEventListener("keydown", down, true);
      window.addEventListener("keyup", up, true);
      window.addEventListener("blur", blur);
      const steps = createWheelSteps();
      let drag: {
        pointer: number;
        x: number;
        y: number;
        from: StagePan;
      } | null = null;
      const wheel = (event: WheelEvent) => {
        event.preventDefault();
        const direction = steps(event);
        const target =
          event.target instanceof Element
            ? event.target.closest(".editor-pane")
            : null;
        if (direction !== 0 && target !== null) {
          zoomAt(direction, target, event);
        }
      };
      const start = (event: PointerEvent) => {
        const { target } = event;
        if (!(target instanceof Element)) {
          return;
        }
        const drawing =
          target.closest('.editor-pane[data-pannable="false"]') !== null;
        const wanted =
          event.button === 1 ||
          (event.button === 0 && (space.held || !drawing));
        if (!wanted || target.closest("button") !== null) {
          return;
        }
        if (space.held || event.button === 1) {
          event.preventDefault();
          event.stopPropagation();
        }
        space.panned = space.held;
        drag = {
          pointer: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          from: currentPan(),
        };
        stage.setPointerCapture(event.pointerId);
        stage.dataset.panning = "true";
      };
      const move = (event: PointerEvent) => {
        if (drag?.pointer === event.pointerId) {
          panBy(event.clientX - drag.x, event.clientY - drag.y, drag.from);
        }
      };
      const end = (event: PointerEvent) => {
        if (drag?.pointer === event.pointerId) {
          drag = null;
          delete stage.dataset.panning;
        }
      };
      const keydown = (event: KeyboardEvent) => {
        const step = keyboardMoves[event.key];
        if (
          step === undefined ||
          event.target !== stage ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey
        ) {
          return;
        }
        event.preventDefault();
        panBy(step.x, step.y, currentPan());
      };
      stage.addEventListener("keydown", keydown);
      stage.addEventListener("wheel", wheel, { passive: false });
      stage.addEventListener("pointerdown", start, true);
      stage.addEventListener("pointermove", move);
      stage.addEventListener("pointerup", end);
      stage.addEventListener("pointercancel", end);
      return () => {
        window.removeEventListener("keydown", down, true);
        window.removeEventListener("keyup", up, true);
        window.removeEventListener("blur", blur);
        stage.removeEventListener("keydown", keydown);
        stage.removeEventListener("wheel", wheel);
        stage.removeEventListener("pointerdown", start, true);
        stage.removeEventListener("pointermove", move);
        stage.removeEventListener("pointerup", end);
        stage.removeEventListener("pointercancel", end);
      };
    },
    [store, view]
  );
}
