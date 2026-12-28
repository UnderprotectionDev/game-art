import type { Cut } from "./choices";
import { Hoard } from "./hoard";
import type { Ball, HoardImages } from "./hoard";
import type { Picture } from "./images";
import { repaint } from "./repaint";
import { drawContact, drawFrame } from "./vault-art";
import type { Context, Sheet, VaultImages } from "./vault-art";
import { Cart } from "./vault-cart";
import { Critters } from "./vault-critters";
import type { Critter } from "./vault-critters";
import { Dragon, MOUTH } from "./vault-dragon";
import { drawDust, drawFall, paintHall } from "./vault-hall";
import { Hatchlings } from "./vault-hatchlings";
import { Heist, THIEF } from "./vault-heist";
import type { HeistEvent, Thief } from "./vault-heist";
import { Mimic } from "./vault-mimic";
import { Rope } from "./vault-rope";
import { laneAt, layStage } from "./vault-stage";
import type { Quiet, Stage } from "./vault-stage";

/** The stories take turns; the dragon dreams in between. */
const STORIES = [
  "heist",
  "cart",
  "yawn",
  "play",
  "rope",
  "scoop",
  "rain",
] as const;
type Story = (typeof STORIES)[number];

const FIRST = 2600;
const PAUSE = 1500;
const DREAM_EVERY = 7400;
const RAIN = { long: 1900, every: 95 };
const SACK = { row: 6, stay: 9000 };
const GOLD = ["#fff6d0", "#ffd45e", "#e8a03e"];
const SMOKE = ["#d9d2e6", "#a79dbd", "#75698f"];
const SPARKS: Record<Critter["kind"], string[]> = {
  bat: ["#c58be8", "#ffd45e"],
  ghost: ["#7fe0ff", "#e4f4ff", "#3f8fe8"],
  torch: ["#fff6d0", "#ffd45e", "#ff9a3c", "#e5532d"],
  spider: ["#7fe0ff", "#c8fbff"],
};

/** Hoods of the three thieves: red as drawn, green and violet. */
function hooded(image: Picture, hood: number) {
  if (hood === 0) {
    return image;
  }
  return repaint(image, (r, g, b) => {
    const isRed = r > g * 1.4 && b > g * 1.15 && r > b * 1.1;
    if (!isRed) {
      return [r, g, b];
    }
    return hood === 1 ? [g, r, b] : [b, g, r];
  });
}

/** The hall under the valley: the hoard, its owner and everybody after it. */
export class Vault {
  private readonly hoard: Hoard;
  private readonly images: VaultImages;
  private readonly thieves: Sheet[];
  private readonly tricks: Sheet;
  private readonly cartSheet: Sheet;
  private readonly young: Sheet;
  private readonly small: Sheet;
  private readonly dragon = new Dragon();
  private readonly heist = new Heist();
  private readonly cart = new Cart();
  private readonly rope = new Rope();
  private readonly mimic = new Mimic();
  private readonly hatchlings = new Hatchlings();
  private readonly critters = new Critters();
  private stage: Stage | null = null;
  private isPosed = false;
  private hall: HTMLCanvasElement | null = null;
  private last = 0;
  private born: number | null = null;
  private story: Story | null = null;
  private turn = 0;
  private storyAt = 0;
  private endedAt = 0;
  private dreamtAt = 0;
  private rainedAt = 0;
  private sacks: { x: number; foot: number; at: number }[] = [];
  /** A treasure in the belly of the mimic. */
  private meal: { ball: Ball; at: number } | null = null;
  private fetched: Ball | null = null;

  public constructor(
    images: VaultImages,
    hoard: HoardImages,
    cutOf: (kind: string) => Cut | undefined
  ) {
    this.images = images;
    const people = { width: 48, height: 52 };
    this.thieves = [0, 1, 2].map((hood) => ({
      image: hooded(images.thieves, hood),
      ...people,
    }));
    this.tricks = { image: images.tricks, ...people };
    this.cartSheet = { image: images.cart, width: 56, height: 56 };
    this.young = { image: images.hatchlings, width: 48, height: 44 };
    this.small = { image: images.small, width: 40, height: 44 };
    this.hoard = new Hoard(hoard, cutOf, () => {
      this.dragon.play("sneeze", this.last);
    });
  }

  /** Whether the hall fits this canvas, and the mood: posed or playing. */
  public isLaid(width: number, height: number, still: boolean) {
    const { stage, isPosed } = this;
    return (
      stage?.width === width && stage.height === height && isPosed === still
    );
  }

