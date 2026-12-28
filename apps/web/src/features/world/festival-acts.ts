import {
  HOOP,
  HOOP_LIT,
  LETTER,
  PORTAL,
  PORTAL_OPEN,
  STAR,
  stamp,
  tick,
} from "./festival-art";
import { mix, smooth } from "./festival-course";
import type { Fleet } from "./festival-fleet";
import { Harbour } from "./festival-harbour";
import type { Moment, Wish } from "./festival-harbour";
import type { Picture } from "./images";
import { FRAMES, LEAP } from "./owl-clips";
import type { Clip } from "./owl-clips";
import type { Point } from "./route";

type Context = CanvasRenderingContext2D;

/** The owl as the festival sees it. */
export interface Flier {
  /** Middle of its cell. */
  at: Point;
  /** Where it flies when no clip takes it anywhere. */
  home: Point;
  /** The far end of a blink. */
  leap: Point;
  /** Half the height of a loop. */
  radius: number;
  /** Clip the editor has picked. */
  picked: Clip;
  /** Clip and drawing that show right now, links between clips included. */
  clip: Clip;
  frame: number;
  /** The visitor holds a drawing. */
  isHeld: boolean;
}

interface Hoop {
  at: Point;
  /** Art pixels per second to the left. */
  speed: number;
  litAt: number | null;
  /** Place in the row it waits in; `null` flies past. */
  seat: number | null;
}
interface Star {
  at: Point;
  born: number;
  /** When it leaves the ring for the row of hoops. */
  goes: number;
}
interface Post {
  from: Point;
  berth: number;
  sentAt: number;
}

const GOLD = ["#fff6c8", "#ffd65a", "#ff9a3c"];
const VIOLET = ["#c89bff", "#7a4bff", "#8fe4ff", "#ffffff"];
const ICE = ["#ffffff", "#c3f3ff", "#5fc8ff"];
const HEARTS = ["#ff5a7a", "#ffffff", "#ffd65a", "#ff9fc0"];
const LIT = HOOP_LIT.frames.length * HOOP_LIT.pace;
const OPENING = PORTAL_OPEN.frames.length * PORTAL_OPEN.pace;
const POST = 820;
/** Clips that need the sky to the right of the owl for themselves. */
const WIDE = new Set<Clip>(["dive", "loop", "blink"]);

/** What a clip does to the sky: every one leaves something behind. */
export class Acts {
  private hoops: Hoop[] = [];
  private stars: Star[] = [];
  private post: Post | null = null;
  private lastPost = -Infinity;
  private berth: number | null = null;
  /** The seat is a balloon, not an island. */
  private isAloft = true;
  private picked: Clip | null = null;
  /** 0 the portals are shut, 1 they are open. */
  private open = 0;
  private lastClip: Clip = "fly";
  private lastFrame = -1;
  /** Page clock of what may move; it stands while a frame is held. */
  private clock = 0;

  /** The place an owl that lands sits down on, instead of the broom. */
  public perch(harbour: Harbour): Point | null {
    const isDown = this.picked === "land" || this.picked === "takeoff";
    if (!isDown || this.berth === null) {
      return null;
    }
    const [x, y] = harbour.placeOf(this.berth);
    // Its claws reach thirty pixels down: to the top of a balloon, or on a
    // screen too low for that, to the grass of an island.
    return [x, y - (this.isAloft ? 76 : 7)];
  }

  /** What the picked clip asks of the islands and balloons. */
  public wish(owl: Flier, moment: Moment): Wish | null {
    const { layout, passed } = moment;
    const { width, height, panel } = layout;
    const [x, y] = owl.home;
    if (owl.picked !== this.picked) {
      this.picked = owl.picked;
      this.isAloft = height >= 260;
      const seat = Harbour.next(this.isAloft ? "balloon" : "isle", passed);
      this.berth =
        {
          carry: Harbour.next("balloon", passed),
          ice: Harbour.mill,
          land: seat,
          takeoff: seat,
        }[owl.picked as string] ?? null;
    }
    const aside = Math.min(x + 142, width - (layout.isNarrow ? 34 : 52));
    if (owl.picked === "carry") {
      const top = layout.isNarrow ? layout.title[1] + 52 : 62;
      return {
        berth: this.berth,
        still: "letter",
        meet: [aside, Math.max(top, Math.min(y + 14, panel - 52))],
      };
    }
    if (owl.picked === "ice") {
      return {
        berth: this.berth,
        still: "frost",
        meet: [aside, Math.min(y + 26, panel - 50)],
      };
    }
    if (owl.picked === "land" || owl.picked === "takeoff") {
      const down = this.isAloft
        ? Math.min(y + 80, panel - 50)
        : Math.min(y + 46, panel - 34);
      return { berth: this.berth, meet: [x, down] };
    }
    const isBusy = WIDE.has(owl.picked) || this.hoops.length > 0;
    return isBusy ? { berth: null, meet: [0, 0] } : null;
  }

