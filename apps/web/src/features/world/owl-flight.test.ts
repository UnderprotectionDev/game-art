import { describe, expect, it } from "vitest";

import { play } from "./choices";
import type { Play } from "./choices";
import { clips, FRAMES, isGone, lengthOf } from "./owl-clips";
import type { Clip } from "./owl-clips";
import { OwlFlight, placeOwl, skyPlace } from "./owl-flight";
import type { OwlNow } from "./owl-flight";
import { crossing, Wings } from "./owl-wings";

const { home, room } = skyPlace(576, 430);
const PAST = 1000 / 60;

/** Flies for some seconds and reports every picture. */
function fly(flight: OwlFlight, change: Partial<Play>, seconds: number) {
  const seen: OwlNow[] = [];
  for (let at = 0; at < seconds * 1000; at += PAST) {
    seen.push(
      flight.follow({
        past: PAST,
        still: false,
        play: { ...play.first, ...change },
        room,
      })
    );
  }
  return seen;
}

describe("the flight of the owl", () => {
  it("every clip but the rest has twelve frames", () => {
    expect(clips.length).toBeGreaterThanOrEqual(9);
    for (const { id } of clips) {
      expect(lengthOf(id)).toBe(id === "rest" ? 4 : FRAMES);
    }
  });

  it("the body never jumps from one clip to the next", () => {
    const flight = new OwlFlight();
    const perch: [number, number] = [home[0] - 60, home[1] + 20];
    const order: Clip[] = [
      "dive",
      "loop",
      "land",
      "fly",
      "takeoff",
      "ice",
      "blink",
      "roll",
      "rest",
      "glide",
      "carry",
      "hoot",
      "dive",
    ];
    let last: { clip: Clip; at: [number, number]; gone: boolean } | null = null;
    const jumps: string[] = [];
    for (const clip of order) {
      // An odd length, so the picks come in the middle of a beat.
      for (const now of fly(flight, { clip }, 2.37)) {
        const at = placeOwl(now, home, perch);
        const gone = isGone(now.clip, now.frame);
        const isSeated = now.clip === "rest" || last?.clip === "rest";
        const step = last
          ? Math.hypot(at[0] - last.at[0], at[1] - last.at[1])
          : 0;
        // Sitting down swaps the drawing, whose claws are ten rows lower.
        if (step > (isSeated ? 12 : 9) && !(gone && last?.gone === true)) {
          jumps.push(`${last?.clip} to ${now.clip} ${now.frame}: ${step}`);
        }
        last = { clip: now.clip, at: [at[0], at[1]], gone };
      }
    }
    expect(jumps).toStrictEqual([]);
  });

  it("a pick waits for the beat, then the timeline marks its frames", () => {
    const flight = new OwlFlight();
    fly(flight, { clip: "fly" }, 0.4);
    const seen = fly(flight, { clip: "loop" }, 2);
    expect(seen[0]?.clip).toBe("fly");
    expect(seen[0]?.marked).toBe(-1);
    const start = seen.findIndex(({ clip }) => clip === "loop");
    expect(start * PAST).toBeLessThan(700);
    expect(seen[start]?.frame).toBe(0);
    expect(new Set(seen.slice(start).map(({ marked }) => marked)).size).toBe(
      12
    );
  });

  it("a held frame stands still on its place in the clip", () => {
    const flight = new OwlFlight();
    const seen = fly(flight, { clip: "dive", frame: 7 }, 2);
    const [before, after] = seen.slice(-2);
    expect(after).toMatchObject({ clip: "dive", frame: 7, marked: 7 });
    expect(after?.y ?? 0).toBeCloseTo(before?.y ?? 1, 1);
    expect(after?.y ?? 0).toBeGreaterThan(30);
  });

  it("land and take off reach the perch and leave it", () => {
    const seen = fly(new OwlFlight(), { clip: "land" }, 6);
    expect(Math.max(...seen.map(({ perch }) => perch))).toBe(1);
    expect(seen.map(({ clip }) => clip)).toContain("takeoff");
    expect(seen.at(-1)?.perch).toBeLessThanOrEqual(1);
  });

  it("the companion takes off, flies, lands and sits", () => {
    const wings = new Wings();
    const seen: Clip[] = [];
    const watch = (isBound: boolean, gap: number, from: number, to: number) => {
      for (let time = from; time < to; time += PAST) {
        const { clip } = wings.follow(time, isBound, gap);
        if (seen.at(-1) !== clip) {
          seen.push(clip);
        }
      }
    };
    watch(true, 0, 0, 500);
    watch(false, 60, 500, 2500);
    watch(true, 2, 2500, 5000);
    expect(seen).toStrictEqual(["rest", "takeoff", "fly", "land", "rest"]);
  });

  it("a flight between two seats starts and ends on the ground", () => {
    expect(crossing(0, 1300)).toMatchObject({ clip: "takeoff", drop: 10 });
    expect(crossing(650, 1300).clip).toBe("fly");
    expect(crossing(1299, 1300)).toMatchObject({ clip: "land", drop: 10 });
  });
});