  public resize(width: number, height: number, quiet: Quiet, still: boolean) {
    const stage = layStage(width, height, quiet);
    this.stage = stage;
    this.isPosed = still;
    this.hall = paintHall(this.images, stage);
    this.hoard.resize(stage, still);
    this.hatchlings.settle(stage);
    this.story = null;
    this.sacks = [];
    this.meal = null;
    this.fetched = null;
    this.heist.thieves = [];
    if (still) {
      this.heist.pose(Vault.spots(stage));
    }
  }

  /** Where the three thieves work, clear of the mimic and the crown. */
  private static spots({ wall, crown }: Stage) {
    const last = Math.min(wall * 0.66, crown - 48);
    return [last, wall * 0.29, wall * 0.29 + (last - wall * 0.29) * 0.52];
  }

  private begin(stage: Stage, time: number) {
    const story = STORIES[this.turn % STORIES.length] ?? "heist";
    this.turn += 1;
    this.story = story;
    this.storyAt = time;
    if (story === "heist") {
      this.heist.start(time, Vault.spots(stage));
    } else if (story === "cart") {
      if (stage.rail === null) {
        // No room for the mine: on to the next one.
        this.story = null;
      } else {
        this.cart.start(stage, time);
      }
    } else if (story === "play") {
      if (this.hatchlings.isHome) {
        this.hatchlings.play(stage, time);
      }
    } else if (story === "rope") {
      this.rope.start(time);
    } else if (story === "rain") {
      this.rainedAt = time;
    } else {
      this.dragon.play(story, time);
      if (story === "scoop") {
        this.hoard.rake();
      }
    }
  }

  private isTold(time: number) {
    const ends = {
      heist: () => this.heist.isOver,
      cart: () => this.cart.isOver(time),
      play: () => this.hatchlings.isHome,
      rope: () => this.rope.isOver(time),
      rain: () => time - this.storyAt > RAIN.long + 900,
      yawn: () => !this.dragon.isBusy(time),
      scoop: () => !this.dragon.isBusy(time),
    } satisfies Record<Story, () => boolean>;
    return this.story === null || ends[this.story]();
  }

  /** One story after the other, for as long as somebody looks on. */
  private direct(stage: Stage, time: number) {
    this.born ??= time;
    if (this.story) {
      if (this.isTold(time)) {
        this.story = null;
        this.endedAt = time;
      }
    } else if (
      time - this.born > FIRST &&
      time - this.endedAt > PAUSE &&
      this.fetched === null
    ) {
      this.begin(stage, time);
    }
    if (time - this.dreamtAt > DREAM_EVERY && !this.dragon.isBusy(time)) {
      this.dreamtAt = time;
      this.dragon.play("dream", time);
    }
  }

  private tellHeist(stage: Stage, time: number, past: number) {
    const isSeen = this.dragon.isWatching(time);
    for (const event of this.heist.update(time, past, isSeen)) {
      this.obey(stage, time, event);
    }
    const { missile } = this.hoard;
    if (missile) {
      const index = this.thiefAt(stage, missile.x, missile.y);
      this.strike(stage, time, index);
    }
  }

  private obey(stage: Stage, time: number, { kind, x, depth }: HeistEvent) {
    const foot = laneAt(stage, x, depth);
    if (kind === "coin") {
      this.hoard.spill(x, foot - 22, 1, { vx: 1.4, vy: -2.6 });
    } else if (kind === "sack") {
      this.sacks.push({ x, foot, at: time });
      this.hoard.spill(x, foot - 16, 9, { vx: 0.4, vy: -4 });
    } else {
      this.dragon.play(kind, time);
    }
  }

  private thiefAt(stage: Stage, x: number, y: number) {
    return this.heist.thieves.findIndex((thief) => {
      const foot = laneAt(stage, thief.x, thief.depth);
      const isNear = Math.abs(x - thief.x) < 18 && y < foot + 4;
      return isNear && y > foot - 42 && Heist.canBeHit(thief);
    });
  }

  private strike(stage: Stage, time: number, index: number) {
    const thief = index < 0 ? undefined : this.heist.thieves.at(index);
    if (!thief || !this.heist.hit(index, time)) {
      return false;
    }
    const foot = laneAt(stage, thief.x, thief.depth);
    this.hoard.burst(thief.x, foot - 30, GOLD);
    return true;
  }

