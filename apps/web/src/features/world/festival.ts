import { Effects } from "./effects";
import { Acts } from "./festival-acts";
import type { Flier } from "./festival-acts";
import { CASTLE, DRAGON, isOn, stamp, tick, WHALE } from "./festival-art";
import { layoutOf, Tide, under } from "./festival-course";
import { Fleet } from "./festival-fleet";
import { Harbour } from "./festival-harbour";
import type { Moment } from "./festival-harbour";
import { Traveller } from "./festival-traveller";
import { loadImage } from "./images";
import type { Picture } from "./images";
import type { Point } from "./route";

type Context = CanvasRenderingContext2D;

const PETALS = ["#ff9fc0", "#ffd9e6", "#ffffff", "#ffc53d"];
const EMBERS = ["#fff6c8", "#ffd65a", "#ff9a3c", "#8ff0d0"];
const SPRAY = ["#ffffff", "#8fe4ff", "#4fb0e2"];
const ROCKETS = [
  ["#ff9fc0", "#ffffff", "#ff5a7a"],
  ["#ffd65a", "#fff6c8", "#ff9a3c"],
  ["#8fe4ff", "#ffffff", "#7a8bff"],
];
/** Milliseconds between two rockets over the castle. */
const SALUTE = 2300;
/** How long a figure that was touched stays excited. */
const THRILL = 2600;
/** A step of the way longer than this is a jump, not a scroll. */
const JUMP = 0.1;

/** The festival in the sky over the four lands. */
export class Festival {
  private sheet: Picture | null = null;
  private isLoading = false;
  private readonly harbour = new Harbour();
  private readonly fleet = new Fleet();
  private readonly acts = new Acts();
  /** Sparks far away, which nearer things cover. */
  private readonly far = new Effects();
  private readonly tide = new Tide();
  private readonly dragon = new Traveller({
    home: [
      [0, 0.26],
      [0.78, 1.1],
    ],
    speed: 24,
    half: DRAGON.w / 2,
    depth: 0.7,
    rest: 9000,
    seed: 0.44,
  });
  private readonly whale = new Traveller({
    home: [[0.29, 0.54]],
    speed: 9,
    half: WHALE.w / 2,
    depth: 0.34,
    rest: 12_000,
    seed: 0.76,
  });
  private roaredAt = -Infinity;
  private spoutedAt = -Infinity;
  private stroke = 0;
  private salutes = 0;
  private burstsLeft = 0;
  private progress: number | null = null;
  private moment: Moment | null = null;
  private owl: Flier | null = null;

