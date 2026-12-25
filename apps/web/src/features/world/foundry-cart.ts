import type { SlotState } from "./choices";
import type { View } from "./draw";
import type { Effects } from "./effects";
import { CART, CRUCIBLE, drawFrame, EGG, KILNS, WHEELS } from "./foundry-art";
import type { Context } from "./foundry-art";
import type { Picture } from "./images";
import type { Point } from "./route";

/** Rows of the cart in the sheet. */
const LOADS = { coal: 0, eggs: 1, empty: 2 };
type Load = keyof typeof LOADS;

/** Map pixels per second. */
const SPEED = 82;
/** The forge fills the cart here, and the crucible there. */
const COALS = 142;
const [MOULD] = CRUCIBLE.at;
const HOP = 460;
/** The chimney is this far from the middle of a kiln, and this high. */
const VENT: Point = [17, 72];

interface Egg {
  from: Point;
  to: Point;
  at: number;
  /** Kiln it falls into; `null` is the cart. */
  kiln: number | null;
}

/** Above its kiln the cart stops with the load over the chimney. */
const over = (index: number) => (KILNS[index]?.[0] ?? 0) + VENT[0];

/**
 * One cart does the round of the town: coal from the forge to the crucible,
 * eggs from the crucible to the kilns.
 */
export class Cart {
  private x = over(0);
  private load: Load = "eggs";
  /** The crucible has its coal, so the next load is eggs. */
  private isFed = false;
  private waitUntil = 0;
  private last = 0;
  private wheels = 0;
  private eggs: Egg[] = [];

  /** Ready with a full load over the first kiln. */
  public reset() {
    this.x = over(0);
    this.load = "eggs";
    this.isFed = false;
    this.eggs = [];
  }

  /** The held picture: a full cart beside the crucible. */
  public hold() {
    this.x = MOULD - 46;
    this.load = "eggs";
    this.isFed = false;
    this.eggs = [];
  }

  /** An egg leaves the cart for a kiln; says when it lands. */
  public deliver(index: number, time: number) {
    const [x, y] = KILNS[index] ?? [0, 0];
    this.eggs.push({
      from: [this.x, WHEELS - 34],
      to: [x + VENT[0], y - VENT[1]],
      at: time,
      kiln: index,
    });
    return time + HOP;
  }

  /** Rolls on; `isPoured` is true while a finished egg lies in the mould. */
  public step(
    slots: SlotState[],
    isPoured: boolean,
    time: number,
    effects: Effects
  ) {
    const past = Math.min(100, Math.max(0, time - this.last)) / 1000;
    this.last = time;
    this.land(time, effects);
    const next = slots.indexOf("Waiting");
    const isDue = next !== -1 && this.load === "eggs";
    if (next === -1 && this.load === "eggs" && slots.includes("Running")) {
      this.load = "empty";
      this.waitUntil = time + 500;
    }
    let goal = MOULD;
    if (isDue) {
      goal = over(next);
    } else if (this.load === "empty" && !this.isFed) {
      goal = COALS;
    }
    const way = goal - this.x;
    if (time < this.waitUntil) {
      return;
    }
    if (Math.abs(way) > 0.5) {
      const move = Math.sign(way) * Math.min(Math.abs(way), SPEED * past);
      this.x += move;
      this.wheels += move;
      return;
    }
    this.change(isPoured, time, effects);
  }

  /** What happens where the cart has come to a stand. */
  private change(isPoured: boolean, time: number, effects: Effects) {
    if (this.load === "empty" && !this.isFed) {
      this.load = "coal";
      this.waitUntil = time + 900;
      Cart.dust(this.x, time, effects);
    } else if (this.load === "coal") {
      // The coal goes under the crucible, and the next egg comes out of it.
      this.load = "empty";
      this.isFed = true;
      this.waitUntil = time + 700;
      Cart.dust(this.x + 12, time, effects);
    } else if (this.load === "empty" && isPoured && this.eggs.length === 0) {
      this.eggs.push({
        from: [MOULD, 1626],
        to: [this.x, WHEELS - 30],
        at: time,
        kiln: null,
      });
      this.waitUntil = time + HOP + 200;
    }
  }

  private static dust(x: number, time: number, effects: Effects) {
    effects.burst(x, WHEELS - 28, time, {
      count: 18,
      colours: ["#3a2a45", "#5d4a66", "#1c1226"],
      speed: 34,
      lift: 30,
      life: 700,
      size: 3,
      spread: [14, 4],
    });
  }

  private land(time: number, effects: Effects) {
    this.eggs = this.eggs.filter(({ to, at, kiln }) => {
      if (time - at < HOP) {
        return true;
      }
      if (kiln === null) {
        this.load = "eggs";
        this.isFed = false;
      }
      effects.burst(to[0], to[1], time, {
        count: 14,
        colours: ["#fff6c8", "#ffcf5a", "#ff8a2c"],
        speed: 50,
        lift: 50,
        spread: [6, 2],
      });
      return false;
    });
  }

  public draw(context: Context, art: Picture, view: View) {
    const turn = Math.abs(Math.floor(this.wheels / 5)) % 4;
    drawFrame(
      context,
      art,
      CART,
      turn,
      LOADS[this.load],
      this.x - 28 - view.x,
      WHEELS - 43 - view.y
    );
  }

  public drawEggs(context: Context, art: Picture, view: View, time: number) {
    for (const { from, to, at } of this.eggs) {
      const t = Math.min(1, Math.max(0, (time - at) / HOP));
      const x = from[0] + (to[0] - from[0]) * t;
      const y = from[1] + (to[1] - from[1]) * t - Math.sin(t * Math.PI) * 26;
      drawFrame(context, art, EGG, 0, 0, x - 9 - view.x, y - 16 - view.y);
    }
  }
}
