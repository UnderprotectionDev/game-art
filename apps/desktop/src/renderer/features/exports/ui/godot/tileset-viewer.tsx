import type { GodotTilesetContent } from "@gameartcraft/contracts";
import { TabsContent } from "@gameartcraft/ui/components/tabs";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import type { ReactNode } from "react";

import { acceptsShortcuts } from "../../../../shortcuts";
import { stageScale } from "../../../animations/store/clip-editor-store";
import { initialSheet } from "../../../animations/store/sheet-store";
import type { SheetState } from "../../../animations/store/sheet-store";
import { ClipZoom } from "../../../animations/ui/clip-editor/clip-editor-shell";
import { zoomHotkeys } from "../../../animations/ui/clip-editor/clip-keys";
import { GroundChoice } from "../../../animations/ui/sprite-sheet/ground-choice";
import type { StageZoom } from "../../../editor/store/editor-store";
import { usePixelRatio } from "../../../image-viewer/ui/preview-scale";
import { ViewerTabs } from "./delivery-viewer";

const grounds = ["checker", "dark", "light"] as const;
/** The tile Paper selects. Every atlas has it. */
const firstShown = { x: 2, y: 1 };

/** What a view draws with. */
export interface TilesetStage {
  /** CSS px for one picture pixel. */
  scale: number;
  ground: string;
  /** The selected tile. */
  tile: number;
  onSelect: (tile: number) => void;
}

export interface TilesetTab {
  name: string;
  /** The widest picture of the view, in its own pixels. */
  width: number;
  /** The CSS px it gets while it fits. */
  room: number;
  render: (stage: TilesetStage) => ReactNode;
}

/** Whole device pixels as long as the picture isn't larger than its room. */
function fitScale({ width, room }: TilesetTab, dpr: number) {
  const scale = (room * dpr) / width;
  return scale < 1 ? scale : Math.floor(scale);
}

/** The picture side of a tileset: its views under named tabs. */
export function TilesetViewer({
  tileset: {
    atlas: { columns },
  },
  tabs,
  selected,
}: {
  tileset: GodotTilesetContent;
  tabs: readonly [TilesetTab, ...TilesetTab[]];
  /** The tile to look at first. */
  selected?: number;
}) {
  const surface = useCreateStore<HTMLElement | null>(null);
  const picked = useCreateStore({
    tab: tabs[0].name,
    tile: selected ?? firstShown.y * columns + firstShown.x + 1,
  });
  const { tab, tile } = useSelector(picked);
  const store = useCreateStore<SheetState>({ ...initialSheet, ground: "dark" });
  const { zoom, stage, ground } = useSelector(store);
  const dpr = usePixelRatio();
  const scaleOf = (view: TilesetTab) =>
    zoom === "fit"
      ? fitScale(view, dpr)
      : stageScale({ zoom, stage }, { width: 1, height: 1 }, dpr);
  const scale = scaleOf(tabs.find(({ name }) => name === tab) ?? tabs[0]);
  const setZoom = (next: StageZoom) => {
    store.setState((state) => ({ ...state, zoom: next }));
  };
  useHotkeys(zoomHotkeys(scale, setZoom), {
    enabled: () => acceptsShortcuts(surface.get()),
    ignoreInputs: true,
    ignoreDefaultPrevented: true,
    conflictBehavior: "allow",
  });
  return (
    <ViewerTabs
      ref={(node) => {
        surface.setState(() => node);
      }}
      label="Tileset"
      names={tabs.map(({ name }) => name)}
      tab={tab}
      onTab={(name) => {
        picked.setState((state) => ({ ...state, tab: name }));
      }}
      controls={
        <>
          <GroundChoice store={store} choices={grounds} />
          <ClipZoom zoom={zoom} scale={scale} onZoom={setZoom} />
        </>
      }
    >
      {tabs.map((view) => (
        <TabsContent
          key={view.name}
          value={view.name}
          className="godot-tileset-view"
        >
          {view.render({
            scale: scaleOf(view) / dpr,
            ground,
            tile,
            onSelect: (next) => {
              picked.setState((state) => ({ ...state, tile: next }));
            },
          })}
        </TabsContent>
      ))}
    </ViewerTabs>
  );
}
