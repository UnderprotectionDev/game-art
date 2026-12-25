import { useEffect, useState } from "react";

import { dressOf, pathOf } from "./village-art";
import type { Mood } from "./village-art";
import { BOXES } from "./village-place";

/** Back to front. */
export const LAYERS = [
  { id: "sky", name: "Sky" },
  { id: "far", name: "Mountains" },
  { id: "academy", name: "Academy" },
  { id: "forest", name: "Forest" },
  { id: "near", name: "Ground" },
] as const;
type Layer = (typeof LAYERS)[number]["id"];

const srcOf = (mood: Mood, part: string) =>
  `/art/world/${pathOf(mood, part)}.webp`;

/** Resolves once every drawing of a mood can be painted at once. */
async function loadMood(mood: Mood) {
  const drawings = LAYERS.map(async ({ id }) => {
    const image = new Image();
    image.src = srcOf(mood, id);
    await image.decode();
  });
  await Promise.all([...drawings, dressOf(mood, BOXES)]);
}

/** How long a new light needs to come up over the old one. */
const FADE = 900;

/** The moods on show: the last one, and the one it covers while it fades. */
export function useMoods(isNear: boolean) {
  const [mood, setMood] = useState<Mood>("Night");
  const [shown, setShown] = useState<Mood[]>([]);
  useEffect(() => {
    if (!isNear) {
      return () => null;
    }
    let isActive = true;
    const show = async () => {
      await loadMood(mood);
      if (isActive) {
        setShown((current) => [
          ...current.filter((other) => other !== mood).slice(-1),
          mood,
        ]);
      }
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- The old light stays.
    show().catch(() => null);
    return () => {
      isActive = false;
    };
  }, [isNear, mood]);
  // The covered light goes once the new one is fully up.
  useEffect(() => {
    if (shown.length < 2) {
      return () => null;
    }
    const timer = window.setTimeout(() => {
      setShown((current) => current.slice(-1));
    }, FADE);
    return () => {
      window.clearTimeout(timer);
    };
  }, [shown]);
  return { mood, setMood, shown };
}

export function Paints({ moods, layer }: { moods: Mood[]; layer: Layer }) {
  return moods.map((mood) => (
    <i
      className="paint"
      key={mood}
      style={{ backgroundImage: `url(${srcOf(mood, layer)})` }}
    />
  ));
}
