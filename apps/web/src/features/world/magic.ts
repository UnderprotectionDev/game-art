import { hit, planCast } from "./hero";
import type { TalentId } from "./hero";
import { earn, feel, hero, levelNow, numbersNow } from "./hero-state";
import { regain } from "./mana";
import type { Point } from "./route";
import type { Scene } from "./scene";

const MOONFIRE = ["#fbe9ff", "#c069ff", "#6a2fd0"];
/** Where the spells of a fork land, beside the first one. */
const FORKS = [
  [44, 26],
  [-44, 26],
] as const;
/** Four corners around the target, wider than deep, as the ground lies. */
const AROUND = [
  [-74, -18],
  [70, -24],
  [-50, 34],
  [56, 32],
] as const;

let turn = 0;

const SPRAYS = {
  stars: {
    count: 34,
    colours: ["#fff9e0", "#ffce3e", "#f0861c"],
    speed: 96,
    lift: 70,
    pull: 190,
    life: 1100,
    size: 3,
  },
  petals: {
    count: 26,
    colours: ["#ff9ab8", "#e8536f", "#a6cf3c"],
    speed: 88,
    lift: 26,
    pull: 40,
    life: 1200,
    size: 3,
  },
  sparks: {
    count: 14,
    colours: ["#fff9e0", "#ffe08a", "#f0a63c"],
    speed: 74,
    lift: 20,
    pull: 130,
    life: 520,
  },
};

const spray = (
  scene: Scene,
  [x, y]: Point,
  time: number,
  kind: keyof typeof SPRAYS
) => {
  scene.effects.burst(x, y, time, SPRAYS[kind]);
};

interface Options {
  /** The wizard practises on his own; the visitor learns nothing from it. */
  isPractice?: boolean;
  /** A talent the visitor just learned, so its turn always comes. */
  shown?: TalentId | undefined;
}

/** One cast with everything the talents and the clothes add to it. */
export function conjure(
  scene: Scene,
  [x, y]: Point,
  time: number,
  spell: number,
  { isPractice = false, shown }: Options = {}
) {
  turn += 1;
  const { ranks } = hero.state;
  const plan = planCast(ranks, turn, shown);
  const numbers = numbersNow();
  const colours = plan.moonfire > 0 ? MOONFIRE : undefined;
  let isFirst = true;

  /** Damage over whatever stands where the spell came down. */
  const strike = (at: number, to: Point, share: number) => {
    if (!scene.isTarget(to[0], to[1])) {
      return;
    }
    // Trying golden fury shows gold, whatever the dice say.
    const luck = shown === "fury" && isFirst ? 0 : Math.random();
    isFirst = false;
    const { amount, isGold } = hit(numbers, share, luck, Math.random());
    scene.strikes.number(
      to[0],
      to[1] - 74,
      at,
      `${amount}${isGold ? "!" : ""}`,
      isGold ? "gold" : "plain"
    );
    if (isGold) {
      scene.effects.shake(at, 60 + numbers.power);
      if (plan.hasStars) {
        spray(scene, to, at, "stars");
      }
    }
    if (!isPractice) {
      const before = levelNow();
      earn(isGold ? 10 : 6);
      if (isGold) {
        feel("grin", 900);
      }
      if (levelNow() > before) {
        scene.strikes.rise(at);
        feel("grin", 1600);
      }
    }
  };

  const throwAt = (
    to: Point,
    delay: number,
    share: number,
    extra: { row?: number; isPale?: boolean; isOwl?: boolean } = {},
    onLand?: (at: number) => void
  ) => {
    scene.cast(to[0], to[1], time + delay, extra.row ?? spell, {
      colours,
      glow: numbers.glow,
      isPale: extra.isPale === true,
      isOwl: extra.isOwl === true,
      hasTrail: plan.moonfire > 1,
      isExtra: delay > 0,
      onLand: (at) => {
        strike(at, to, share);
        onLand?.(at);
      },
    });
  };

  throwAt([x, y], 0, 1, {}, (at) => {
    if (plan.ring > 0) {
      spray(scene, [x, y], at, "petals");
      scene.effects.ring(x, y, at, "#ff9ab8", plan.ring);
      scene.effects.ring(x, y, at + 110, "#a6cf3c", plan.ring * 0.7);
    }
    if (plan.siphon > 0) {
      scene.strikes.drain([x, y - 20], at + 260, plan.siphon);
      regain(plan.siphon, at);
    }
    let from: Point = [x, y - 30];
    for (const [jump, to] of scene.others(x, y, plan.jumps).entries()) {
      const start = at + 180 + jump * 240;
      const source = from;
      const end: Point = [to[0], to[1] - 30];
      scene.strikes.later(start, (now) => {
        scene.strikes.arc(source, end, now);
        spray(scene, end, now, "sparks");
        strike(now, to, 0.5);
      });
      from = end;
    }
    if (plan.stings > 0) {
      scene.bloom([x, y], at + 420, 1, { hold: plan.stings * 420 });
      for (let sting = 1; sting <= plan.stings; sting += 1) {
        scene.strikes.later(at + 420 + sting * 400, (now) => {
          if (scene.isTarget(x, y)) {
            const { amount } = hit(numbers, 0.12, 1, Math.random());
            scene.strikes.number(x, y - 40, now, String(amount), "leaf");
          }
        });
      }
    }
    for (let echo = 1; echo <= plan.echoes; echo += 1) {
      scene.strikes.later(at + echo * 520, (now) => {
        scene.bloom([x, y], now, spell, { isPale: true });
        strike(now, [x, y], 0.4);
      });
    }
    for (const [index, row] of plan.finale.entries()) {
      const [offX, offY] = AROUND[index % AROUND.length] ?? [0, 0];
      scene.strikes.later(at + 340 + index * 130, (now) => {
        scene.bloom([x + offX, y + offY], now, row);
        strike(now, [x, y], 0.5);
      });
    }
  });
  for (const [offX, offY] of FORKS.slice(0, plan.forks)) {
    throwAt([x + offX, y + offY], 90, 0.4);
  }
  for (let owl = 0; owl < plan.owls; owl += 1) {
    throwAt([x + (owl === 0 ? 18 : -18), y + 8], 320 + owl * 240, 0.35, {
      isOwl: true,
    });
  }
}
