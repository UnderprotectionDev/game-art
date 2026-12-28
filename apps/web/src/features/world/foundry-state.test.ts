import { describe, expect, it } from "vitest";

import { Batch, REFIRE, sentBack, slotStates } from "./foundry-state";

const done = slotStates(1, true, 1);

describe("the kilns", () => {
  it("only the failed slot goes back into its kiln", () => {
    expect(slotStates(0.6, false, 0)).toStrictEqual([
      "Verified",
      "Verified",
      "Verified",
      "Failed",
    ]);
    expect(slotStates(0.6, true, 0.5)).toStrictEqual([
      "Verified",
      "Verified",
      "Verified",
      "Running",
    ]);
    expect(done).toStrictEqual([
      "Verified",
      "Verified",
      "Verified",
      "Verified",
    ]);
  });

  it("the town bakes one batch after another and keeps what is done", () => {
    const batch = new Batch();
    const seen = new Set<string>();
    for (let time = 0; time < 60_000; time += 50) {
      seen.add(
        batch
          .next(done, time)
          .map((state) => state[0])
          .join("")
      );
    }
    expect([...seen]).toStrictEqual([
      "VVVV",
      "WWWW",
      "RWWW",
      "RRWW",
      "RRRW",
      "RRRR",
      "VRRR",
      "VVRR",
      "VVVR",
      "VVVF",
    ]);
  });

  it("a retry does not wait, and the visitor's own choice ends the batch", () => {
    const batch = new Batch();
    let time = 0;
    while (batch.next(done, time)[3] !== "Failed") {
      time += 50;
    }
    sentBack.setState(() => time + 10);
    expect(batch.next(done, time + 50)[3]).toBe("Running");
    expect(batch.phase).toBe("again");
    expect(batch.next(done, time + 100 + REFIRE)[3]).toBe("Verified");
    const failed = slotStates(1, false, 0);
    expect(batch.next(failed, time + 200 + REFIRE)).toBe(failed);
    expect(batch.phase).toBe("off");
  });
});