  /** The mimic bites a treasure out of the air and spits it out again. */
  private feed(stage: Stage, time: number) {
    const { bait } = this.hoard;
    const { x, foot } = Mimic.placeAt(stage);
    if (
      bait &&
      Mimic.canCatch(stage, bait.x, bait.y) &&
      this.mimic.snap(time)
    ) {
      this.hoard.take(bait);
      this.meal = { ball: bait, at: time };
    }
    if (this.meal && time - this.meal.at > 1250) {
      const { ball } = this.meal;
      this.meal = null;
      ball.x = x + 6;
      ball.y = foot - 40;
      this.mimic.snap(time + 1e4);
      this.hoard.give(ball, 4.5, -6);
      this.hoard.burst(x, foot - 26, GOLD, 8);
    }
  }

  /** The amber hatchling brings back what the visitor threw. */
  private bring(stage: Stage, time: number) {
    const { lost } = this.hoard;
    if (
      lost &&
      stage.isBeside &&
      !this.fetched &&
      this.hatchlings.isHome &&
      !this.meal
    ) {
      this.fetched = lost;
      this.hoard.thrown = null;
      this.hatchlings.fetch(stage, time, lost.x);
    }
    if (!this.fetched) {
      return;
    }
    const mouth = this.hatchlings.burden(stage);
    if (mouth && !this.hoard.isHolding) {
      const ball = this.fetched;
      ball.x = mouth.x;
      ball.y = mouth.y;
      ball.lastX = mouth.x;
      ball.lastY = mouth.y;
    }
    if (this.hatchlings.isHome) {
      this.fetched = null;
    }
  }

  private rain(stage: Stage, time: number) {
    const age = time - this.storyAt;
    if (
      this.story === "rain" &&
      age < RAIN.long &&
      time - this.rainedAt > RAIN.every
    ) {
      this.rainedAt = time;
      const { crown, quiet, isBeside, wall, floor } = stage;
      const x = isBeside
        ? Math.max(quiet.textRight + 10, crown - 66)
        : wall * 0.5;
      const y = isBeside ? 0 : floor - 260;
      this.hoard.spill(x, y, 1, { vx: 0, vy: 1 });
    }
  }

  private update(stage: Stage, time: number, past: number) {
    if (this.hoard.isHolding && this.story !== "heist") {
      // It keeps an eye on whoever has something in hand.
      this.dragon.play("peek", time);
    }
    this.direct(stage, time);
    this.tellHeist(stage, time, past);
    this.feed(stage, time);
    this.bring(stage, time);
    this.rain(stage, time);
    this.rope.update(time);
    this.hatchlings.update(time, past);
    const pour = this.cart.pour(stage, time);
    if (pour) {
      this.hoard.spill(pour.x, pour.y, 1, { vx: 1.3, vy: 0.6 });
    }
    this.fire(stage, time);
    this.hoard.update(time);
    this.sacks = this.sacks.filter(({ at }) => time - at < SACK.stay);
  }

  /** The sneeze: a burst of fire, then a ring of smoke. */
  private fire(stage: Stage, time: number) {
    const x = stage.dragon.x + MOUTH.x;
    const y = stage.dragon.y + MOUTH.y;
    const isFire = this.dragon.isBreathingFire(time);
    if (this.hoard.fire && !isFire) {
      this.hoard.burst(x - 8, y - 10, SMOKE, 16);
    }
    this.hoard.fire = isFire ? { x, y } : null;
  }

  /** Moves the hand; tells what it could do there. */
  public point(x: number, y: number): "grab" | "poke" | null {
    const { stage, last } = this;
    this.hoard.point(x, y);
    if (!stage) {
      return null;
    }
    if (this.hoard.isHolding) {
      return "grab";
    }
    if (Mimic.isNear(stage, x, y)) {
      this.mimic.snap(last);
    }
    if (Dragon.isOn(stage, x, y) && !this.dragon.isBusy(last)) {
      this.dragon.play("peek", last);
    }
    if (this.hoard.canHold(x, y)) {
      return "grab";
    }
    return this.isAlive(stage, x, y) ? "poke" : null;
  }

  private isAlive(stage: Stage, x: number, y: number) {
    return (
      Dragon.isOn(stage, x, y) ||
      Mimic.isNear(stage, x, y) ||
      this.thiefAt(stage, x, y) !== -1 ||
      this.hatchlings.at(stage, x, y) !== -1 ||
      Rope.isOnCrown(stage, x, y) ||
      this.rope.isOnGoblin(stage, this.last, x, y) ||
      this.cart.at(stage, this.last, x, y) ||
      this.critters.at(stage, this.last, x, y) !== null
    );
  }

