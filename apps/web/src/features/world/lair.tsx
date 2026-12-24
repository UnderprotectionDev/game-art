import { useEffect, useRef, useState } from "react";

import {
  useFrameLoop,
  useStaticMotion,
} from "@/features/product/ui/motion/motion-control";

import { cuts, mapTarget } from "./choices";
import { DownloadButton } from "./download-button";
import { Hoard, LOOT } from "./hoard";
import { loadImage } from "./images";

/** The dragon's hoard below the academy; visitors may try to take from it. */
export function Lair() {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [hoard, setHoard] = useState<Hoard | null>(null);
  const isStill = useStaticMotion();
  useEffect(() => {
    let isActive = true;
    const load = async () => {
      const [cave, dragon, coins, riches, props, ...items] = await Promise.all([
        loadImage("lair/cave"),
        loadImage("lair/dragon"),
        loadImage("lair/hoard"),
        loadImage("lair/riches"),
        loadImage("props"),
        ...LOOT.map(async (name) => await loadImage(`items/${name}`)),
      ]);
      if (isActive) {
        setHoard(
          new Hoard(
            { cave, dragon, coins, riches, props, items },
            (kind) => cuts.state[kind]
          )
        );
      }
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- The cave stays dark.
    load().catch(() => null);
    return () => {
      isActive = false;
    };
  }, []);
  const paint = (time: number) => {
    const node = canvas.current;
    const context = node?.getContext("2d");
    if (!node || !context || !hoard) {
      return;
    }
    const size = innerWidth > 2200 ? 3 : 2;
    const width = Math.ceil(node.clientWidth / size);
    const height = Math.ceil(node.clientHeight / size);
    if (node.width !== width || node.height !== height) {
      node.width = width;
      node.height = height;
      hoard.resize(width, height, isStill);
    }
    hoard.draw(context, time, isStill);
  };
  useFrameLoop(
    (time) => {
      paint(time);
      return true;
    },
    { target: root, enabled: hoard !== null }
  );
  useEffect(() => {
    if (!isStill) {
      return () => null;
    }
    const repaint = () => {
      paint(0);
    };
    repaint();
    window.addEventListener("resize", repaint);
    return () => {
      window.removeEventListener("resize", repaint);
    };
  });
  useEffect(() => {
    const node = root.current;
    if (!node || !hoard) {
      return () => null;
    }
    const spot = ({ clientX, clientY }: MouseEvent) => {
      const box = node.getBoundingClientRect();
      const scale = (canvas.current?.width ?? 1) / box.width;
      return [
        (clientX - box.left) * scale,
        (clientY - box.top) * scale,
      ] as const;
    };
    const move = (event: PointerEvent) => {
      const at = spot(event);
      hoard.point(...at);
      node.dataset.grab = String(hoard.canHold(...at));
    };
    const press = (event: PointerEvent) => {
      const { target } = event;
      if (target instanceof Element && target.closest("a, button") === null) {
        hoard.press(...spot(event));
      }
    };
    const release = () => {
      hoard.release();
    };
    const leave = () => {
      hoard.leave();
    };
    node.addEventListener("pointermove", move, { passive: true });
    node.addEventListener("pointerdown", press);
    node.addEventListener("pointerup", release);
    node.addEventListener("pointercancel", leave);
    node.addEventListener("pointerleave", leave);
    return () => {
      node.removeEventListener("pointermove", move);
      node.removeEventListener("pointerdown", press);
      node.removeEventListener("pointerup", release);
      node.removeEventListener("pointercancel", leave);
      node.removeEventListener("pointerleave", leave);
    };
  }, [hoard]);
  return (
    <div className="lair" ref={root}>
      <canvas aria-hidden="true" ref={canvas} />
      <div className="lair-head">
        <h2>Start with an empty field.</h2>
        <DownloadButton />
      </div>
      <nav aria-label="Footer">
        <div>
          <h3>Make</h3>
          <a href="#familiar">Characters</a>
          <a href="#flight">Animation</a>
          <a href="#tiles">Tilesets</a>
          <a href="#hud">HUD kit</a>
          <a href="#effects">Effects</a>
        </div>
        <div>
          <h3>Keep</h3>
          <a href="#jobs">Jobs</a>
          <a href="#library">Library</a>
          <a href="#batch">Recipes</a>
          <a href="#export">Export</a>
          <button
            onClick={() => {
              mapTarget.setState(() => true);
            }}
            type="button"
          >
            World map
          </button>
        </div>
        <div>
          <h3>Get it</h3>
          <a href="/downloads/">Downloads</a>
          <a href="mailto:contact@underprotection.dev">Contact</a>
          <a href="#plan">Walk again</a>
        </div>
      </nav>
      <p>
        This is a sample world. You build the map and the game; GameArtCraft
        draws the art. Pictures are made through your own ChatGPT account and
        shown here faster than they run. Local editing works offline.
      </p>
      {isStill ? null : (
        <p aria-hidden="true" className="lair-hint">
          Go on, take a treasure and throw it. The dragon is only half asleep.
        </p>
      )}
    </div>
  );
}
