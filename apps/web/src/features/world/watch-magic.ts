import type { RefObject } from "react";

import { cue, play } from "./choices";
import { demo } from "./hero-state";
import { conjure } from "./magic";
import { spend } from "./mana";
import type { Scene, Walk } from "./scene";

/** The action bar and the talents talk to the map through their stores. */
export function watchMagic(scene: Scene, walk: RefObject<Walk | null>) {
  const pressed = cue.subscribe(({ act }) => {
    if (!walk.current) {
      return;
    }
    const now = performance.now();
    if (act === "owl") {
      scene.call(now);
    } else if (spend(act, now)) {
      conjure(scene, scene.aim(walk.current, now), now, act);
    }
  });
  // A talent is shown free of charge, as often as the visitor asks.
  const tried = demo.subscribe(({ talent }) => {
    if (walk.current && talent !== null) {
      const now = performance.now();
      conjure(scene, scene.aim(walk.current, now), now, play.state.spell, {
        shown: talent,
        isPractice: true,
      });
    }
  });
  return () => {
    pressed.unsubscribe();
    tried.unsubscribe();
  };
}
