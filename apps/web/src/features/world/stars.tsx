import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";

import {
  useFrameLoop,
  useStaticMotion,
} from "@/features/product/ui/motion/motion-control";

import type { Point } from "./route";

/** CSS pixels per star pixel. */
const SIZE = 3;
/** Stars in one figure; the next click starts another. */
const FIGURE = 6;
const NAMES = [
  "The Crooked Broom",
  "The Lesser Owl",
  "The Spilled Potion",
  "The Late Apprentice",
  "The Sleeping Dragon",
  "The Tall Hat",
];

/** A wizard's hat, as shares of the visible sky; it shows what a click does. */
const HAT: Point[] = [
  [0.31, 0.2],
  [0.345, 0.19],
  [0.36, 0.13],
  [0.35, 0.09],
  [0.39, 0.13],
  [0.4, 0.19],
  [0.435, 0.195],
];

/** A dotted line between two stars, `share` of the way done. */
function join(
  context: CanvasRenderingContext2D,
  [ax, ay]: Point,
  [bx, by]: Point,
  share: number
) {
  const steps = Math.floor(Math.hypot(bx - ax, by - ay) / 3);
  for (let step = 2; step < steps * share - 1; step += 1) {
    const x = ax + ((bx - ax) * step) / steps;
    const y = ay + ((by - ay) * step) / steps;
    context.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
}

function star(
  context: CanvasRenderingContext2D,
  [x, y]: Point,
  age: number,
  twinkle: number
) {
  // It lands large and settles into a small cross.
  const reach = age < 240 ? 7 - Math.floor(age / 48) : 2 + twinkle;
  context.fillStyle = "#ffd98a";
  context.fillRect(x - reach, y, reach * 2 + 1, 1);
  context.fillRect(x, y - reach, 1, reach * 2 + 1);
  context.fillStyle = "#ffffff";
  context.fillRect(x - 1, y - 1, 3, 3);
}

interface Star {
  at: Point;
  born: number;
}

/** Stars the visitor hangs in the sky, joined into figures. */
export function Constellations({
  stage,
}: {
  stage: RefObject<HTMLDivElement | null>;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const figures = useRef<Star[][]>([]);
  const isStill = useStaticMotion();
  const [named, setNamed] = useState<{ name: string; at: Point } | null>(null);

  const paint = (time: number) => {
    const node = canvas.current;
    const context = node?.getContext("2d");
    if (!node || !context) {
      return;
    }
    const width = Math.ceil(node.clientWidth / SIZE);
    const height = Math.ceil(node.clientHeight / SIZE);
    if (node.width !== width || node.height !== height) {
      node.width = width;
      node.height = height;
    }
    context.clearRect(0, 0, width, height);
    const side = innerWidth / SIZE;
    const left = (width - side) / 2;
    const seen = innerHeight / SIZE;
    const top = height - seen;
    const isNarrow = innerWidth < 900;
    const hat = HAT.map(([x, y], index) => ({
      at: [
        Math.round(left + (isNarrow ? x * 2.6 - 0.5 : x) * side),
        Math.round(top + y * seen),
      ] as Point,
      born: index * -900,
    }));
    for (const [row, figure] of [hat, ...figures.current].entries()) {
      for (const [index, { at, born }] of figure.entries()) {
        const age = time - born;
        const last = index === 0 ? undefined : figure.at(index - 1);
        if (last) {
          context.fillStyle = row === 0 ? "#8f93d6" : "#ffe9b0";
          join(context, last.at, at, isStill ? 1 : Math.min(1, age / 420));
        }
        const twinkle = Math.sin(time / 640 + index * 2 + row) > 0.72 ? 1 : 0;
        star(context, at, isStill ? 1000 : age, twinkle);
      }
    }
  };
  useFrameLoop(
    (time) => {
      paint(time);
      return true;
    },
    { target: canvas }
  );

  const paintRef = useRef(paint);
  useEffect(() => {
    paintRef.current = paint;
    if (isStill) {
      paint(0);
    }
  });
  useEffect(() => {
    const node = stage.current;
    if (!node) {
      return () => null;
    }
    let from: Point = [0, 0];
    const press = ({ clientX, clientY }: PointerEvent) => {
      from = [clientX, clientY];
    };
    const hang = ({ clientX, clientY, target }: MouseEvent) => {
      const box = canvas.current?.getBoundingClientRect();
      const isPanel =
        target instanceof Element && target.closest(".layers") !== null;
      const isDrag = Math.hypot(clientX - from[0], clientY - from[1]) > 6;
      const isApart = node.dataset.apart === "true";
      if (!box || isPanel || isDrag || isApart) {
        return;
      }
      const at: Point = [
        Math.round((clientX - box.left) / SIZE),
        Math.round((clientY - box.top) / SIZE),
      ];
      // Mountains stand in front of the lower sky.
      if (at[1] * SIZE > box.height * 0.6) {
        return;
      }
      const now = performance.now();
      const last = figures.current.at(-1);
      if (last && last.length < FIGURE) {
        last.push({ at, born: now });
      } else {
        figures.current = [...figures.current.slice(-3), [{ at, born: now }]];
        setNamed(null);
      }
      const figure = figures.current.at(-1) ?? [];
      if (figure.length === FIGURE) {
        const xs = figure.map(({ at: [x] }) => x);
        const ys = figure.map(({ at: [, y] }) => y);
        setNamed({
          name: NAMES[(xs[0] ?? 0) % NAMES.length] ?? "",
          at: [
            ((Math.min(...xs) + Math.max(...xs)) / 2) * SIZE,
            (Math.max(...ys) + 8) * SIZE,
          ],
        });
      }
      paintRef.current(now);
    };
    node.addEventListener("pointerdown", press);
    node.addEventListener("click", hang);
    return () => {
      node.removeEventListener("pointerdown", press);
      node.removeEventListener("click", hang);
    };
  }, [stage]);

  return (
    <>
      <canvas className="stars" ref={canvas} />
      {named ? (
        <p
          className="star-name"
          style={{ left: named.at[0], top: named.at[1] }}
        >
          {named.name}
        </p>
      ) : null}
    </>
  );
}
