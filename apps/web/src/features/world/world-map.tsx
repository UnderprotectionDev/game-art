import { Button } from "@gameartcraft/ui/components/button";
import { buttonVariants } from "@gameartcraft/ui/components/button-variants";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@gameartcraft/ui/components/dialog";
import { ChevronLeft, ChevronRight, Minus, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { drawMap, pinOf, placeAt } from "./atlas";
import { beats, ZONES } from "./beats";
import { here, mapTarget, reached, travel } from "./choices";
import { features } from "./features";
import { useShared } from "./state";
import { useMap } from "./use-map";

const WIDTH = 512;
const HEIGHT = 384;
/** Room the card takes from the map on a wide screen, in CSS pixels. */
const CARD = 380;

/** Lands of the atlas, each with the first stop that lies in it. */
const lands = [
  { zone: "meadow", x: 80, y: 40, stop: 0 },
  { zone: "lane", x: 222, y: 90, stop: 1 },
  { zone: "ember", x: 400, y: 22, stop: 3 },
  { zone: "snow", x: 420, y: 88, stop: 4 },
  { zone: "garden", x: 293, y: 100, stop: 5 },
  { zone: "sands", x: 104, y: 98, stop: 6 },
  { zone: "court", x: 228, y: 264, stop: 7 },
  { zone: "marsh", x: 50, y: 348, stop: 8 },
  { zone: "cavern", x: 165, y: 268, stop: 9 },
  { zone: "night", x: 270, y: 268, stop: 11 },
  { zone: "dawn", x: 357, y: 262, stop: 13 },
];

/** Cloud banks over the stops nobody has reached. */
const banks = beats.flatMap((_, index) => {
  const [x, y] = pinOf(index);
  return [
    { id: `${index}a`, index, x: x - 5, y: y - 13, image: (index % 3) + 1 },
    {
      id: `${index}b`,
      index,
      x: x + 5,
      y: y - 4,
      image: ((index + 1) % 3) + 1,
    },
  ];
});

function pinImage(index: number) {
  return `/art/world/hud/pin-${String(index + 1).padStart(2, "0")}.webp`;
}

/** Smallest whole zoom at which the sea never ends. */
function coverZoom() {
  return Math.max(
    2,
    Math.ceil(Math.max(innerWidth / WIDTH, innerHeight / HEIGHT))
  );
}

/** Drag, zoom and focus for the sheet the map is painted on. */
function useSheet(stop: number) {
  const view = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(coverZoom);
  const at = useRef({ x: 0, y: 0 });

  const move = (x: number, y: number, isSmooth: boolean) => {
    const node = sheet.current;
    if (!node) {
      return;
    }
    const left = Math.min(0, Math.max(innerWidth - WIDTH * zoom, x));
    const top = Math.min(0, Math.max(innerHeight - HEIGHT * zoom, y));
    at.current = { x: left, y: top };
    node.dataset.smooth = String(isSmooth);
    node.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  };
  const moveRef = useRef(move);
  useEffect(() => {
    moveRef.current = move;
  });

  useEffect(() => {
    const [x, y] = pinOf(stop);
    const isWide = innerWidth > 900;
    const middleX = isWide ? (innerWidth - CARD) / 2 : innerWidth / 2;
    const middleY = innerHeight * (isWide ? 0.5 : 0.3);
    moveRef.current(
      middleX - (x / 100) * WIDTH * zoom,
      middleY - (y / 100) * HEIGHT * zoom,
      true
    );
  }, [stop, zoom]);

  useEffect(() => {
    const node = view.current;
    if (!node) {
      return () => null;
    }
    let from: { x: number; y: number; left: number; top: number } | null = null;
    const press = ({ clientX, clientY, target }: PointerEvent) => {
      if (target instanceof Element && target.closest("button") === null) {
        const { x, y } = at.current;
        from = { x: clientX, y: clientY, left: x, top: y };
        node.dataset.held = "true";
      }
    };
    const drag = ({ clientX, clientY }: PointerEvent) => {
      if (from) {
        moveRef.current(
          from.left + clientX - from.x,
          from.top + clientY - from.y,
          false
        );
      }
    };
    const release = () => {
      from = null;
      delete node.dataset.held;
    };
    const roll = (event: WheelEvent) => {
      event.preventDefault();
      const { x, y } = at.current;
      moveRef.current(x - event.deltaX, y - event.deltaY, false);
    };
    node.addEventListener("pointerdown", press);
    window.addEventListener("pointermove", drag);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    node.addEventListener("wheel", roll, { passive: false });
    return () => {
      node.removeEventListener("pointerdown", press);
      window.removeEventListener("pointermove", drag);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
      node.removeEventListener("wheel", roll);
    };
  }, []);

  return { view, sheet, zoom, setZoom };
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
        <img alt="" height={64} src={pinImage(stop)} width={64} />
        <div>
          <h3>{beat.tab}</h3>
          <p>{ZONES[land?.zone ?? ""]}</p>
        </div>
      </header>
      <p>{beat.title}</p>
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
  const { view, sheet, zoom, setZoom } = useSheet(stop);
  useMap(canvas, (context, atlas) => {
    drawMap(context, atlas, travel.state, 0, 0);
  });
  const [heroX, heroY] = placeAt(travel.state);
  const least = coverZoom();
  return (
    <>
      <div className="atlas" ref={view}>
        <div
          className="atlas-sheet"
          ref={sheet}
          style={{ width: WIDTH * zoom, height: HEIGHT * zoom }}
        >
          <canvas
            aria-hidden="true"
            height={HEIGHT}
            ref={canvas}
            width={WIDTH}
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
          {banks.map(({ id, index, x, y, image }) => (
            <img
              alt=""
              className="bank"
              data-gone={index <= furthest}
              key={id}
              src={`/art/world/hud/cloud-${image}.webp`}
              style={{ left: `${x}%`, top: `${y}%`, zoom }}
            />
          ))}
          {lands.map(({ zone, x, y, stop: first }) => (
            <p
              className="land"
              data-seen={first <= furthest}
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
                  // A pin outside the window comes into view for the keyboard.
                  setStop(index);
                }}
                style={{ left: `${x}%`, top: `${y}%` }}
                type="button"
              >
                <img alt="" height={64} src={pinImage(index)} width={64} />
                <span aria-hidden="true">{tab}</span>
              </button>
            );
          })}
        </div>
      </div>
      <i aria-hidden="true" className="atlas-frame" />
      <img
        alt=""
        className="atlas-compass"
        height={144}
        src="/art/world/hud/compass.webp"
        width={144}
      />
      <div className="atlas-title">
        <DialogTitle>World map</DialogTitle>
        <DialogDescription>
          {Math.max(0, furthest + 1)} of {beats.length} places found. Pick one
          to see what the app does there.
        </DialogDescription>
      </div>
      <div className="surface atlas-zoom">
        <Button
          aria-label="Zoom in"
          disabled={zoom >= least + 2}
          onClick={() => {
            setZoom(zoom + 1);
          }}
          size="icon"
          variant="ghost"
        >
          <Plus />
        </Button>
        <Button
          aria-label="Zoom out"
          disabled={zoom <= least}
          onClick={() => {
            setZoom(zoom - 1);
          }}
          size="icon"
          variant="ghost"
        >
          <Minus />
        </Button>
      </div>
      <StopCard onLeave={onLeave} onTurn={setStop} stop={stop} />
    </>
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