  /** Whatever is under the pointer answers; bare gold gives treasure. */
  public press(x: number, y: number) {
    const { stage, last } = this;
    if (!stage || this.pokePeople(stage, x, y) || this.hoard.grab(x, y)) {
      return;
    }
    const critter = this.critters.at(stage, last, x, y);
    if (critter) {
      const [left, top] = this.critters.poke(stage, last, critter);
      this.hoard.burst(left, top, SPARKS[critter.kind]);
      return;
    }
    if (Mimic.isNear(stage, x, y)) {
      this.mimic.snap(last);
      return;
    }
    if (Dragon.isOn(stage, x, y)) {
      this.dragon.play("sneeze", last);
      return;
    }
    this.hoard.dig(x);
  }

  private pokePeople(stage: Stage, x: number, y: number) {
    const { last } = this;
    if (this.strike(stage, last, this.thiefAt(stage, x, y))) {
      return true;
    }
    if (this.rope.isOnGoblin(stage, last, x, y)) {
      this.rope.scare(last);
      return true;
    }
    if (this.cart.at(stage, last, x, y)) {
      this.cart.poke(last);
      return true;
    }
    if (Rope.isOnCrown(stage, x, y)) {
      this.rope.pop(last);
      return true;
    }
    return this.hatchlings.poke(stage, last, x, y);
  }

  public release() {
    this.hoard.release();
  }

  public leave() {
    this.hoard.leave();
  }

  /** What the thieves are doing, for whoever cannot see the picture. */
  public get acts() {
    return this.story === "heist"
      ? this.heist.thieves.map(({ act }) => act).join(" ")
      : "";
  }

  private drawThief(context: Context, stage: Stage, thief: Thief) {
    const sheet = this.thieves.at(thief.hood);
    const { act, x, frame } = thief;
    if (!sheet || act === "wait" || act === "gone") {
      return;
    }
    const foot = laneAt(stage, x, thief.depth);
    drawContact(context, x, foot, 15);
    drawFrame(context, sheet, {
      column: frame,
      row: THIEF[act].row,
      x,
      foot,
      isFlipped: thief.isLeft,
    });
  }

  private drawSack(context: Context, x: number, foot: number, age: number) {
    const sheet = this.thieves.at(0);
    if (sheet) {
      drawContact(context, x, foot, 11);
      const column = age < 3600 ? 1 : 2;
      drawFrame(context, sheet, { column, row: SACK.row, x, foot });
    }
  }

  /** Everybody on the gold, the nearest last. */
  private drawPeople(
    context: Context,
    stage: Stage,
    { time, still }: { time: number; still: boolean }
  ) {
    const crown = Rope.crownAt(stage).foot;
    const mimic = Mimic.placeAt(stage).foot;
    const sheets = { tricks: this.tricks, hatchlings: this.young };
    const actors = [
      {
        foot: crown,
        draw: () => {
          this.rope.draw(context, sheets, stage, { time, still });
        },
      },
      {
        foot: mimic,
        draw: () => {
          this.mimic.draw(context, this.tricks, stage, { time, still });
        },
      },
      ...this.sacks.map(({ x, foot, at }) => ({
        foot,
        draw: () => {
          this.drawSack(context, x, foot, time - at);
        },
      })),
      ...this.heist.thieves.map((thief) => ({
        foot: laneAt(stage, thief.x, thief.depth),
        draw: () => {
          this.drawThief(context, stage, thief);
        },
      })),
      ...this.hatchlings.actors(stage, this.young, time, still),
    ];
    for (const { draw } of actors.toSorted((a, b) => a.foot - b.foot)) {
      draw(context);
    }
  }

  public draw(context: Context, time: number, still: boolean) {
    const { stage, hall } = this;
    if (!stage || !hall) {
      return;
    }
    const past = Math.min(100, Math.max(0, time - this.last));
    this.last = time;
    if (!still) {
      this.update(stage, time, past);
    }
    context.drawImage(hall, 0, 0);
    drawFall(context, stage, time);
    drawDust(context, stage, time);
    this.critters.draw(context, this.small, stage, time);
    this.cart.draw(context, this.cartSheet, stage, { time, still });
    this.hoard.drawHeap(context);
    this.dragon.draw(context, this.images.dragon, stage, { time, still });
    this.hoard.drawBalls(context);
    this.drawPeople(context, stage, { time, still });
    this.hoard.drawFront(context, time);
  }
}
