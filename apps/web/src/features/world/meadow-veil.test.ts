import { describe, expect, it } from "vitest";

import { BLOCK, isMet, Veil } from "./meadow-veil";
import { Wave } from "./meadow-wave";

const WINDOW = { x: 0, y: 0, width: 576, height: 430 };

describe("the veil over the first meadow", () => {
  it("leaves no gaps under a fast pull of the brush", () => {
    const veil = new Veil(640, 760);
    // The whole window between two frames.
    veil.stroke([20, 40], [560, 400], 34);
    for (let step = 0; step <= 200; step += 1) {
      const share = step / 200;
      const x = 20 + 540 * share;
      const y = 40 + 360 * share;
      expect(veil.isOpenAt(x, y)).toBeTruthy();
      expect(veil.isOpenAt(x + 14, y - 14)).toBeTruthy();
    }
    expect(veil.isOpenAt(400, 60)).toBeFalsy();
  });

  it("opens about the width of the brush, and every block once", () => {
    const veil = new Veil(640, 760);
    const fresh = veil.stroke([300, 200], [300, 200], 34);
    const area = fresh.length * BLOCK ** 2;
    expect(area).toBeGreaterThan(Math.PI * 28 ** 2);
    expect(area).toBeLessThan(Math.PI * 40 ** 2);
    expect(veil.stroke([300, 200], [300, 200], 34)).toStrictEqual([]);
  });

  it("takes strokes over the edge of the map", () => {
    const veil = new Veil(640, 760);
    expect(() => veil.stroke([-300, -80], [900, 2000], 34)).not.toThrow();
    expect(veil.isOpenAt(-4, 20)).toBeFalsy();
    expect(veil.isOpenAt(20, -4)).toBeFalsy();
  });

  it("counts the open share of the window as it grows", () => {
    const veil = new Veil(640, 760);
    expect(veil.share(WINDOW)).toBe(0);
    const spots = veil.closedIn(WINDOW);
    for (const spot of spots.slice(0, spots.length / 2)) {
      veil.open(spot);
    }
    expect(veil.share(WINDOW)).toBeCloseTo(0.5, 3);
    // Asked for another box, it counts anew.
    expect(veil.share({ ...WINDOW, height: 100 })).toBe(1);
    expect(veil.share(WINDOW)).toBeCloseTo(0.5, 3);
  });

  it("does not count a block that opens twice", () => {
    const veil = new Veil(640, 760);
    veil.open([3, 3]);
    const share = veil.share(WINDOW);
    expect(veil.open([3, 3])).toBeFalsy();
    expect(veil.share(WINDOW)).toBe(share);
  });

  it("tells a thing when its place starts to open and when it is open", () => {
    const veil = new Veil(640, 760);
    const box = { x: 100, y: 100, width: 40, height: 40 };
    const pane = veil.watch(box);
    expect(isMet(pane)).toBeFalsy();
    veil.open([13, 13]);
    expect(isMet(pane)).toBeTruthy();
    expect(pane).toStrictEqual(veil.look(box));
    for (const spot of veil.closedIn(box)) {
      veil.open(spot);
    }
    expect(pane.closed).toBe(0);
  });

  it("sends a wave outwards until every block around is reached", () => {
    const veil = new Veil(640, 760);
    const dues = veil.around([320, 200], 88);
    const wave = new Wave(dues, 1000, 400);
    expect(wave.step(1000)).toStrictEqual([]);
    const early = wave.step(1100);
    const late = wave.step(1230);
    expect(early.length).toBeGreaterThan(0);
    expect(late.length).toBeGreaterThan(early.length);
    expect(wave.isOver).toBeTruthy();
    expect(early.length + late.length).toBe(dues.length);
  });
});