  public load() {
    if (this.isLoading) {
      return;
    }
    this.isLoading = true;
    const run = async () => {
      this.sheet = await loadImage("voyage/festival");
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- The painted lands do without it.
    run().catch(() => null);
  }

  /** Where the owl sits when it lands; `null` is the broom. */
  public get perch(): Point | null {
    return this.sheet ? this.acts.perch(this.harbour) : null;
  }

  public update(
    owl: Flier,
    step: Omit<Moment, "layout" | "scrolled" | "passed"> & {
      width: number;
      height: number;
    }
  ) {
    const { width, height, ...rest } = step;
    const before = this.progress;
    const moved = rest.progress - (before ?? 0);
    const isJump = before === null || Math.abs(moved) > JUMP;
    this.tide.move(rest.progress, rest.past, isJump || rest.still);
    const moment: Moment = {
      ...rest,
      passed: this.tide.passed ?? 0,
      layout: layoutOf(width, height),
      scrolled: isJump ? 0 : moved,
    };
    this.moment = moment;
    this.owl = owl;
    this.progress = rest.progress;
    const { progress, time, past, still, scrolled } = moment;
    if (isJump || still) {
      this.dragon.seed(width, progress);
      this.whale.seed(width, progress);
      this.fleet.seed(moment);
    }
    if (!still) {
      const isThrilled = time - this.roaredAt < THRILL;
      const way = { past, time, scrolled };
      this.stroke += past * (isThrilled ? 1.9 : 1);
      this.dragon.move(width, progress, {
        ...way,
        haste: isThrilled ? 3.4 : 1,
      });
      const isGlad = time - this.spoutedAt < THRILL;
      this.whale.move(width, progress, { ...way, haste: isGlad ? 2 : 1 });
      this.salute(moment);
    }
    // A phone shows a part of it only, and nobody has room to give way.
    const dragon = moment.layout.isNarrow ? null : this.dragonAt(moment);
    this.harbour.update(moment, this.acts.wish(owl, moment), dragon);
    this.fleet.update(moment, owl.home, {
      isRolling: owl.picked === "roll",
      isGliding: owl.picked === "glide",
    });
    this.acts.update(owl, moment, this.harbour, this.fleet);
  }

  private static castleAt({ layout, progress }: Moment): Point {
    const { width, isNarrow } = layout;
    const x = width + 104 - (progress - 0.36) * (isNarrow ? 520 : width * 1.5);
    // Past the desert it sets behind the hills, like a moon.
    const sunk = Math.max(0, progress - 0.73) * 1100;
    return [x, under(layout, x, [96, 46], isNarrow ? 0 : 74) + sunk];
  }

  private dragonAt({ layout, time, still }: Moment): Point | null {
    const { x } = this.dragon;
    if (x === null) {
      return null;
    }
    const wave = still ? 0 : Math.sin(time / 2600) * 7;
    if (!layout.isNarrow && layout.height < 330) {
      // No room above the owl: it swims low, over the tops of the trees.
      return [x, layout.panel - 44 + wave];
    }
    const high = Math.max(60, layout.owl - 104);
    return [x, under(layout, x, [150, 50], high) + wave];
  }

  private whaleAt({ layout, time, still }: Moment): Point | null {
    const { x } = this.whale;
    if (x === null) {
      return null;
    }
    const wave = still ? 0 : Math.sin(time / 3400) * 5;
    const leap = time - this.spoutedAt;
    const hop = leap < 1600 ? Math.sin((leap / 1600) * Math.PI) * 12 : 0;
    return [x, under(layout, x, [104, 36], 52) + wave - hop];
  }

  /** The castle greets the owl with a rocket now and then. */
  private salute(moment: Moment) {
    const { time } = moment;
    const count = Math.floor(time / (this.burstsLeft > 0 ? 260 : SALUTE));
    if (count === this.salutes) {
      return;
    }
    this.salutes = count;
    this.burstsLeft = Math.max(0, this.burstsLeft - 1);
    const [x, y] = Festival.castleAt(moment);
    if (x < -90 || x > moment.layout.width + 90) {
      return;
    }
    const colours = ROCKETS[count % ROCKETS.length] ?? EMBERS;
    this.far.burst(
      x + (((count * 53) % 130) - 65),
      y - 34 - ((count * 37) % 26),
      time,
      { count: 80, colours, speed: 78, pull: 30, life: 1700, size: 3 }
    );
  }

  public poke(at: Point) {
    const { moment } = this;
    if (!moment || !this.sheet) {
      return false;
    }
    if (this.fleet.poke(at, moment) || this.harbour.poke(at, moment)) {
      return true;
    }
    const { effects, time } = moment;
    const dragon = this.dragonAt(moment);
    if (dragon && isOn(DRAGON, dragon, at, 0.46)) {
      this.roaredAt = time;
      const [x, y] = dragon;
      // A breath of gold from the snout, and petals out of the mane.
      effects.ring(x + 146, y, time, "#fff6c8", 60);
      effects.burst(x + 150, y + 2, time, {
        count: 46,
        colours: EMBERS,
        speed: 120,
        pull: 20,
        life: 1100,
        size: 3,
      });
      effects.burst(x, y - 6, time, {
        count: 170,
        colours: PETALS,
        speed: 46,
        lift: 26,
        pull: 34,
        life: 3400,
        size: 3,
        spread: [130, 18],
      });
      return true;
    }
    const whale = this.whaleAt(moment);
    if (whale && isOn(WHALE, whale, at, 0.44)) {
      this.spoutedAt = time;
      effects.burst(whale[0] + 62, whale[1] - 16, time, {
        count: 70,
        colours: SPRAY,
        speed: 44,
        lift: 96,
        pull: 150,
        life: 1700,
        size: 2,
      });
      return true;
    }
    const castle = Festival.castleAt(moment);
    if (isOn(CASTLE, castle, at, 0.46)) {
      this.burstsLeft = 9;
      return true;
    }
    return false;
  }

  /** At the horizon, before the mountains are drawn. */
  public drawFar(context: Context) {
    const { sheet, moment } = this;
    if (!sheet || !moment) {
      return;
    }
    const { time, still, layout } = moment;
    const at = Festival.castleAt(moment);
    if (at[0] > -110 && at[0] < layout.width + 110) {
      const step = tick(CASTLE, still ? 0 : time);
      stamp(context, sheet, CASTLE, step, at);
    }
    if (!still) {
      this.far.draw(context, { ...layout, x: 0, y: 0 }, time);
    }
    const whale = this.whaleAt(moment);
    if (whale) {
      stamp(context, sheet, WHALE, tick(WHALE, still ? 0 : time), whale);
    }
  }

  /** Between the clouds, so some of them pass in front of it. */
  public drawDragon(context: Context) {
    const { sheet, moment } = this;
    const at = moment && this.dragonAt(moment);
    if (sheet && at) {
      const step = tick(DRAGON, moment.still ? 240 : this.stroke);
      stamp(context, sheet, DRAGON, step, at);
    }
  }

  public drawLights(context: Context) {
    if (this.sheet && this.moment) {
      this.fleet.drawLights(context, this.sheet, this.moment);
    }
  }

  /** Islands, balloons and racers, in front of the painted land. */
  public drawNear(context: Context) {
    if (this.sheet && this.moment) {
      this.harbour.draw(context, this.sheet, this.moment);
      this.fleet.draw(context, this.sheet, this.moment);
    }
  }

  public drawBehindOwl(context: Context) {
    if (this.sheet && this.moment && this.owl) {
      this.acts.drawBack(context, this.sheet, this.owl, this.moment);
    }
  }

  public drawBeforeOwl(context: Context) {
    if (this.sheet && this.moment && this.owl) {
      this.acts.drawFront(
        context,
        this.sheet,
        this.owl,
        this.moment,
        this.harbour
      );
    }
  }
}
