import type { SpriteSheet } from "@gameartcraft/contracts";
import { useSelector } from "@tanstack/react-store";
import type { Store } from "@tanstack/react-store";
import { createContext, useContext } from "react";

import type { ClipPictures } from "../../canvas/clip-painter";
import { onPicture } from "../../canvas/feet-view";
import type { SheetGrid } from "../../canvas/sheet-painter";
import type { ClipClock } from "../../store/clip-clock-store";
import type { clipTimeline } from "../../store/clip-timeline";
import type { SheetState } from "../../store/sheet-store";

const picture = "sheet";

/** What every part of one packed sheet reads. */
interface SheetEnv {
  sheet: SpriteSheet;
  /** The sheet's PNG, the only picture on screen. */
  pictures: ClipPictures;
  store: Store<SheetState>;
  clock: Store<ClipClock>;
  timeline: ReturnType<typeof clipTimeline>;
  grid: SheetGrid;
}

const Env = createContext<SheetEnv | null>(null);
export const SheetProvider = Env.Provider;

export const sheetPictures = ({
  picture: url,
}: Pick<SpriteSheet, "picture">): ClipPictures => ({ [picture]: url });

export function useSheet() {
  const env = useContext(Env);
  if (env === null) {
    throw new Error("Sprite sheet parts must render inside the sprite sheet");
  }
  return {
    ...env,
    /** For a canvas: draws once the PNG is there. */
    painted:
      (draw: (canvas: HTMLCanvasElement, image: HTMLImageElement) => void) =>
      (canvas: HTMLCanvasElement | null) =>
        canvas === null
          ? undefined
          : onPicture(env.pictures, { picture }, (image) => {
              draw(canvas, image);
            }),
  };
}

/** Which cell is on the stage and how to reach another one. */
export function sheetTransport<Clock extends ClipClock>(
  clock: Store<Clock>,
  timeline: ReturnType<typeof clipTimeline>
) {
  const { playing: cells, lengthMs, frameAt, placeOf, startOf } = timeline;
  const indexAt = (ms: number) => placeOf(frameAt(ms)?.id ?? 0) - 1;
  const show = (index: number) => {
    const frame = cells[index];
    if (frame !== undefined) {
      clock.setState((state) => ({
        ...state,
        playing: false,
        ms: startOf(frame.id),
      }));
    }
  };
  return {
    indexAt,
    show,
    /** Steps around the ends and returns the cell it reached. */
    step: (by: 1 | -1) => {
      const next = (indexAt(clock.get().ms) + by + cells.length) % cells.length;
      show(next);
      return next;
    },
    toggle: () => {
      clock.setState((state) => {
        const { playing, ms } = state;
        return playing
          ? { ...state, playing: false, ms: Math.floor(ms) }
          : { ...state, playing: true, ms: ms < lengthMs ? ms : 0 };
      });
    },
  };
}

/** The cell on the stage; changes only when another one starts. */
export function useCurrentCell() {
  const { clock, timeline } = useSheet();
  const { indexAt } = sheetTransport(clock, timeline);
  return useSelector(clock, ({ ms }) => indexAt(ms));
}
