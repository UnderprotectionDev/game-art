import { useEffect, useRef, useState } from "react";

import {
  useFrameLoop,
  useStaticMotion,
} from "@/features/product/ui/motion/motion-control";

import { beats } from "../beats";
import type { BeatId } from "../beats";
import { mapTarget, plotted, reached } from "../choices";
import { loadImage } from "../images";
import type { Picture } from "../images";
import type { Point } from "../route";
import { useShared } from "../state";

interface Need {
  /** Words of the notes that ask for this piece. */
  words: string;
  art: string;
  /** Stop where the piece is made. */
  stop: "turns" | "flight" | "familiar" | "jobs" | "effects" | "tiles" | "hud";
}

export const needs: Need[] = [
  { words: "an old wizard", art: "Wizard, 8 views", stop: "turns" },
  { words: "a stubborn owl", art: "Courier owl", stop: "familiar" },
  { words: "flies ahead", art: "Owl, flying clip", stop: "flight" },
  { words: "four kilns", art: "Dragonet", stop: "jobs" },
  { words: "a flooded road", art: "Marsh tiles", stop: "tiles" },
  { words: "spells", art: "Spell buttons", stop: "hud" },
  { words: "summon storms and spirits", art: "Spell effects", stop: "effects" },
];

export const orderOf = (stop: BeatId) =>
  beats.findIndex(({ id }) => id === stop);

/** Pieces of the list whose stop the visitor has left behind. */
function useProgress() {
  const furthest = useShared(reached, (state) => state);
  const done = needs.filter(({ stop }) => orderOf(stop) < furthest).length;
  return { done, total: needs.length, furthest };
}

/** The picture of the board, with room for the owl on its roof. */
const BOARD = { w: 232, h: 210, top: 18 };
const CARD = 44;
const PICTURE = 36;
const NOTE = { x: 72, y: 90, w: 88, h: 92 };
interface Card {
  /** Top-left corner on the board. */
  x: number;
  y: number;
  /** Row of `card-pics`. */
  row: number;
  /** Where its thread starts on the note. */
  knot: Point;
}
const CARDS: Record<Need["stop"], Card> = {
  turns: { x: 25, y: 52, row: 0, knot: [77, 99] },
  familiar: { x: 94, y: 45, row: 1, knot: [115, 97] },
  flight: { x: 163, y: 52, row: 2, knot: [152, 99] },
  jobs: { x: 23, y: 97, row: 3, knot: [72, 128] },
  tiles: { x: 165, y: 97, row: 4, knot: [157, 128] },
  hud: { x: 25, y: 142, row: 5, knot: [74, 166] },
  effects: { x: 163, y: 142, row: 6, knot: [155, 166] },
};
/** Pieces of `board.webp`. */
const PARTS = {
  note: { u: 232, v: 0 },
  card: { u: 320, v: 0 },
  seal: { u: 320, v: 44, size: 18 },
  lantern: { u: 320, v: 62, w: 16, h: 28 },
  owl: { u: 320, v: 90, w: 32, h: 34 },
  pictures: { u: 232, v: 124 },
};
const LANTERNS: Point[] = [
  [-1, 72],
  [217, 72],
];
const PERCH: Point = [38, 0];

type Context = CanvasRenderingContext2D;

/** A thread of whole pixels; a plucked one swings until it hangs still. */
function thread(
  context: Context,
  [fromX, fromY]: Point,
  [toX, toY]: Point,
  swing: number,
  isLit: boolean
) {
  const steps = Math.max(Math.abs(toX - fromX), Math.abs(toY - fromY));
  for (const [shift, colour] of [
    [1, "rgba(30, 14, 20, 0.5)"],
    [0, isLit ? "#ffe08a" : "#d8452f"],
  ] as const) {
    context.fillStyle = colour;
    for (let step = 0; step <= steps; step += 1) {
      const share = step / Math.max(1, steps);
      const sag = Math.sin(share * Math.PI) * (2 + swing);
      context.fillRect(
        Math.round(fromX + (toX - fromX) * share),
        Math.round(fromY + (toY - fromY) * share + sag) + shift,
        2,
        1
      );
    }
  }
}

function pin(context: Context, [x, y]: Point) {
  context.fillStyle = "#4b1512";
  context.fillRect(x - 1, y - 1, 5, 5);
  context.fillStyle = "#ec5a3a";
  context.fillRect(x, y, 3, 3);
  context.fillStyle = "#ffd0b0";
  context.fillRect(x, y, 1, 1);
}

interface Moment {
  time: number;
  still: boolean;
  open: string | null;
  /** When the pointer reached the open card. */
  since: number;
  furthest: number;
}

