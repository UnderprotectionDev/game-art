import { useEffect, useRef } from "react";

import { drawMap, placeAt } from "./atlas";
import { beats } from "./beats";
import { here, isLive, isMapOpen, travel, useLook } from "./choices";
import { Chrome } from "./frame";
import { Dock, Tracker, UnitFrame } from "./hud";
import { useShared } from "./state";
import { useMap } from "./use-map";
import { WorldMap } from "./world-map";

/** Side of the mini map's window, in art pixels. */
const WINDOW = 88;

function MiniMap() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useMap(canvas, (context, atlas) => {
    const { width, height } = atlas;
    const [x, y] = placeAt(travel.state);
    const left = Math.min(width - WINDOW, Math.max(0, x - WINDOW / 2));
    const top = Math.min(height - WINDOW, Math.max(0, y - WINDOW / 2));
    drawMap(context, atlas, travel.state, Math.round(left), Math.round(top));
  });
  return <canvas aria-hidden="true" height={88} ref={canvas} width={88} />;
}

/** The game's own HUD: a bare map first, then the kit made on the way. */
export function Overlay() {
  const hasKit = useLook("kit");
  const isWorking = useShared(isLive, (state) => state);
  useEffect(() => {
    isLive.setState(() => true);
    return () => {
      isLive.setState(() => false);
    };
  }, []);
  const current = useShared(here, (state) => state);
  const side = beats.find(({ id }) => id === current)?.side ?? "wide";
  const isShow = current === "hud" && hasKit;
  return (
    <div
      className="overlay"
      data-kit={hasKit}
      data-live={isWorking}
      data-side={side}
      data-stop={current}
    >
      <button
        aria-label="Open the world map and the feature list"
        className="minimap"
        data-part="map"
        onClick={() => {
          isMapOpen.setState(() => true);
        }}
        type="button"
      >
        <MiniMap />
        {hasKit ? <Chrome part="map" /> : null}
      </button>
      {isShow ? <UnitFrame /> : null}
      {isShow ? <Tracker /> : null}
      {hasKit ? <Dock /> : null}
      <WorldMap />
    </div>
  );
}
