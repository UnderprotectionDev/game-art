import { useEffect, useRef } from "react";

import { drawMap, placeAt } from "./atlas";
import { beats } from "./beats";
import { here, isLive, mapTarget, travel, useLook } from "./choices";
import { Chrome } from "./frame";
import { Dock, Satchel, Tracker, UnitFrame } from "./hud";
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

/** Past the magic, the road needs the screen: the kit folds into a bag. */
const FOLDED = new Set(["library", "batch", "export"]);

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
  const isFolded = FOLDED.has(current);
  const isShow = hasKit && !isFolded;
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
          mapTarget.setState(() => true);
        }}
        type="button"
      >
        <MiniMap />
        {hasKit ? <Chrome part="map" /> : null}
      </button>
      {isShow ? <UnitFrame /> : null}
      {isShow && current !== "effects" ? <Tracker /> : null}
      {isShow ? <Dock /> : null}
      {hasKit && isFolded ? <Satchel /> : null}
      <WorldMap />
    </div>
  );
}