  public update(owl: Flier, moment: Moment, harbour: Harbour, fleet: Fleet) {
    if (moment.still) {
      return;
    }
    const past = owl.isHeld ? 0 : moment.past;
    this.clock += past;
    const isOpen = owl.picked === "blink";
    this.open = Math.min(
      1,
      Math.max(0, this.open + moment.past / (isOpen ? OPENING : -OPENING))
    );
    const isNew = owl.clip !== this.lastClip || owl.frame !== this.lastFrame;
    if (isNew) {
      this.beat(owl, moment, harbour, fleet);
    }
    this.lastClip = owl.clip;
    this.lastFrame = owl.frame;
    this.fly(owl, moment, past);
    this.unroll(moment, past);
    this.send(owl, moment, harbour);
  }

  /** Something that belongs to one drawing of a clip. */
  private beat(owl: Flier, moment: Moment, harbour: Harbour, fleet: Fleet) {
    const { time, effects, layout } = moment;
    const [x, y] = owl.at;
    const { clip, frame } = owl;
    if (clip === "dive" && frame === 0) {
      // It gets to the owl in the middle of the fall.
      this.hoops.push({
        at: [layout.width + 34, owl.home[1] + 30],
        speed: 0,
        litAt: null,
        seat: null,
      });
    } else if (clip === "loop") {
      if (frame === 0) {
        this.row(owl, moment);
      }
      this.stars.push({
        at: [x, y],
        born: this.clock,
        goes: this.clock + 1000 - frame * 30,
      });
    } else if (clip === "roll" && frame === 1) {
      fleet.roll(time);
      effects.ring(x, y, time, "#ffffff", 40);
    } else if (clip === "blink" && (frame === LEAP.from || frame === LEAP.to)) {
      const door = frame === LEAP.from ? owl.at : Acts.farDoor(owl);
      effects.ring(door[0], door[1], time, "#d8b4ff", 46);
      effects.burst(door[0], door[1], time, {
        count: 30,
        colours: VIOLET,
        speed: 110,
        pull: 10,
        life: 800,
      });
    } else if (clip === "ice" && frame === 5) {
      Acts.castAt(harbour, owl, moment);
    } else if (clip === "hoot" && (frame === 3 || frame === 6)) {
      effects.ring(x + 22, y - 6, time, "#fff6c8", 30 + frame * 8);
      if (frame === 6) {
        harbour.greet(time);
      }
    } else {
      this.touch(owl, moment, harbour);
    }
  }

  /** Leaves and dust where the claws leave the ground or meet it. */
  private touch(owl: Flier, { effects, time }: Moment, harbour: Harbour) {
    const { clip, frame } = owl;
    const [x, y] = owl.at;
    const isOff = clip === "takeoff" && frame === 3;
    const isDown = clip === "land" && frame === FRAMES - 1;
    if ((isOff || isDown) && this.berth !== null) {
      harbour.press(this.berth);
    }
    if (isOff) {
      effects.burst(x, y + 26, time, {
        count: 24,
        colours: ["#f5cc04", "#e67d00", "#fff1d6", "#9be08a"],
        speed: 80,
        lift: 30,
        pull: 70,
        life: 1300,
        spread: [26, 4],
      });
    } else if (isDown) {
      effects.burst(x, y + 26, time, {
        count: 14,
        colours: ["#fff1d6", "#e8d3b0"],
        speed: 40,
        pull: 20,
        life: 600,
        spread: [16, 2],
      });
    }
  }

  private static farDoor({ at, home, leap }: Flier): Point {
    const isAtHome = Math.abs(at[0] - home[0]) < Math.abs(at[0] - leap[0]);
    return isAtHome ? leap : home;
  }

  /** Three hoops line up in front of an owl that loops. */
  private row({ home }: Flier, { layout }: Moment) {
    if (this.hoops.some(({ seat }) => seat !== null)) {
      return;
    }
    const room = layout.width - home[0] - 62;
    const count = Math.max(1, Math.min(3, Math.floor(room / 48) + 1));
    for (let seat = 0; seat < count; seat += 1) {
      this.hoops.push({
        at: [layout.width + 40 + seat * 56, home[1] - 8],
        speed: 0,
        litAt: null,
        seat,
      });
    }
  }

