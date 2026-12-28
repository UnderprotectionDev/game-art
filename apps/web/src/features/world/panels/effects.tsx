import { Slider } from "@gameartcraft/ui/components/slider";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";

import {
  useFrameLoop,
  useStaticMotion,
} from "@/features/product/ui/motion/motion-control";

import { change, play } from "../choices";
import { spells } from "../hud";
import { loadImage } from "../images";
import type { Picture } from "../images";
import { fringed } from "../repaint";
import { spellFrame, VFX, VFX_FRAMES } from "../scene";
import { useShared } from "../state";

/** Each ground gets this much of the picture, in art pixels. */
const GROUND = 148;
const TALL = 148;
/** A frame starts above the ground it stands on. */
const LEFT = (GROUND - VFX) / 2;
const TOP = (TALL - VFX) / 2;

interface Art {
  clean: Picture;
  raw: Picture;
  ground: Picture;
}

/** The same frame over snow and over the cavern, wiped from raw to clean. */
function draw(
  context: CanvasRenderingContext2D,
  { clean, raw, ground }: Art,
  row: number,
  frame: number,
  wipe: number
) {
  context.imageSmoothingEnabled = false;
  const edge = Math.round(GROUND * wipe);
  for (const [index, from] of [2160, 4500].entries()) {
    const left = index * GROUND;
    context.save();
    context.beginPath();
    context.rect(left, 0, GROUND, TALL);
    context.clip();
    context.drawImage(ground, 24, from, GROUND, TALL, left, 0, GROUND, TALL);
    for (const [sheet, x, width] of [
      [clean, 0, edge],
      [raw, edge, GROUND - edge],
    ] as const) {
      context.save();
      context.beginPath();
      context.rect(left + x, 0, width, TALL);
      context.clip();
      context.drawImage(
        sheet,
        frame * VFX,
        row * VFX,
        VFX,
        VFX,
        left + LEFT,
        TOP,
        VFX,
        VFX
      );
      context.restore();
    }
    if (edge < GROUND) {
      context.fillStyle = "#ebebeb";
      context.fillRect(left + edge, 0, 1, TALL);
    }
    context.restore();
  }
}

function useArt() {
  const [art, setArt] = useState<Art | null>(null);
  useEffect(() => {
    let isActive = true;
    const load = async () => {
      const [clean, ground] = await Promise.all([
        loadImage("vfx"),
        loadImage("ground"),
      ]);
      if (isActive) {
        setArt({ clean, raw: fringed(clean), ground });
      }
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- The board stays empty.
    load().catch(() => null);
    return () => {
      isActive = false;
    };
  }, []);
  return art;
}

/** One small frame of the strip under the picture. */
function Frame({ art, row, frame }: { art: Art; row: number; frame: number }) {
  const canvas: RefObject<HTMLCanvasElement | null> = useRef(null);
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (context) {
      context.clearRect(0, 0, VFX, VFX);
      context.drawImage(
        art.clean,
        frame * VFX,
        row * VFX,
        VFX,
        VFX,
        0,
        0,
        VFX,
        VFX
      );
    }
  }, [art, row, frame]);
  return <canvas aria-hidden="true" height={VFX} ref={canvas} width={VFX} />;
}

export function Effects() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const strip = useRef<HTMLUListElement>(null);
  const art = useArt();
  const [wipe, setWipe] = useState(100);
  const held = useShared(play, (state) => state.spellFrame);
  const row = useShared(play, (state) => state.spell);
  const isStill = useStaticMotion();
  const paint = (frame: number) => {
    const context = canvas.current?.getContext("2d");
    if (!context || !art) {
      return;
    }
    draw(context, art, row, frame, wipe / 100);
    for (const [index, item] of [
      ...(strip.current?.children ?? []),
    ].entries()) {
      item.toggleAttribute("data-now", index === frame);
    }
  };
  useFrameLoop(
    (time) => {
      paint(spellFrame(play.state, time, false));
      return true;
    },
    { target: canvas, enabled: art !== null }
  );
  useEffect(() => {
    if (isStill) {
      paint(spellFrame(play.state, 0, true));
    }
  });
  return (
    <div className="surface effects">
      <ToggleGroup
        aria-label="Effect"
        onValueChange={([next]) => {
          const index = spells.findIndex(({ name }) => name === next);
          if (index !== -1) {
            change({
              spell: index,
              spellFrame: null,
              spellStart: performance.now(),
            });
          }
        }}
        value={[spells[row]?.name ?? ""]}
      >
        {spells.map(({ name, icon }) => (
          <ToggleGroupItem key={name} value={name}>
            <img
              alt=""
              height={28}
              src={`/art/world/hud/icon-${icon}.webp`}
              width={28}
            />
            {name}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <canvas
        aria-label="The effect over snow and over dark stone"
        className="grounds"
        height={TALL}
        ref={canvas}
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- The picture is drawn live, so it cannot be an img.
        role="img"
        width={GROUND * 2}
      />
      <ul className="strip" ref={strip}>
        {Array.from({ length: VFX_FRAMES }, (_, frame) => (
          <li key={frame}>
            <button
              aria-label={`Hold frame ${frame + 1}`}
              aria-pressed={held === frame}
              onClick={() => {
                change({ spellFrame: held === frame ? null : frame });
              }}
              type="button"
            >
              {art ? <Frame art={art} frame={frame} row={row} /> : null}
            </button>
          </li>
        ))}
      </ul>
      <div className="wipe">
        <span>Clean the edge</span>
        <Slider
          aria-label="Clean the edge"
          max={100}
          min={0}
          onValueChange={(value) => {
            const next = [value].flat().at(0) ?? 0;
            setWipe(next);
            change({ isClean: next > 50 });
          }}
          value={[wipe]}
        />
        <span className="data">{wipe}%</span>
      </div>
    </div>
  );
}
