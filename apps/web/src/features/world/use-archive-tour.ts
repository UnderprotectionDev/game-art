import { useEffect, useState } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";

import {
  archive,
  assets,
  FIRE,
  LATEST,
  matching,
  openAsset,
  showPicture,
  throwIn,
} from "./archive-state";
import { here } from "./choices";
import { useShared } from "./state";

/** The library waits this long after the visitor's last touch. */
const REST = 7000;
const ARRIVAL = 1600;
const LOOK = 1250;

/** The next asset on the shelves, or among those the word found. */
function openNext() {
  const found = matching(archive.state.word);
  const shown = assets.at(archive.state.open);
  const place = shown ? found.indexOf(shown) : -1;
  const next = found.at((place + 1) % Math.max(1, found.length));
  if (next) {
    openAsset(assets.indexOf(next));
  }
}

/** What the library does by itself, each with the time it takes. */
const STEPS: [act: () => void, span: number][] = [
  [throwIn, FIRE.end + 700],
  [openNext, LOOK + 500],
  ...Array.from({ length: LATEST + 1 }, (_, picture): [() => void, number] => [
    () => {
      showPicture(picture);
    },
    LOOK,
  ]),
];

/**
 * Burns, returns and turns one asset after the other for as long as nobody
 * touches the library. Any press or key hands it over to the visitor.
 */
export function useArchiveTour() {
  const isHere = useShared(here, (state) => state === "library");
  const isStill = useStaticMotion();
  const [isTouring, setIsTouring] = useState(false);
  useEffect(() => {
    if (!isHere || isStill) {
      return () => null;
    }
    let step = 0;
    let due = performance.now() + ARRIVAL;
    const rest = () => {
      step = 0;
      due = performance.now() + REST;
      setIsTouring(false);
    };
    const tick = () => {
      const next = STEPS.at(step);
      if (performance.now() < due || document.hidden || !next) {
        return;
      }
      const [act, span] = next;
      act();
      step = (step + 1) % STEPS.length;
      due = performance.now() + span;
      setIsTouring(true);
    };
    const timer = window.setInterval(tick, 120);
    window.addEventListener("pointerdown", rest);
    window.addEventListener("keydown", rest);
    window.addEventListener("input", rest);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("pointerdown", rest);
      window.removeEventListener("keydown", rest);
      window.removeEventListener("input", rest);
      setIsTouring(false);
    };
  }, [isHere, isStill]);
  return isTouring;
}
