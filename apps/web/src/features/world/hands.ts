import { archive } from "./archive-state";
import { play } from "./choices";
import { delivery } from "./engine-state";
import { roam } from "./hero-state";
import { land } from "./land";
import { conjure } from "./magic";
import { spend } from "./mana";
import { glass } from "./ridge-state";
import { createRoute } from "./route";
import type { Point } from "./route";
import type { Scene } from "./scene";
import { watchArchive } from "./watch-archive";
import { watchCourt } from "./watch-court";
import { lakeSpot, watchLand } from "./watch-land";
import { watchMagic } from "./watch-magic";
import { bench, recipe } from "./works-state";

/** The stores of single stops that change what the map shows. */
const stores = [archive, delivery, glass, land, bench, recipe];

/** Calls back whenever one of the stops changed the map. */
function follow(repaint: () => void) {
  const subscriptions = stores.map((store) => store.subscribe(repaint));
  return () => {
    for (const { unsubscribe } of subscriptions) {
      unsubscribe();
    }
  };
}

/** The wizard practises on the stone idols, on his own cooldowns. */
function practise(scene: Scene, time: number) {
  const next = scene.drill(time);
  if (next && spend(next.spell, time, true)) {
    conjure(scene, [next.x, next.y], time, next.spell, { isPractice: true });
  }
}

/** Casts the picked spell at a point of the map, if it is ready. */
function cast(scene: Scene, at: Point, time: number) {
  const { spell } = play.state;
  if (spend(spell, time)) {
    conjure(scene, at, time, spell);
  }
}

/** What the visitor can do on the map. It loads beside the scene. */
export const hands = {
  cast,
  createRoute,
  follow,
  lakeSpot,
  practise,
  roam,
  watchArchive,
  watchCourt,
  watchLand,
  watchMagic,
};
