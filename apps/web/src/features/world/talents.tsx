import { Lock } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import {
  useFrameLoop,
  useStaticMotion,
} from "@/features/product/ui/motion/motion-control";

import { Chrome } from "./frame";
import {
  canLearn,
  isOpen,
  levelAt,
  schools,
  talents,
  talentsLeft,
} from "./hero";
import type { Ranks, Talent, TalentId } from "./hero";
import {
  forgetTalents,
  hero,
  learnTalent,
  road,
  tryTalent,
} from "./hero-state";
import { loadImage } from "./images";
import type { Picture } from "./images";
import { useShared } from "./state";

/** Size of the drawn tree, in art pixels; three schools of 60 side by side. */
const TREE = { w: 180, h: 188 };
/** Middle of the four nodes of a school. */
const NODES = [
  [30, 22],
  [19, 67],
  [41, 107],
  [30, 160],
] as const;
const LIGHTS = {
  storm: ["#f0a63c", "#fff3c4"],
  wild: ["#6fae3a", "#e4ffb0"],
  moon: ["#9a62ea", "#f0dcff"],
} as const;

function spotOf({ id, school }: Talent) {
  const column = schools.findIndex((one) => one.id === school);
  const place = talents
    .filter((one) => one.school === school)
    .findIndex((one) => one.id === id);
  const [x, y] = NODES[place] ?? NODES[0];
  return { x: x + column * 60, y };
}

/** Boughs between the nodes: dark until learned, then sap runs through. */
function drawBoughs(
  context: CanvasRenderingContext2D,
  ground: Picture | null,
  ranks: Ranks,
  time: number
) {
  context.clearRect(0, 0, TREE.w, TREE.h);
  if (ground) {
    context.drawImage(ground, 0, 0);
  }
  for (const talent of talents) {
    const to = spotOf(talent);
    for (const parent of talents) {
      const after: readonly TalentId[] = talent.after;
      if (!after.includes(parent.id)) {
        continue;
      }
      const from = spotOf(parent);
      const isLit = ranks[parent.id] > 0;
      const isFull = isLit && ranks[talent.id] > 0;
      const [colour, bright] = LIGHTS[talent.school];
      const long = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y));
      const drop = Math.floor(time / 45) % (long * 2);
      for (const [wide, paint] of [
        [5, "#0b0b22"],
        [3, isLit ? colour : "#3b3f74"],
      ] as const) {
        context.fillStyle = paint;
        for (let step = 0; step <= long; step += 1) {
          // A road that is open but not taken yet is dotted.
          if (wide === 3 && isLit && !isFull && step % 6 > 2) {
            continue;
          }
          context.fillRect(
            Math.round(from.x + ((to.x - from.x) * step) / long) - 2,
            Math.round(from.y + ((to.y - from.y) * step) / long) - 1,
            wide,
            wide
          );
        }
      }
      if (isFull && drop < long) {
        context.fillStyle = bright;
        context.fillRect(
          Math.round(from.x + ((to.x - from.x) * drop) / long) - 2,
          Math.round(from.y + ((to.y - from.y) * drop) / long) - 1,
          3,
          3
        );
      }
    }
  }
}

function Boughs({ ranks }: { ranks: Ranks }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ground, setGround] = useState<Picture | null>(null);
  const isStill = useStaticMotion();
  const paint = (time: number) => {
    const context = canvas.current?.getContext("2d");
    if (context) {
      drawBoughs(context, ground, ranks, time);
    }
  };
  useEffect(() => {
    let isActive = true;
    const load = async () => {
      const image = await loadImage("hud/talents");
      if (isActive) {
        setGround(image);
      }
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- The boughs stay on plain blue.
    load().catch(() => null);
    return () => {
      isActive = false;
    };
  }, []);
  useFrameLoop((time) => {
    paint(time);
    return true;
  });
  useEffect(() => {
    if (isStill) {
      paint(0);
    }
  });
  return (
    <canvas aria-hidden="true" height={TREE.h} ref={canvas} width={TREE.w} />
  );
}

/** Three schools; every node shows on the next spell what it does. */
export function Talents() {
  const state = useShared(hero, (current) => current);
  const { ranks } = state;
  const level = useShared(road, (at) => levelAt(at, state.earned).level);
  const [shown, setShown] = useState<TalentId>("fork");
  const left = talentsLeft(state, level);
  const talent = talents.find(({ id }) => id === shown) ?? talents[0];
  const rank = ranks[talent.id];
  const parents = talents.filter(({ id }) =>
    (talent.after as readonly TalentId[]).includes(id)
  );
  const says: readonly string[] = talent.says;
  return (
    <>
      <p className="points" data-empty={left === 0}>
        <b>{left}</b> {left === 1 ? "talent point" : "talent points"}
        <button
          disabled={Object.values(ranks).every((value) => value === 0)}
          onClick={forgetTalents}
          type="button"
        >
          Reset
        </button>
      </p>
      <ul className="schools">
        {schools.map(({ id, name }) => (
          <li data-school={id} key={id}>
            {name}
          </li>
        ))}
      </ul>
      <div className="tree">
        <Boughs ranks={ranks} />
        <ul aria-label="Talents">
          {talents.map((node) => {
            const { x, y } = spotOf(node);
            const value = ranks[node.id];
            const isReachable = isOpen(ranks, node.id);
            const isReady = canLearn(state, node.id, level);
            const status = isReachable ? "" : ", locked";
            return (
              <li
                data-school={node.school}
                data-state={
                  (value === node.ranks && "full") ||
                  (value > 0 && "learned") ||
                  (isReachable && "open") ||
                  "locked"
                }
                data-ready={isReady}
                key={node.id}
                style={{
                  ["--x" as string]: x - 18,
                  ["--y" as string]: y - 18,
                }}
              >
                <button
                  aria-label={`${node.name}, ${value} of ${node.ranks}${status}`}
                  aria-pressed={shown === node.id}
                  onClick={() => {
                    setShown(node.id);
                    learnTalent(node.id);
                  }}
                  onFocus={() => {
                    setShown(node.id);
                  }}
                  onPointerEnter={() => {
                    setShown(node.id);
                  }}
                  type="button"
                >
                  <Chrome part={value > 0 ? "slot-on" : "slot"} />
                  <img
                    alt=""
                    className="item"
                    height={28}
                    src={`/art/world/hud/talent-${node.id}.webp`}
                    width={28}
                  />
                  {isReachable ? null : (
                    <Lock aria-hidden="true" size={16} strokeWidth={3} />
                  )}
                  <b>
                    {value}/{node.ranks}
                  </b>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="talent-card" data-school={talent.school}>
        <h4>
          {talent.name}
          <span>
            {rank} / {talent.ranks}
          </span>
        </h4>
        <ol>
          {says.map((line, index) => (
            <li data-on={index < rank} key={line}>
              <b>{index + 1}</b>
              {line}
            </li>
          ))}
        </ol>
        {rank > 0 ? (
          <button
            onClick={() => {
              tryTalent(talent.id);
            }}
            type="button"
          >
            Show it
          </button>
        ) : (
          <small>
            {isOpen(ranks, talent.id)
              ? "Press the node to learn it"
              : `Needs ${parents.map(({ name }) => name).join(" or ")}`}
          </small>
        )}
      </div>
    </>
  );
}
