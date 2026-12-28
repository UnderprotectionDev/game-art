import { currentLook } from "./choices";
import type { View } from "./draw";
import {
  arrived,
  delivery,
  descent,
  isUp,
  pad,
  plumage,
  taps,
} from "./engine-state";
import type { Format } from "./engine-state";
import {
  clamp,
  drawBurst,
  drawCrate,
  easeOut,
  loadHarbour,
  loop,
  mix,
  owlSheet,
  put,
  smooth,
} from "./harbour-art";
import type { Context, HarbourArt } from "./harbour-art";
import { cargoOf, Dock, drawFill, drawWorker } from "./harbour-dock";
import type { Part } from "./harbour-dock";
import { advance, newGame } from "./harbour-game";
import type { Game } from "./harbour-game";
import { drawEarth, drawGame, drawSky } from "./harbour-game-view";
import type { Pane } from "./harbour-game-view";
import { plan } from "./harbour-layout";
import type { Layout, Rect } from "./harbour-layout";
import { isManual, pilot, stickOf } from "./harbour-pilot";
import { LOADED, maySail, newRun, PACKED, paceOf, stepAt } from "./harbour-run";
import type { Run } from "./harbour-run";
import { drawBank, drawDusk, drawSea, Fleet } from "./harbour-sky";
import { drawShow, POSED } from "./harbour-worlds";
import { pixelSize } from "./use-walk";

type Point = readonly [number, number];
/** Something that can be pointed at, with its place in art pixels. */
interface Held extends Rect {
  name: string;
}
export interface Stage {
  back: Context;
  front: Context;
  view: View;
  /** 0 map, 1 the sky alone; clouds fill the screen halfway. */
  amount: number;
  time: number;
  still: boolean;
  hover: Point | null;
}
/** What stands behind the gate. */
interface World {
  format: Format;
  revision: number;
  /** Seconds since its crates opened. */
  age: number;
  /** Where they opened, in the opening. */
  from: Point[];
  game: Game;
  pokedAt: number;
  pokedX: number;
}

/** Longest step of the game, in seconds. */
const STEP = 1 / 40;
/** Milliseconds a new ship takes from the edge of the sky to the pier. */
const COMING = 1900;
/** Full speed in art pixels a second, and the way to get there. */
const SPEED = 96;
const START = 900;
/** The crates fly off the deck, then their lids open. */
const TOSS = 520;
const LIDS = 380;
/** Seconds a quiet format plays before the next ship brings it again. */
const REST = 13;
const PATIENCE = 40;
/** A pass through the gate: crates in the air, by their own clock. */
interface Toss {
  run: Run;
  age: number;
  start: Point[];
}

const isIn = (point: Point | null, { x, y, w, h }: Rect) =>
  point !== null &&
  point[0] >= x &&
  point[0] < x + w &&
  point[1] >= y &&
  point[1] < y + h;

const newWorld = (
  { format, revision }: Pick<Run, "format" | "revision">,
  from: Point[],
  age = 0
): World => ({
  format,
  revision,
  age,
  from,
  game: newGame(),
  pokedAt: -100,
  pokedX: 0.5,
});

/** Runs the demo for a while, so a picture shows a game under way. */
function play(game: Game, width: number, seconds: number) {
  for (let left = seconds; left > 0; left -= 1 / 60) {
    advance(game, pilot(game), width, 1 / 60);
  }
  return game;
}

/** A harbour in the clouds: ships carry finished art through a gate. */
export class Harbour {
  private art: HarbourArt | null = null;
  /** The scene's own clock; it rests while the scene is out of sight. */
  private clock = 0;
  private last = 0;
  private sent = 0;
  private readonly dock = new Dock();
  private readonly fleet = new Fleet();
  /** The ship at the pier, and the one on its way through the gate. */
  private loading: Run | null = null;
  private leaving: Run | null = null;
  private toss: Toss | null = null;
  private world: World | null = null;
  private castOffAt = -1e6;
  private flappedAt = -1e6;
  private salutedAt = -1e6;
  /** How far the golden owl has opened its wings, 0 to 1. */
  private wings = 0;