  private static castAt(harbour: Harbour, { at }: Flier, moment: Moment) {
    const { effects, time } = moment;
    if (!harbour.isThere(Harbour.mill) || harbour.isFrozen) {
      return;
    }
    const [millX, millY] = harbour.placeOf(Harbour.mill);
    const fall: Point = [millX + 34, millY + 24];
    effects.bolt({
      x: at[0] + 24,
      y: at[1] + 4,
      toX: fall[0],
      toY: fall[1],
      born: time,
      span: 420,
      colours: ICE,
      hasTrail: true,
      onHit: (hitAt) => {
        harbour.freeze(hitAt);
        effects.ring(fall[0], fall[1], hitAt, "#c3f3ff", 48);
        effects.burst(fall[0], fall[1], hitAt, {
          count: 46,
          colours: ICE,
          speed: 95,
          lift: 20,
          pull: 90,
          life: 1100,
          size: 3,
        });
      },
    });
  }

  private light(hoop: Hoop, { effects, time }: Moment) {
    if (hoop.litAt !== null && this.clock - hoop.litAt < LIT) {
      return;
    }
    hoop.litAt = this.clock;
    effects.ring(hoop.at[0], hoop.at[1], time, "#ffe08a", 52);
  }

  private fly(owl: Flier, moment: Moment, past: number) {
    const { layout, effects, time } = moment;
    const step = past / 1000;
    this.hoops = this.hoops.filter((hoop) => {
      const { seat, litAt } = hoop;
      if (seat !== null) {
        const isLeaving = owl.picked !== "loop";
        const goal = isLeaving
          ? layout.width + 60
          : Math.min(owl.home[0] + 80, layout.width - 34) + seat * 50;
        const share = 1 - Math.exp(-past / (isLeaving ? 420 : 260));
        hoop.at[0] += (goal - hoop.at[0]) * share;
        hoop.at[1] =
          owl.home[1] - 8 + Math.sin(this.clock / 420 - seat * 0.9) * 5;
        return !isLeaving || hoop.at[0] < layout.width + 40;
      }
      if (litAt === null) {
        const gap = hoop.at[0] - owl.at[0];
        // The owl cannot miss it: the hoop rides on the same wind.
        const near = smooth(1 - gap / 130);
        hoop.speed = Math.max(hoop.speed, (layout.width - owl.home[0]) / 0.72);
        hoop.at[0] -= hoop.speed * step;
        hoop.at[1] = mix(
          hoop.at[1],
          owl.at[1],
          near * (1 - Math.exp(-past / 40))
        );
        if (gap < 4) {
          this.light(hoop, moment);
        }
        return hoop.at[0] > -40;
      }
      hoop.at[0] -= 46 * step;
      if (this.clock - litAt < 170) {
        hoop.at[1] = mix(hoop.at[1], owl.at[1], 1 - Math.exp(-past / 40));
      }
      if (this.clock - litAt < LIT) {
        return true;
      }
      effects.burst(hoop.at[0], hoop.at[1], time, {
        count: 60,
        colours: GOLD,
        speed: 70,
        pull: 60,
        life: 1100,
        size: 3,
        spread: [18, 30],
      });
      return false;
    });
  }

  /** The ring of stars opens and runs through the hoops, one after another. */
  private unroll(moment: Moment, past: number) {
    const row = this.hoops.filter(({ seat }) => seat !== null);
    this.stars = this.stars.filter((star) => {
      if (this.clock < star.goes) {
        return true;
      }
      const [before] = star.at;
      star.at[0] += past * 0.36;
      const line = row[0]?.at[1] ?? star.at[1];
      star.at[1] += (line - star.at[1]) * (1 - Math.exp(-past / 130));
      for (const hoop of row) {
        if (before < hoop.at[0] && star.at[0] >= hoop.at[0]) {
          this.light(hoop, moment);
        }
      }
      return star.at[0] < moment.layout.width + 20;
    });
  }

