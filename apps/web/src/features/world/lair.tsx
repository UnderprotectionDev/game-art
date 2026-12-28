import { useEffect, useRef, useState } from "react";

import {
  useFrameLoop,
  useStaticMotion,
} from "@/features/product/ui/motion/motion-control";

import { cuts, mapTarget } from "./choices";
import { DownloadButton } from "./download-button";
import { LOOT } from "./hoard";
import { loadImage } from "./images";
import { Vault } from "./vault";
import { VAULT_SHEETS } from "./vault-art";
import type { VaultImages } from "./vault-art";

/** Art pixels are whole: small on a phone, so the whole hall fits. */
function pixelOf(width: number) {
  if (width > 2200) {
    return 3;
  }
  return width < 900 ? 1 : 2;
}

async function loadVault() {
  const sheets = await Promise.all(
    VAULT_SHEETS.map(
      async (name) => [name, await loadImage(`lair/${name}`)] as const
    )
  );
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- One entry per name.
  return Object.fromEntries(sheets) as unknown as VaultImages;
}

/** The dragon's hoard below the academy; visitors may try to take from it. */
export function Lair() {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const note = useRef<HTMLParagraphElement>(null);
  const links = useRef<HTMLElement>(null);
  const [vault, setVault] = useState<Vault | null>(null);
  const isStill = useStaticMotion();
  useEffect(() => {
    let isActive = true;
    const load = async () => {
      const [images, coins, riches, props, ...items] = await Promise.all([
        loadVault(),
        loadImage("lair/hoard"),
        loadImage("lair/riches"),
        loadImage("props"),
        ...LOOT.map(async (name) => await loadImage(`items/${name}`)),
      ]);
      if (isActive) {
        setVault(
          new Vault(
            images,
            { coins, riches, props, items },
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
  /** Room the words take, so that nobody walks behind them. */
  const quiet = (size: number) => {
    const box = root.current?.getBoundingClientRect();
    // The boxes are wider than the words in them.
    const range = document.createRange();
    const words = [head.current?.firstElementChild, note.current].map(
      (node) => {
        range.selectNodeContents(node ?? document.body);
        return range.getBoundingClientRect();
      }
    );
    const nav = links.current?.getBoundingClientRect();
    const list = links.current?.firstElementChild?.getBoundingClientRect();
    const left = box?.left ?? 0;
    const top = box?.top ?? 0;
    return {
      textRight: (Math.max(...words.map(({ right }) => right)) - left) / size,
      textBottom: (Math.max(...words.map(({ bottom }) => bottom)) - top) / size,
      linksLeft: ((list?.left ?? 0) - left) / size,
      linksBottom: ((nav?.bottom ?? 0) - top) / size,
    };
  };
  const paint = (time: number) => {
    const node = canvas.current;
    const context = node?.getContext("2d");
    if (!node || !context || !vault) {
      return;
    }
    const size = pixelOf(innerWidth);
    const width = Math.ceil(node.clientWidth / size);
    const height = Math.ceil(node.clientHeight / size);
    if (!vault.isLaid(width, height, isStill)) {
      node.width = width;
      node.height = height;
      vault.resize(width, height, quiet(size), isStill);
    }
    vault.draw(context, time, isStill);
    if (node.dataset.thieves !== vault.acts) {
      node.dataset.thieves = vault.acts;
    }
  };
  useFrameLoop(
    (time) => {
      paint(time);
      return true;
    },
    { target: root, enabled: vault !== null }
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
    if (!node || !vault) {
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
      const hand = vault.point(...at);
      node.dataset.grab = String(hand === "grab");
      node.dataset.poke = String(hand === "poke");
    };
    const press = (event: PointerEvent) => {
      const { target } = event;
      if (target instanceof Element && target.closest("a, button") === null) {
        vault.press(...spot(event));
      }
    };
    const release = () => {
      vault.release();
    };
    const leave = () => {
      vault.leave();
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
  }, [vault]);
  return (
    <div className="lair" ref={root}>
      <canvas aria-hidden="true" ref={canvas} />
      <div className="lair-head" ref={head}>
        <h2>Start with an empty field.</h2>
        <DownloadButton />
      </div>
      <nav aria-label="Footer" ref={links}>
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
      <p ref={note}>
        This is a sample world. You build the map and the game; GameArtCraft
        draws the art. Pictures are made through your own ChatGPT account and
        shown here faster than they run. Local editing works offline.
      </p>
      {isStill ? null : (
        <p aria-hidden="true" className="lair-hint">
          Go on, throw a treasure. The dragon is only half asleep.
        </p>
      )}
    </div>
  );
}
