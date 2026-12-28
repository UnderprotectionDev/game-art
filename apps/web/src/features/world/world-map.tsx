import { Button } from "@gameartcraft/ui/components/button";
import { buttonVariants } from "@gameartcraft/ui/components/button-variants";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@gameartcraft/ui/components/dialog";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRef, useState } from "react";

import { drawMap, pinOf, placeAt } from "./atlas";
import { beats, ZONES } from "./beats";
import { here, mapTarget, reached, travel } from "./choices";
import { features } from "./features";
import { useShared } from "./state";
import { useMap } from "./use-map";

const WIDTH = 512;
const HEIGHT = 384;
/** Whole canvas pixels per art pixel; the page scales the canvas to fit. */
const GRAIN = 4;

/** Lands of the atlas, each with the first stop that lies in it. */
const lands = [
  { zone: "meadow", x: 80, y: 40, stop: 0 },
  { zone: "lane", x: 222, y: 90, stop: 1 },
  { zone: "ember", x: 400, y: 22, stop: 3 },
  { zone: "snow", x: 450, y: 96, stop: 4 },
  { zone: "garden", x: 293, y: 100, stop: 5 },
  { zone: "sands", x: 78, y: 98, stop: 6 },
  { zone: "court", x: 316, y: 254, stop: 7 },
  { zone: "marsh", x: 50, y: 348, stop: 8 },
  { zone: "cavern", x: 184, y: 266, stop: 9 },
  { zone: "night", x: 270, y: 272, stop: 11 },
  { zone: "dawn", x: 398, y: 268, stop: 13 },
];

function pinImage(index: number) {
  return `/art/world/hud/pin-${String(index + 1).padStart(2, "0")}.webp`;
}

/** One stop at a time: where it lies, and what the app does there. */
function StopCard({
  stop,
  onLeave,
  onTurn,
}: {
  stop: number;
  onLeave: () => void;
  onTurn: (next: number) => void;
}) {
  const beat = beats.at(stop);
  if (!beat) {
    return null;
  }
  const land = lands.findLast((other) => other.stop <= stop);
  const items = features[beat.id];
  return (
    <aside className="surface stop-card">
      <header>
        <img alt="" height={48} src={pinImage(stop)} width={48} />
        <div>
          <h3>{beat.tab}</h3>
          <p>{ZONES[land?.zone ?? ""]}</p>
        </div>
      </header>
      <ul key={beat.id}>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <a className={buttonVariants()} href={`#${beat.id}`} onClick={onLeave}>
        Walk here
      </a>
      <footer>
        <Button
          aria-label="Previous stop"
          disabled={stop === 0}
          onClick={() => {
            onTurn(stop - 1);
          }}
          size="icon"
          variant="ghost"
        >
          <ChevronLeft />
        </Button>
        <span className="data">
          {stop + 1} of {beats.length}
        </span>
        <Button
          aria-label="Next stop"
          disabled={stop === beats.length - 1}
          onClick={() => {
            onTurn(stop + 1);
          }}
          size="icon"
          variant="ghost"
        >
          <ChevronRight />
        </Button>
      </footer>
    </aside>
  );
}

function Sheet({ onLeave }: { onLeave: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const furthest = useShared(reached, (state) => state);
  const [stop, setStop] = useState(() =>
    Math.max(
      0,
      beats.findIndex(
        ({ id }) =>
          id ===
          (typeof mapTarget.state === "string" ? mapTarget.state : here.state)
      )
    )
  );
  const small = useRef<HTMLCanvasElement | null>(null);
  useMap(canvas, (context, atlas) => {
    small.current ??= Object.assign(document.createElement("canvas"), {
      width: WIDTH,
      height: HEIGHT,
    });
    const art = small.current.getContext("2d");
    if (art) {
      drawMap(art, atlas, travel.state, 0, 0);
      context.imageSmoothingEnabled = false;
      context.drawImage(small.current, 0, 0, WIDTH * GRAIN, HEIGHT * GRAIN);
    }
  });
  const [heroX, heroY] = placeAt(travel.state);
  return (
    <div className="atlas">
      <div className="atlas-sheet">
        <canvas
          aria-hidden="true"
          height={HEIGHT * GRAIN}
          ref={canvas}
          width={WIDTH * GRAIN}
        />
        <span
          aria-hidden="true"
          className="atlas-hero"
          style={{
            left: `${(heroX / WIDTH) * 100}%`,
            top: `${(heroY / HEIGHT) * 100}%`,
          }}
        >
          <img alt="" height={48} src="/art/world/portrait.webp" width={48} />
        </span>
        {lands.map(({ zone, x, y }) => (
          <p
            className="land"
            key={zone}
            style={{
              left: `${(x / WIDTH) * 100}%`,
              top: `${(y / HEIGHT) * 100}%`,
            }}
          >
            {ZONES[zone]}
          </p>
        ))}
        {beats.map(({ id, tab, title }, index) => {
          const [x, y] = pinOf(index);
          return (
            <button
              aria-label={`${tab}: ${title}`}
              aria-pressed={index === stop}
              className="pin"
              data-seen={index <= furthest}
              key={id}
              onClick={() => {
                setStop(index);
              }}
              onFocus={() => {
                setStop(index);
              }}
              style={{ left: `${x}%`, top: `${y}%` }}
              type="button"
            >
              <img alt="" height={32} src={pinImage(index)} width={32} />
              <span aria-hidden="true">{tab}</span>
            </button>
          );
        })}
      </div>
      <div className="atlas-side">
        <header>
          <DialogTitle>World map</DialogTitle>
          <DialogDescription>
            {Math.max(0, furthest + 1)} of {beats.length} places found
          </DialogDescription>
        </header>
        <StopCard onLeave={onLeave} onTurn={setStop} stop={stop} />
      </div>
      <i aria-hidden="true" className="atlas-frame" />
    </div>
  );
}

function toggle(next: boolean) {
  mapTarget.setState(() => next);
}

/** The whole island on the whole screen, like the map key of a game. */
export function WorldMap() {
  const isOpen = useShared(mapTarget, Boolean);
  return (
    <Dialog onOpenChange={toggle} open={isOpen}>
      <DialogContent
        className="world-map"
        initialFocus={() =>
          document.querySelector<HTMLElement>('.pin[aria-pressed="true"]')
        }
      >
        <Sheet
          onLeave={() => {
            toggle(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