  /** A letter for the passenger of the balloon that has come alongside. */
  private send(owl: Flier, moment: Moment, harbour: Harbour) {
    const { time, effects } = moment;
    if (this.post) {
      if (time - this.post.sentAt < POST) {
        return;
      }
      const { berth } = this.post;
      const [x, y] = harbour.placeOf(berth);
      harbour.deliver(berth, time);
      effects.ring(x, y + 14, time, "#ffffff", 40);
      effects.burst(x, y + 6, time, {
        count: 44,
        colours: HEARTS,
        speed: 90,
        lift: 60,
        pull: 90,
        life: 1500,
        size: 3,
      });
      this.post = null;
      this.lastPost = time;
      return;
    }
    const isReady =
      owl.clip === "carry" &&
      !owl.isHeld &&
      this.berth !== null &&
      harbour.isThere(this.berth) &&
      time - this.lastPost > 2400;
    if (isReady && this.berth !== null) {
      this.post = {
        from: [owl.at[0] + 5, owl.at[1] + 20],
        berth: this.berth,
        sentAt: time,
      };
    }
  }

  private drawHoops(context: Context, sheet: Picture, half: "left" | "right") {
    for (const { at, litAt } of this.hoops) {
      const since = litAt === null ? Infinity : this.clock - litAt;
      const isLit = since < LIT;
      const strip = isLit ? HOOP_LIT : HOOP;
      const step = isLit
        ? Math.floor(since / HOOP_LIT.pace)
        : tick(HOOP, this.clock);
      stamp(context, sheet, strip, step, at, half);
    }
  }

  private drawPortals(
    context: Context,
    sheet: Picture,
    owl: Flier,
    { still }: Moment
  ) {
    const open = still ? Number(owl.picked === "blink") : this.open;
    if (open === 0) {
      return;
    }
    const isOpen = open === 1;
    const strip = isOpen ? PORTAL : PORTAL_OPEN;
    const step = isOpen
      ? tick(PORTAL, still ? 0 : this.clock)
      : Math.floor(open * PORTAL_OPEN.frames.length);
    for (const door of [owl.home, owl.leap]) {
      stamp(context, sheet, strip, step, door);
    }
  }

  /** Everything the owl flies in front of. */
  public drawBack(
    context: Context,
    sheet: Picture,
    owl: Flier,
    moment: Moment
  ) {
    this.drawPortals(context, sheet, owl, moment);
    if (moment.still) {
      Acts.pose(context, sheet, owl, moment, "left");
      return;
    }
    this.drawHoops(context, sheet, "left");
  }

  /** The near half of the hoops, the stars and the post. */
  public drawFront(
    context: Context,
    sheet: Picture,
    owl: Flier,
    moment: Moment,
    harbour: Harbour
  ) {
    if (moment.still) {
      Acts.pose(context, sheet, owl, moment, "right");
      return;
    }
    for (const { at, born } of this.stars) {
      // They twinkle by stepping aside for a moment, never by fading.
      const isShown = Math.floor((this.clock - born) / 90) % 7 !== 5;
      if (isShown) {
        stamp(context, sheet, STAR, 0, at);
      }
    }
    this.drawHoops(context, sheet, "right");
    if (this.post) {
      const { from, berth, sentAt } = this.post;
      const t = (moment.time - sentAt) / POST;
      const [x, y] = harbour.placeOf(berth);
      stamp(context, sheet, LETTER, 0, [
        mix(from[0], x + 2, t),
        mix(from[1], y + 14, t) - Math.sin(t * Math.PI) * 30,
      ]);
    }
  }

  /** One finished picture of a clip, for a page without motion. */
  private static pose(
    context: Context,
    sheet: Picture,
    { picked, at, home, radius }: Flier,
    { layout }: Moment,
    half: "left" | "right"
  ) {
    if (picked === "dive") {
      stamp(context, sheet, HOOP_LIT, 2, at, half);
    } else if (picked === "loop") {
      const room = layout.width - home[0] - 62;
      const count = Math.max(1, Math.min(3, Math.floor(room / 48) + 1));
      for (let seat = 0; seat < count; seat += 1) {
        const x = Math.min(home[0] + 80, layout.width - 34) + seat * 50;
        stamp(context, sheet, HOOP_LIT, 3, [x, home[1] - 8], half);
      }
      const dots = half === "right" ? FRAMES : 0;
      for (let index = 0; index < dots; index += 1) {
        const angle = (index / FRAMES) * Math.PI * 2;
        const dot: Point = [
          home[0] + Math.sin(angle) * radius,
          home[1] + (Math.cos(angle) - 1) * radius,
        ];
        if (Math.hypot(dot[0] - at[0], dot[1] - at[1]) > 26) {
          stamp(context, sheet, STAR, 0, dot);
        }
      }
    }
  }
}
