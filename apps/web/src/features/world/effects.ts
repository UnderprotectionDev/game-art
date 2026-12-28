import { disc } from "./draw";
import type { View } from "./draw";

type Context = CanvasRenderingContext2D;

interface Spark {
  x: number;
  y: number;
  speedX: number;
  speedY: number;
  pull: number;
  born: number;
  life: number;
  size: number;
  colour: string;
}
interface Bolt {
  x: number;
  y: number;
  toX: number;
  toY: number;
  born: number;
  span: number;
  colours: string[];
  /** Leaves sparks along its way. */
  hasTrail?: boolean;
  onHit: (time: number) => void;
}
interface Ring {
  x: number;
  y: number;
  born: number;
  colour: string;
  reach: number;
}

interface Burst {
  count: number;
  colours: string[];
  /** World pixels per second. */
  speed: number;
  /** Extra upward speed. */
  lift?: number;
  pull?: number;
  life?: number;
  size?: number;
  /** Half the width and height of the area the sparks start in. */
  spread?: [number, number];
}

const LIMIT = 420;
const RING_LIFE = 520;

/** Short-lived pixels that answer an event. Everything runs on the clock. */
export class Effects {
  private sparks: Spark[] = [];
  private bolts: Bolt[] = [];
  private rings: Ring[] = [];
  private shakeUntil = 0;

  public burst(x: number, y: number, time: number, burst: Burst) {
    const { count, colours, speed, lift = 0, pull = 160 } = burst;
    const { life = 600, size = 2, spread = [0, 0] } = burst;
    for (let i = 0; i < count && this.sparks.length < LIMIT; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const force = speed * (0.35 + Math.random() * 0.65);
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 2 * spread[0],
        y: y + (Math.random() - 0.5) * 2 * spread[1],
        speedX: Math.cos(angle) * force,
        speedY: Math.sin(angle) * force * 0.8 - lift,
        pull,
        born: time,
        life: life * (0.5 + Math.random() * 0.5),
        size,
        colour: colours[i % colours.length] ?? "#fff",
      });
    }
  }

  public ring(
    x: number,
    y: number,
    time: number,
    colour: string,
    reach: number
  ) {
    this.rings.push({ x, y, born: time, colour, reach });
  }

  public bolt(bolt: Bolt) {
    this.bolts.push(bolt);
  }

  public shake(time: number, span: number) {
    this.shakeUntil = time + span;
  }

  /** Whole art pixels the camera is knocked off its place. */
  public offset(time: number): [x: number, y: number] {
    if (time >= this.shakeUntil) {
      return [0, 0];
    }
    const step = Math.floor(time / 34);
    return [step % 2 === 0 ? 1 : -1, step % 3 === 0 ? 1 : -1];
  }

  public draw(context: Context, view: View, time: number) {
    this.drawRings(context, view, time);
    this.drawBolts(context, view, time);
    this.sparks = this.sparks.filter(({ born, life }) => time - born < life);
    for (const spark of this.sparks) {
      const t = (time - spark.born) / 1000;
      const age = (time - spark.born) / spark.life;
      const size = age > 0.66 ? Math.max(1, spark.size - 1) : spark.size;
      context.fillStyle = spark.colour;
      context.fillRect(
        Math.round(spark.x + spark.speedX * t - view.x),
        Math.round(
          spark.y + spark.speedY * t + (spark.pull * t * t) / 2 - view.y
        ),
        size,
        size
      );
    }
  }

  private drawRings(context: Context, view: View, time: number) {
    this.rings = this.rings.filter(({ born }) => time - born < RING_LIFE);
    for (const { x, y, born, colour, reach } of this.rings) {
      const age = (time - born) / RING_LIFE;
      const radius = reach * (1 - (1 - age) ** 3);
      const steps = Math.max(12, Math.round(radius * 1.6));
      context.fillStyle = colour;
      for (let i = 0; i < steps; i += 1) {
        // The ring breaks up into dots as it fades.
        if (age > 0.5 && i % 3 === 0) {
          continue;
        }
        const angle = (i / steps) * Math.PI * 2;
        context.fillRect(
          Math.round((x + Math.cos(angle) * radius - view.x) / 2) * 2,
          Math.round((y + Math.sin(angle) * radius * 0.62 - view.y) / 2) * 2,
          2,
          2
        );
      }
    }
  }

  private drawBolts(context: Context, view: View, time: number) {
    const flying: Bolt[] = [];
    for (const bolt of this.bolts) {
      const t = (time - bolt.born) / bolt.span;
      if (t < 0) {
        flying.push(bolt);
        continue;
      }
      if (t >= 1) {
        bolt.onHit(time);
        continue;
      }
      flying.push(bolt);
      if (bolt.hasTrail === true) {
        const arc = Math.sin(t * Math.PI) * 14;
        this.burst(
          bolt.x + (bolt.toX - bolt.x) * t,
          bolt.y + (bolt.toY - bolt.y) * t - arc,
          time,
          {
            count: 2,
            colours: bolt.colours,
            speed: 14,
            pull: -30,
            life: 900,
            size: 3,
            spread: [4, 4],
          }
        );
      }
      for (let tail = 7; tail >= 0; tail -= 1) {
        const at = Math.max(0, t - tail * 0.035);
        const x = bolt.x + (bolt.toX - bolt.x) * at;
        const arc = Math.sin(at * Math.PI) * 14;
        const y = bolt.y + (bolt.toY - bolt.y) * at - arc;
        context.fillStyle =
          bolt.colours[
            Math.min(bolt.colours.length - 1, Math.floor(tail / 2))
          ] ?? "#fff";
        disc(context, x - view.x, y - view.y, Math.max(1, 6 - tail * 0.7));
      }
    }
    this.bolts = flying;
  }
}
