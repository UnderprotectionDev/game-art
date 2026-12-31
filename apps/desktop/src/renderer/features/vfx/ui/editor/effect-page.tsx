import { useSelector } from "@tanstack/react-store";
import type { ReactNode } from "react";

import { ClipZoom } from "../../../animations/ui/clip-editor/clip-editor-shell";
import { StatusCapsule } from "../../../editor/ui/workspace/editor-frame";
import type { Tone } from "../../../editor/ui/workspace/inspector-kit";
import {
  historyNames,
  redo as redoDraft,
  undo as undoDraft,
} from "../../store/draft";
import { turnPage } from "../../store/editor";
import type { Compare, EffectEditorState } from "../../store/editor";
import { framesWith } from "../../store/effect";
import { Choice } from "../effect-controls";
import type { Ground } from "../ground-pane";
import { EffectDock } from "./effect-dock";
import { useEffectEditor } from "./effect-editor-env";
import { EffectStage, useStageView } from "./effect-stage";
import type { Pane, StageView } from "./effect-stage";
import { usePageHotkeys } from "./use-page-hotkeys";

export interface PageStatus {
  tone: Tone;
  title: string;
  detail: string;
}

/** Undo and Redo of the draft, for the capsule and the keyboard. */
export function useDraftHistory() {
  const { store, saving } = useEffectEditor();
  const draft = useSelector(store, (state) => state.draft);
  const names = historyNames(draft);
  const move = (turn: typeof undoDraft) => () => {
    store.setState((state) => ({ ...state, draft: turn(state.draft) }));
  };
  return {
    undo: {
      label: names.undo === undefined ? "Undo" : `Undo ${names.undo}`,
      disabled: saving.pending || names.undo === undefined,
      handleClick: move(undoDraft),
    },
    redo: {
      label: names.redo === undefined ? "Redo" : `Redo ${names.redo}`,
      disabled: saving.pending || names.redo === undefined,
      handleClick: move(redoDraft),
    },
  };
}

/** A save that failed or a preview that failed matters more than the page. */
function useUrgentStatus(): PageStatus | undefined {
  const { saving, preview, base } = useEffectEditor();
  if (saving.pending) {
    return {
      tone: "data",
      title: "Saving the Candidate",
      detail: `${base} is not changed`,
    };
  }
  if (saving.error !== undefined) {
    return {
      tone: "danger",
      title: "The Candidate was not saved",
      detail: "Your draft is still here",
    };
  }
  if (preview.state === "failed") {
    return {
      tone: "danger",
      title: "The preview could not be made",
      detail: preview.error ?? "Nothing was changed",
    };
  }
  if (preview.state === "updating") {
    return {
      tone: "data",
      title: "Updating the preview",
      detail: "On this Mac · keep moving the slider if you like",
    };
  }
  return undefined;
}

/** View switches, status and zoom over the stage, the dock and the inspector. */
export function EffectPage({
  views,
  status,
  stage,
  under,
  inspector,
}: {
  views: ReactNode;
  status: PageStatus;
  stage: StageView;
  /** Under the stage: the frames, or the transport and the files. */
  under: ReactNode;
  inspector: ReactNode;
}) {
  const { store } = useEffectEditor();
  const place = useStageView(stage);
  const history = useDraftHistory();
  const urgent = useUrgentStatus();
  const setZoom = (zoom: EffectEditorState["zoom"]) => {
    store.setState((state) => ({ ...state, zoom, pan: undefined }));
  };
  usePageHotkeys(place.deviceScale, history, setZoom);
  return (
    <>
      <div className="editor-viewbar vfx-viewbar">
        {views}
        <StatusCapsule history={history} status={urgent ?? status} />
        <ClipZoom
          zoom={place.zoom}
          scale={place.deviceScale}
          onZoom={setZoom}
        />
      </div>
      <div className="vfx-body">
        <div className="vfx-work">
          <EffectStage view={stage} place={place} />
          {under}
          <EffectDock />
        </div>
        <div className="vfx-inspector">{inspector}</div>
      </div>
    </>
  );
}

/** The frame on screen: the picked one, else the middle one with a rim. */
export function useShownFrame() {
  const { store, effect } = useEffectEditor();
  const picked = useSelector(store, (state) => state.frame);
  const rims = framesWith(effect.frames, ({ rim }) => rim > 0);
  const middle = rims[Math.floor(rims.length / 2)];
  const index =
    picked ??
    (middle === undefined ? Math.floor(effect.frames.length / 2) : middle - 1);
  return {
    index,
    name: `F${index + 1}`,
    select: (frame: number) => {
      store.setState((state) => ({ ...state, frame }));
    },
  };
}

export const twoGrounds = (
  make: (ground: "snow" | "cave") => Omit<Pane, "ground" | "id">
): Pane[] =>
  (["snow", "cave"] as const).map((ground: Ground & ("snow" | "cave")) => ({
    ...make(ground),
    ground,
    id: ground,
  }));

const compareOptions = [
  ["before", "Before"],
  ["after", "After"],
  ["split", "Split"],
] as const satisfies readonly (readonly [Compare, string])[];

/** Before, After or both. Holding the Before key wins over the switch. */
export function useCompare(start: Compare) {
  const { store } = useEffectEditor();
  const chosen = useSelector(store, (state) => state.compare) ?? start;
  const held = useSelector(store, (state) => state.held);
  return {
    held,
    compare: held && chosen !== "split" ? "before" : chosen,
    views: (
      <Choice
        label="Compare"
        size="view"
        value={chosen}
        options={compareOptions}
        onChange={(compare) => {
          store.setState((state) => ({ ...turnPage(state, { compare }) }));
        }}
      />
    ),
  } as const;
}

/** What the panes show while a newer edit is on its way. */
export function PreviewTag({
  value,
}: {
  value: (recipe: "shown" | "asked") => string;
}) {
  const { preview } = useEffectEditor();
  return preview.state === "updating" ? (
    <output className="vfx-updating">
      Still showing {value("shown")} · {value("asked")} is coming
    </output>
  ) : null;
}