/** The whole board on one grid of pixels: wood, cards, threads and owl. */
function paint(context: Context, sheet: Picture, moment: Moment) {
  const { time, still, open, since, furthest } = moment;
  context.imageSmoothingEnabled = false;
  context.clearRect(0, 0, BOARD.w, BOARD.h);
  const part = (
    u: number,
    v: number,
    w: number,
    h: number,
    x: number,
    y: number
  ) => {
    context.drawImage(sheet, u, v, w, h, x, y, w, h);
  };
  part(0, 0, 232, 192, 0, BOARD.top);
  const { note, card, seal, lantern, owl, pictures } = PARTS;
  part(note.u, note.v, NOTE.w, NOTE.h, NOTE.x, NOTE.y);
  for (const [index, { stop }] of needs.entries()) {
    const { x, y, row } = CARDS[stop];
    const isOpen = open === stop;
    const lift = isOpen ? 2 : 0;
    if (isOpen) {
      context.fillStyle = "rgba(24, 10, 16, 0.42)";
      context.fillRect(x + 3, y + 5, CARD - 3, CARD - 3);
    }
    part(card.u + (index % 3) * CARD, card.v, CARD, CARD, x, y - lift);
    if (isOpen) {
      context.fillStyle = "rgba(255, 226, 130, 0.36)";
      context.fillRect(x + 4, y + 4 - lift, CARD - 8, CARD - 8);
    }
    // At rest the pictures take turns; the pointed one plays on.
    const turn = (time / 1400 + index * 0.43) % 3;
    const isPlaying = !still && (isOpen || turn < 1);
    const frame = isPlaying ? Math.floor(time / 130 + index) % 6 : 0;
    part(
      pictures.u + frame * PICTURE,
      pictures.v + row * PICTURE,
      PICTURE,
      PICTURE,
      x + 4,
      y + 4 - lift
    );
    if (orderOf(stop) < furthest) {
      part(
        seal.u + seal.size * 3,
        seal.v,
        seal.size,
        seal.size,
        x + CARD - 14,
        y + CARD - 15 - lift
      );
    }
  }
  for (const { stop } of needs) {
    const { x, y, knot } = CARDS[stop];
    const isOpen = open === stop;
    const age = (time - since) / 1000;
    const swing =
      isOpen && !still ? Math.sin(age * 30) * 5 * Math.exp(-age * 3.2) : 0;
    const toX = Math.min(x + CARD - 5, Math.max(x + 4, knot[0]));
    const toY = Math.min(y + CARD - 5, Math.max(y + 4, knot[1]));
    const lift = isOpen ? 2 : 0;
    thread(context, knot, [toX, toY - lift], swing, isOpen);
    pin(context, knot);
    pin(context, [toX - 1, toY - lift - 1]);
  }
  for (const [index, [x, y]] of LANTERNS.entries()) {
    const swing = still ? 0 : Math.floor(time / 210 + index * 1.6) % 4;
    part(lantern.u + swing * lantern.w, lantern.v, lantern.w, lantern.h, x, y);
  }
  // The owl on the roof looks round now and then.
  const beat = still ? 0 : Math.floor(time / 170) % 26;
  const look = beat < 6 ? beat : 0;
  part(owl.u + look * owl.w, owl.v, owl.w, owl.h, PERCH[0], PERCH[1]);
}

function BoardArt({
  open,
  furthest,
}: {
  open: string | null;
  furthest: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [sheet, setSheet] = useState<Picture | null>(null);
  const isStill = useStaticMotion();
  const plucked = useRef<{ open: string | null; at: number }>({
    open: null,
    at: 0,
  });
  useEffect(() => {
    let isActive = true;
    const load = async () => {
      const image = await loadImage("board");
      if (isActive) {
        setSheet(image);
      }
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- The story reads without its board.
    load().catch(() => null);
    return () => {
      isActive = false;
    };
  }, []);
  const show = (time: number) => {
    const context = canvas.current?.getContext("2d");
    if (context && sheet) {
      if (plucked.current.open !== open) {
        plucked.current = { open, at: time };
      }
      paint(context, sheet, {
        time,
        still: isStill,
        open,
        since: plucked.current.at,
        furthest,
      });
    }
  };
  useFrameLoop(
    (time) => {
      show(time);
      return true;
    },
    { target: canvas, enabled: sheet !== null }
  );
  useEffect(() => {
    if (isStill) {
      show(0);
    }
  });
  return (
    <canvas aria-hidden="true" height={BOARD.h} ref={canvas} width={BOARD.w} />
  );
}

const leave = () => {
  plotted.setState(() => null);
};
/** Shows a piece on the board and on the map table while it is pointed at. */
function point(stop: Need["stop"]) {
  const enter = () => {
    plotted.setState(() => stop);
  };
  return {
    onBlur: leave,
    onFocus: enter,
    onPointerEnter: enter,
    onPointerLeave: leave,
  };
}

/** The notice board: one story, and a thread to every piece it needs. */
export function Plan() {
  const { done, total, furthest } = useProgress();
  // The table on the map answers to the same piece.
  const open = useShared(plotted, (state) => state);
  const pointed = needs.find(({ stop }) => stop === open);
  const word = (index: number) => {
    const need = needs[index];
    return need === undefined ? null : (
      <button
        type="button"
        aria-haspopup="dialog"
        data-open={open === need.stop}
        {...point(need.stop)}
        onClick={() => {
          mapTarget.setState(() => need.stop);
        }}
      >
        {need.words}
      </button>
    );
  };
  return (
    <div className="plan">
      <noscript>
        <p>
          Enable JavaScript to play the demos, or read about each step below.
        </p>
        {needs.map(({ art, stop }) => (
          <a href={`#${stop}`} key={stop}>
            {art}
          </a>
        ))}
      </noscript>
      <div className="board">
        <BoardArt furthest={furthest} open={open} />
        <ul>
          {needs.map(({ art, stop }) => {
            const { x, y } = CARDS[stop];
            return (
              <li key={stop}>
                <a
                  className="card"
                  data-open={open === stop}
                  href={`#${stop}`}
                  style={{ ["--x" as string]: x, ["--y" as string]: y }}
                  {...point(stop)}
                >
                  <span className="sr-only">
                    {art}
                    {orderOf(stop) < furthest ? ", visited" : ""}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="notes">
        <span>
          You are {word(0)} on the road to the academy, with {word(1)} that{" "}
          {word(2)} of you. In the hills {word(3)} hatch your first dragon. Past{" "}
          {word(4)} you learn {word(5)} that {word(6)}.
        </span>
      </p>
      <footer>
        <output>{pointed ? pointed.art : `${done} / ${total} visited`}</output>
        <button
          type="button"
          aria-haspopup="dialog"
          className="to-map"
          onClick={() => {
            mapTarget.setState(() => true);
          }}
        >
          World map
        </button>
      </footer>
    </div>
  );
}