  /** Fetches the scenery while the visitor is still far up the road. */
  public load() {
    const fetchAll = async () => {
      this.art = await loadHarbour();
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- The sky stays empty.
    fetchAll().catch(() => null);
  }

  /** Draws the sky and answers with what is under the pointer. */
  public draw(stage: Stage): Held | null {
    const { back, front, view, amount, time, still, hover } = stage;
    const past = Math.min(60, Math.max(0, time - this.last));
    this.last = time;
    const { art } = this;
    if (!art) {
      back.fillStyle = "#0e0b44";
      back.globalAlpha = amount;
      back.fillRect(0, 0, view.width, view.height);
      back.globalAlpha = 1;
      return null;
    }
    if (!still) {
      this.clock += past;
    }
    if (amount < 0.5) {
      // The walk ends below the clouds; the harbour waits until then.
      Harbour.report(false);
      drawBank(front, art.dusk, view, smooth(amount * 2), this.clock);
      return null;
    }
    const layout = plan(view.width, view.height, pixelSize());
    const open = easeOut(clamp(amount * 2 - 1));
    if (still) {
      this.pose(layout);
    } else {
      this.receive(layout);
      this.step(past, layout);
    }
    front.clearRect(0, 0, view.width, view.height);
    drawDusk(back, art, view, layout, this.clock, () => {
      this.fleet.draw(back, art, view, layout, this.clock);
    });
    const sink = Math.round((1 - open) * 110);
    front.save();
    front.translate(0, sink);
    this.drawPort(front, art, layout, view, still);
    front.restore();
    const sea = layout.seaY + Math.round((1 - open) * 50);
    drawSea(front, art.dusk, view.width, sea, this.clock);
    const away = still ? 0 : clamp(descent.share * 2);
    const cover = Math.max(smooth(1 - open), smooth(away));
    drawBank(front, art.dusk, view, cover, this.clock);
    const isReady = open === 1 && descent.share === 0;
    Harbour.report(isReady);
    if (!isReady) {
      taps.length = 0;
      return null;
    }
    for (const spot of taps.splice(0)) {
      this.answer(spot, view, layout);
    }
    return this.under(hover, view, layout);
  }

  /** The game can only be taken while the gate is there. */
  private static report(isReady: boolean) {
    if (isUp.state !== isReady) {
      isUp.setState(() => isReady);
    }
  }
  private static announce({ format, revision }: World) {
    const { state } = arrived;
    if (state.format !== format || state.revision !== revision) {
      arrived.setState(() => ({ format, revision }));
    }
  }

  /** Rows of earth and size of the view through the gate. */
  private static paneOf({ mouth, build }: Layout): Pane {
    return { w: mouth.w, h: mouth.h, ground: build.isSmall ? 20 : 27 };
  }
  /** Where the crates hang in the air, in the opening. */
  private static spotsOf({ w, h }: Pane): Point[] {
    return [
      [Math.round(w * 0.3), Math.round(h * 0.42)],
      [Math.round(w * 0.7), Math.round(h * 0.36)],
    ];
  }

  /** Everything in its place at once, for a still page. */
  private pose(layout: Layout) {
    const { format, delivered, sent } = delivery.state;
    const pane = Harbour.paneOf(layout);
    const { world } = this;
    if (
      world?.format !== format ||
      world.revision !== delivered ||
      !this.loading
    ) {
      const age = format === "Godot 4" ? 60 : POSED[format];
      const next = newWorld(
        { format, revision: delivered },
        Harbour.spotsOf(pane),
        age
      );
      if (format === "Godot 4") {
        play(next.game, pane.w, 1.86);
      }
      this.world = next;
      Harbour.announce(next);
    }
    this.sent = sent;
    this.leaving = null;
    this.toss = null;
    this.loading = {
      ...newRun({ format, revision: delivered, isOrdered: false, from: null }),
      age: LOADED + 5000,
      shipAge: COMING,
      x: layout.moor.x,
      y: layout.moor.y,
    };
  }

  /** Notices a new order; the ship at the pier takes it over. */
  private receive(layout: Layout) {
    const { sent, format, delivered, from } = delivery.state;
    if (!this.world) {
      // The visitor comes in the middle of things: one crate is on its way.
      const pane = Harbour.paneOf(layout);
      const first = { format, revision: delivered };
      this.world = newWorld(first, Harbour.spotsOf(pane), 60);
      play(this.world.game, pane.w, 1.4);
      Harbour.announce(this.world);
      this.sent = sent;
      this.loading = {
        ...newRun({ ...first, isOrdered: true, from: null }),
        age: 2300,
        shipAge: COMING,
      };
    }
    if (sent === this.sent) {
      return;
    }
    this.sent = sent;
    const run = newRun({ format, revision: delivered, isOrdered: true, from });
    const { loading } = this;
    if (loading) {
      run.shipAge = loading.shipAge;
    }
    this.loading = run;
    this.flappedAt = this.clock;
  }

  private step(past: number, layout: Layout) {
    const { world, loading, leaving } = this;
    const isPlayed =
      world?.format === "Godot 4" && isManual(pad, performance.now());
    if (world) {
      Harbour.stepWorld(world, past, layout, isPlayed);
    }
    if (loading) {
      loading.age += past * paceOf(loading);
      loading.shipAge += past;
      this.moor(loading, layout);
      const isOver = world ? Harbour.isOver(world) : true;
      const isPhone = layout.dock === null;
      const isFree = !leaving && !this.toss;
      if (isFree && maySail(loading, { isPlayed, isOver, isPhone })) {
        loading.sailing = 0;
        this.leaving = loading;
        this.loading = null;
        this.castOffAt = this.clock;
      }
    }
    if (leaving) {
      this.sail(leaving, past, layout);
    } else if (!this.loading && !this.leaving) {
      this.next();
    }
    if (this.toss) {
      this.throwCrates(this.toss, past, layout);
    }
    const isNear = this.leaving !== null || this.clock - this.flappedAt < 900;
    const way = isNear ? past / 420 : -past / 620;
    this.wings = clamp(this.wings + way);
  }

  /** The same goods again, as long as nobody orders something else. */
  private next() {
    const { format, delivered } = delivery.state;
    const order = { format, revision: delivered, isOrdered: false, from: null };
    this.loading = newRun(order);
  }

  private static isOver({ format, game, age }: World) {
    return format === "Godot 4"
      ? game.goalAt !== null || age > PATIENCE
      : age > REST;
  }

  private static stepWorld(
    world: World,
    past: number,
    layout: Layout,
    isPlayed: boolean
  ) {
    world.age += past / 1000;
    if (world.format !== "Godot 4" || world.age < 2.5) {
      pad.fresh = [];
      return;
    }
    const stick = isPlayed ? stickOf(pad) : pilot(world.game);
    for (let left = past / 1000; left > 0; left -= STEP) {
      advance(world.game, stick, layout.mouth.w, Math.min(STEP, left));
    }
    pad.fresh = [];
  }

  /** A new ship glides in behind the pier and stays there. */
  private moor(run: Run, { moor, build }: Layout) {
    const share = easeOut(clamp(run.shipAge / COMING));
    run.x = mix(-build.ship.w - 20, moor.x, share);
    run.y = moor.y + Math.round(Math.sin(this.clock / 700) * 1.2);
  }

  /** From the pier to the gate, through it, and out of sight. */
  private sail(run: Run, past: number, layout: Layout) {
    const { mouth, moor, through, build } = layout;
    run.sailing = (run.sailing ?? 0) + past;
    // An order behind it, or a visitor who waits, makes it go faster.
    const isUrgent = run.isOrdered || this.loading?.isOrdered === true;
    const ramp = smooth(clamp(run.sailing / START));
    run.x += (past / 1000) * SPEED * ramp * (isUrgent ? 1.25 : 1);
    const way = mouth.x - build.ship.w - moor.x;
    const near = smooth(clamp((run.x - moor.x) / Math.max(30, way + 40)));
    const swell = Math.sin(this.clock / 420) * 2 * near * (1 - near) * 4;
    run.y = Math.round(mix(moor.y, through, near) + swell);
    const middle = run.x + build.ship.w / 2;
    const isInside = middle > mouth.x + mouth.w * 0.5;
    if (isInside && this.toss?.run !== run && this.world?.age !== 0) {
      this.launch(run, layout);
    }
    if (run.x > mouth.x + mouth.w + 4) {
      this.leaving = null;
    }
    if (run.x > mouth.x + 20 && !this.loading) {
      this.next();
    }
  }

  private launch(run: Run, { mouth, build }: Layout) {
    const { ship } = build;
    const start = ship.slots
      .toReversed()
      .map((slot): Point => [
        run.x + slot - mouth.x,
        run.y + ship.deck - mouth.y,
      ]);
    this.toss = { run, age: 0, start };
  }

  /** Crates in the air; when their lids open, the new world begins. */
  private throwCrates(toss: Toss, past: number, layout: Layout) {
    const before = toss.age;
    toss.age += past;
    const open = TOSS + LIDS * 0.7;
    if (before < open && toss.age >= open) {
      const spots = Harbour.spotsOf(Harbour.paneOf(layout));
      this.world = newWorld(
        toss.run,
        spots.map(([x, y]): Point => [x, y - 12])
      );
      Harbour.announce(this.world);
    }
    if (toss.age > open + 2500) {
      this.toss = null;
    }
  }

  private static owlOf(art: HarbourArt, revision: number) {
    const isOld = revision !== delivery.state.newest;
    const look = plumage(revision, currentLook());
    return { isOld, owl: owlSheet(art.owls, look) };
  }

  private drawPort(
    front: Context,
    art: HarbourArt,
    layout: Layout,
    view: View,
    still: boolean
  ) {
    const { mouth, dock } = layout;
    const { leaving, loading } = this;
    this.drawOpening(front, art, layout);
    // Outside the gate it is dusk: this part of a ship ends at the stone.
    for (const run of [leaving, loading]) {
      if (run && run.x < mouth.x) {
        front.save();
        front.beginPath();
        front.rect(0, -200, mouth.x, view.height + 400);
        front.clip();
        this.drawShip(front, art, layout, run, 0, 0);
        front.restore();
      }
    }
    if (dock) {
      const run = loading;
      const { owl } = Harbour.owlOf(
        art,
        run?.revision ?? delivery.state.delivered
      );
      const farewell = still ? 1e6 : this.clock - this.castOffAt;
      this.dock.draw(front, art, dock, {
        run,
        owl,
        time: this.clock,
        farewell,
      });
    }
    this.drawGate(front, art, layout);
    if (!dock) {
      this.drawSteps(front, art, layout);
    }
  }

  /** The bright world of the game, cut exactly at the opening. */
  private drawOpening(front: Context, art: HarbourArt, layout: Layout) {
    const { mouth, build } = layout;
    const { world, leaving, toss } = this;
    const pane = Harbour.paneOf(layout);
    front.save();
    front.translate(mouth.x, mouth.y);
    front.beginPath();
    front.rect(0, 0, mouth.w, mouth.h);
    front.clip();
    const camera = world?.format === "Godot 4" ? world.game.camera : 0;
    drawSky(front, art, pane, camera, this.clock);
    const isNew =
      toss !== null && world !== null && world.age * 1000 < toss.age;
    if (world && (leaving || toss) && !isNew) {
      // The ship sweeps the old world away; nothing is left behind its mast.
      const line = leaving ? leaving.x + build.ship.w * 0.6 - mouth.x : mouth.w;
      front.save();
      front.beginPath();
      front.rect(Math.max(0, line), 0, mouth.w, mouth.h);
      front.clip();
      Harbour.drawWorld(front, art, world, pane, line > 0);
      front.restore();
      if (leaving && line > 0) {
        const puff = loop(this.clock, 35, 12) / 12;
        const foot = mouth.h - pane.ground;
        drawBurst(front, art, "dust", line + 6, foot + 2, puff);
        drawBurst(front, art, "dust", line - 20, foot + 8, (puff + 0.5) % 1);
      }
    } else if (world) {
      Harbour.drawWorld(front, art, world, pane);
    }
    if (leaving && leaving.x + build.ship.w > mouth.x) {
      this.drawShip(front, art, layout, leaving, mouth.x, mouth.y);
    }
    if (toss) {
      this.drawToss(front, art, toss, pane);
    }
    front.restore();
  }

  private static drawWorld(
    front: Context,
    art: HarbourArt,
    world: World,
    pane: Pane,
    isLeaving = false
  ) {
    const { format, revision, age, from, game, pokedAt, pokedX } = world;
    const { owl, isOld } = Harbour.owlOf(art, revision);
    if (format === "Godot 4") {
      drawGame(front, art, owl, isOld, game, pane, {
        age,
        from,
        isLeaving,
      });
      return;
    }
    drawShow(front, art, format, pane, {
      owl,
      isOld,
      age,
      poked: age - pokedAt,
      pokedAt: pokedX,
      from,
    });
  }

  private drawToss(front: Context, art: HarbourArt, toss: Toss, pane: Pane) {
    const spots = Harbour.spotsOf(pane);
    const { age, run, start } = toss;
    const fly = clamp(age / TOSS);
    const lid = clamp((age - TOSS) / LIDS);
    const since = (age - TOSS - LIDS) / 1000;
    // A game needs a while to unpack; a picture is out at once.
    const unpacked = run.format === "Godot 4" ? 1.75 : 0.5;
    const gone = (since - unpacked) / 0.5;
    if (gone < 0 && age < TOSS) {
      // The earth of the old world is gone; the crates bring what comes next.
      drawEarth(front, art, { ...pane, h: pane.h + 60 }, 0);
    }
    for (const [index, [x, y]] of spots.entries()) {
      const [fromX, fromY] = start[index] ?? [x, y];
      const left = mix(fromX, x, smooth(fly));
      const arc = Math.sin(fly * Math.PI) * 18;
      const bob = Math.sin(this.clock / 210 + index * 2) * 1.6;
      const top = mix(fromY, y, smooth(fly)) - arc + bob;
      if (gone < 0.2) {
        drawCrate(front, art, run.format, left, top, lid);
      }
      drawBurst(front, art, "confetti", left, top - 14, (since + 0.15) / 0.6);
      drawBurst(front, art, "star", left, top - 12, gone);
    }
  }

  private drawShip(
    front: Context,
    { port }: HarbourArt,
    { build }: Layout,
    run: Run,
    shiftX: number,
    shiftY: number
  ) {
    const { ship } = build;
    const x = Math.round(run.x) - shiftX;
    const y = Math.round(run.y) - shiftY;
    const isFast = run.sailing !== null;
    const beat = loop(this.clock, isFast ? 85 : 150, 8);
    const { wing, flag } = ship;
    put(front, port, wing, x + wing.x, y + wing.y, beat);
    put(front, port, { u: ship.u, v: 0, w: ship.w, h: ship.h }, x, y);
    const wave = loop(this.clock, 120, 8);
    put(front, port, flag, x + flag.x, y + flag.y, wave);
    const { art } = this;
    if (!art || this.toss?.run === run) {
      return;
    }
    for (const index of [0, 1]) {
      const cargo = cargoOf(run, index, ship.slots, ship.deck);
      if (cargo) {
        drawCrate(front, art, run.format, x + cargo[0], y + cargo[1]);
      }
    }
    const joy = this.clock - this.salutedAt;
    for (const index of [0, 1, 2]) {
      const share = (joy - index * 190) / 700;
      const left = x + ship.w * (0.3 + index * 0.22);
      drawBurst(front, art, "confetti", left, y + 16 - (index % 2) * 10, share);
    }
  }

  private drawGate(front: Context, { port }: HarbourArt, layout: Layout) {
    const { build, x, y } = layout;
    const { gate, owl, falls, flames } = build;
    const { clock } = this;
    put(front, port, { ...gate, v: 0 }, x, y);
    for (const [index, left] of falls.at.entries()) {
      const frame = loop(clock + index * 330, 110, 6);
      put(front, port, falls, x + left, y + falls.y, frame);
    }
    const flame = { u: 588, v: 456, w: 7, h: 11 };
    for (const [index, left] of flames.at.entries()) {
      const frame = loop(clock + index * 330, 110, 6);
      put(front, port, flame, x + left, y + flames.y, frame);
    }
    const pose = Math.min(5, Math.floor(this.wings * 5.99));
    const cell = { u: 0, v: owl.v, w: owl.w, h: owl.h };
    const left = x + owl.x - owl.w / 2;
    put(front, port, cell, left, y + owl.y - owl.foot, pose);
  }

  /** A phone has one docker, on the steps of the gate. */
  private drawSteps(front: Context, art: HarbourArt, layout: Layout) {
    const { step } = layout;
    const { loading, clock, leaving } = this;
    const farewell = clock - this.castOffAt;
    const isWaving = farewell < 3600 || leaving !== null;
    const frame = isWaving ? loop(clock, 115, 8) : 0;
    drawWorker(front, art, "wave", frame, step.x, step.y);
    if (!loading) {
      return;
    }
    const { owl } = Harbour.owlOf(art, loading.revision);
    const { stage, share } = stepAt(Math.min(loading.age, PACKED + 10));
    const x = step.x + 26;
    const lid =
      { open: 1, fill: 1, shut: 1 - share * 1.3 }[stage as string] ?? 0;
    drawCrate(front, art, loading.format, x, step.y + 2, lid);
    if (stage === "fill") {
      drawFill(front, art, loading, owl, 0, share, x, step.y + 2);
    }
  }

  /** What a click means, from the front to the back. */
  private answer(spot: Point, view: View, layout: Layout) {
    const { mouth } = layout;
    const { world, clock } = this;
    if (isIn(spot, mouth)) {
      if (world && world.format !== "Godot 4") {
        world.pokedAt = world.age;
        world.pokedX = (spot[0] - mouth.x) / mouth.w;
      }
      return;
    }
    if (isIn(spot, Harbour.owlBox(layout))) {
      this.flappedAt = clock;
      return;
    }
    const part = Dock.under(spot, layout);
    if (part) {
      this.dock.touch(part.name, clock);
      return;
    }
    if (isIn(spot, this.shipBox(layout))) {
      this.salutedAt = clock;
      return;
    }
    const far = Fleet.under(spot, view, layout, clock);
    if (far) {
      this.fleet.greet(far.index, clock);
    }
  }

  private static owlBox({ x, y, build }: Layout): Rect {
    const { owl } = build;
    const wide = Math.round(owl.w * 0.44);
    const top = y + owl.y - owl.foot;
    return { x: x + owl.x - wide / 2, y: top, w: wide, h: owl.h };
  }
  private shipBox({ build }: Layout): Rect {
    const { ship } = build;
    const run = this.loading ?? this.leaving;
    return { x: run?.x ?? -1000, y: run?.y ?? 0, w: ship.w, h: ship.h };
  }

  /** The name of what lies under the pointer. */
  private under(hover: Point | null, view: View, layout: Layout): Held | null {
    if (!hover || isIn(hover, layout.mouth)) {
      return null;
    }
    const owl = Harbour.owlBox(layout);
    if (isIn(hover, owl)) {
      return { ...owl, name: "Golden owl" };
    }
    const part: (Rect & { name: Part }) | null = Dock.under(hover, layout);
    if (part) {
      return part;
    }
    const ship = this.shipBox(layout);
    if (isIn(hover, ship)) {
      return { ...ship, name: "Courier ship" };
    }
    const far = Fleet.under(hover, view, layout, this.clock);
    return far && { x: far.x, y: far.y, w: far.w, h: far.h, name: far.name };
  }
}
