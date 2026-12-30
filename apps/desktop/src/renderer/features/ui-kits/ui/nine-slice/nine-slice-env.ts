import { NINE_SLICE_MAX_SIZE } from "@gameartcraft/contracts";
import type {
  NineSliceMargins,
  NineSliceSettings,
} from "@gameartcraft/contracts";
import { useSelector } from "@tanstack/react-store";
import { bindDrag } from "@ui-sdk/core";
import { createContext, useContext } from "react";
import type { PointerEvent } from "react";

import { shortId } from "../../../editor/ui/workspace/editor-env";
import {
  allEqual,
  marginLimit,
  rememberFitting,
  sameSettings,
  withMargin,
} from "../../store/nine-slice-store";
import type {
  MarginSide,
  NineSliceState,
  NineSliceStore,
  PanelRow,
  PictureSize,
  SlicePiece,
} from "../../store/nine-slice-store";

export function shortRevision(id: string) {
  return shortId("R", id);
}

export interface SlicedPicture {
  revisionId: string;
  /** "A-1A2B · R-3C4D" */
  label: string;
  /** "R-3C4D" */
  revision: string;
  /** "Panel", or the name of a button state. */
  name: string;
  width: number;
  height: number;
}

export interface NineSliceEnv {
  store: NineSliceStore;
  piece: SlicePiece;
  kitName: string;
  margins: NineSliceMargins;
  /** The approved pictures that share these margins, the first one on show. */
  pictures: readonly [SlicedPicture, ...SlicedPicture[]];
  /** The smallest width and height among the pictures. */
  smallest: PictureSize;
  settings: NineSliceSettings;
}

const Env = createContext<NineSliceEnv | null>(null);
export const NineSliceEnvProvider = Env.Provider;

export function useNineSlice() {
  const env = useContext(Env);
  if (env === null) {
    throw new Error("Slice controls must render inside the Nine-slice screen");
  }
  return env;
}

export function useSliceState<Value>(select: (state: NineSliceState) => Value) {
  return useSelector(useNineSlice().store, select);
}

/** What a piece starts from: its saved margins, or the proposal. */
export function baseSettings({ saved, proposal }: NineSliceMargins) {
  return saved ?? proposal.settings;
}

export function isEdited(
  edits: NineSliceSettings | undefined,
  margins: NineSliceMargins | undefined
) {
  return (
    edits !== undefined &&
    margins !== undefined &&
    !sameSettings(edits, baseSettings(margins))
  );
}

/** Nothing here was changed or saved, so the lines are only a suggestion. */
export function useProposal() {
  const { margins, piece } = useNineSlice();
  const edited = useSliceState((state) =>
    isEdited(state.edits[piece], margins)
  );
  return {
    edited,
    proposed: margins.saved === null && !edited,
    from: margins.proposal.fromRevisionId ?? undefined,
  };
}

/** Reads and changes the margins of the piece on screen. */
export function useMargins() {
  const { store, piece, margins, smallest, settings } = useNineSlice();
  const base = baseSettings(margins);
  const linked = useSliceState(
    (state) => state.linked[piece] ?? allEqual(base)
  );
  const set = (next: NineSliceSettings) => {
    store.setState((state) => ({
      ...state,
      edits: { ...state.edits, [piece]: next },
    }));
  };
  const current = () => store.get().edits[piece] ?? base;
  return {
    settings,
    linked,
    base,
    set,
    limit: (side: MarginSide) => marginLimit(side, smallest, linked),
    setSide: (side: MarginSide, value: number) => {
      const most = marginLimit(side, smallest, linked);
      set(
        withMargin(current(), side, Math.min(most, Math.max(0, value)), linked)
      );
    },
    /** A finished change becomes the one a later clash goes back to. */
    settle: () => {
      store.setState((state) => ({
        ...state,
        fitting: {
          ...state.fitting,
          [piece]: rememberFitting(
            state.fitting[piece] ?? { across: base, down: base },
            current(),
            smallest
          ),
        },
      }));
    },
  };
}

/** The corners take this much. A narrower picture cannot be drawn. */
export function narrowest({ left, right }: NineSliceSettings) {
  return Math.max(1, left + right);
}

export function useSetWidth(row: PanelRow | "button") {
  const { store, settings } = useNineSlice();
  return (width: number) => {
    store.setState((state) => ({
      ...state,
      widths: {
        ...state.widths,
        [row]: Math.min(
          NINE_SLICE_MAX_SIZE,
          Math.max(narrowest(settings), width)
        ),
      },
    }));
  };
}

/** Follows a press until it ends. Escape puts everything back. */
export function useSliceDrag() {
  const { store } = useNineSlice();
  return (
    event: PointerEvent<HTMLElement>,
    zoom: number,
    options: {
      onMove: (position: { x: number; y: number }) => void;
      onEnd?: () => void;
    }
  ) => {
    if (event.button !== 0) {
      return;
    }
    event.currentTarget.focus({ preventScroll: true });
    store.get().drag?.stop();
    const { edits, widths } = store.get();
    const stop = bindDrag(event.currentTarget, event.nativeEvent, {
      cancelOnEscape: true,
      onMove: options.onMove,
      onEnd: (_last, canceled) => {
        store.setState((state) => ({
          ...state,
          ...(canceled && { edits, widths }),
          drag: undefined,
        }));
        if (!canceled) {
          options.onEnd?.();
        }
      },
    });
    store.setState((state) => ({ ...state, drag: { zoom, stop } }));
  };
}
