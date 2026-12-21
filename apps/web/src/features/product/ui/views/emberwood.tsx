import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { Download, ArrowRight, Moon, Sun } from "lucide-react";
import { useRef, useState } from "react";

import { useStaticMotion } from "../motion/motion-control";
import { collections, emberwood, catalogue } from "./collections";
import { PixelStudy } from "./pixel-study";

import "./emberwood.css";

type Sprite = (typeof emberwood)[number];
const layers = ["Hero", "Tree", "Building", "Prop"];
function SpriteCell({ index }: { index: number }) {
  return (
    <span
      className="wood-cell"
      aria-hidden="true"
      style={{
        backgroundPosition: `${((index % 4) * 100) / 3}% ${(Math.floor(index / 4) * 100) / 3}%`,
      }}
    />
  );
}
export function useEmberwood() {
  const [night, setNight] = useState(false);
  const [active, setActive] = useState(0);
  const [picks, setPicks] = useState([0, 6, 9, 13]);
  function choose(index: number) {
    const layer = Math.floor(index / 4);
    setActive(layer);
    setPicks((previous) =>
      previous.map((pick, n) => (n === layer ? index : pick))
    );
  }
  function insertCartridge(sprite: Sprite) {
    const index = emberwood.findIndex((asset) => asset.path === sprite.path);
    if (index !== -1) {
      choose(index);
    }
  }
  return { night, setNight, active, setActive, picks, choose, insertCartridge };
}

export function NightSwitch({
  world,
}: {
  world: ReturnType<typeof useEmberwood>;
}) {
  return (
    <fieldset
      className="night-switch"
      aria-label="Time of day"
      data-night={world.night}
    >
      <button
        type="button"
        aria-pressed={!world.night}
        onClick={() => {
          world.setNight(false);
        }}
      >
        <Sun size={16} /> Day
      </button>
      <button
        type="button"
        aria-pressed={world.night}
        onClick={() => {
          world.setNight(true);
        }}
      >
        <Moon size={16} /> Night
      </button>
    </fieldset>
  );
}

export function Emberwood({
  world,
  open,
}: {
  world: ReturnType<typeof useEmberwood>;
  open: (asset: Sprite) => void;
}) {
  const scene = useRef<HTMLDivElement>(null);
  const still = useStaticMotion();
  const { active, setActive, picks, choose } = world;
  const [trail, setTrail] = useState<number[]>([]);
  const route = [1, 3, 2];
  const target = route[trail.length];
  const destination = trail.at(-1) ?? 0;
  const current = emberwood[picks[active]];
  useGSAP(
    () => {
      if (still) {
        return;
      }
      const stage = scene.current;
      if (!stage) {
        return;
      }
      gsap.to(".forest-front", {
        xPercent: -3,
        ease: "none",
        scrollTrigger: {
          trigger: stage,
          start: "top bottom",
          end: "bottom top",
          scrub: true,
        },
      });
      gsap.from(stage, {
        clipPath: () => {
          const label = document
            .querySelector(".cartridge:has(:checked) figure")
            ?.getBoundingClientRect();
          const center = label
            ? ((label.left + label.width / 2) / window.innerWidth) * 100
            : 50;
          return `inset(15% ${Math.max(0, 88 - center)}% 15% ${Math.max(0, center - 12)}% round 22px)`;
        },
        ease: "power2.out",
        scrollTrigger: {
          trigger: stage,
          invalidateOnRefresh: true,
          start: "top bottom",
          end: "top 42%",
          scrub: true,
        },
      });
      gsap.from(".wood-piece", {
        scrollTrigger: {
          trigger: scene.current,
          start: "top 74%",
          end: "center 55%",
          scrub: 0.35,
        },
        opacity: 0,
        yPercent: (i) => (i % 2 === 0 ? 65 : -80),
        rotation: (i) => (i % 2 === 0 ? -12 : 14),
        scale: 0.5,
        stagger: 0.12,
        ease: "back.out(1.4)",
      });
    },
    { scope: scene, dependencies: [still], revertOnUpdate: true }
  );
  return (
    <div className="emberwood">
      <div className="wood-stage" ref={scene} data-stop={destination}>
        <div className="forest-front" aria-hidden="true" />
        <div className="wood-sparks" aria-hidden="true">
          {Array.from({ length: 12 }, (_, i) => (
            <i
              key={i}
              style={{
                left: `${7 + i * 7.7}%`,
                bottom: `${21 + ((i * 13) % 30)}%`,
                animationDelay: `${-i * 0.73}s`,
              }}
            />
          ))}
        </div>
        <div className="night-sky" aria-hidden="true" />
        <NightSwitch world={world} />
        <div className="wood-heading">
          <small>02 / Build a scene</small>
          <h2>Emberwood</h2>
          <div className="trail-task" aria-live="polite">
            {target === undefined ? (
              <>
                <a href="#generate">Trail complete · Explore tools ↓</a>
                <button
                  type="button"
                  onClick={() => {
                    setTrail([]);
                  }}
                >
                  Replay
                </button>
              </>
            ) : (
              <>
                <span>{trail.length} / 3</span> Find the{" "}
                {emberwood[picks[target]].name}
              </>
            )}
          </div>
        </div>
        <div className="wood-piece wood-far">
          <SpriteCell index={5} />
        </div>
        <div className="wood-piece wood-edge">
          <SpriteCell index={4} />
        </div>
        {[1, 2, 3, 0].map((layer) => (
          <button
            key={layer}
            className="wood-piece"
            data-layer={layer}

            data-target={layer === target}
            data-fire={picks[layer] === 13}
            type="button"
            aria-label={`Choose ${layers[layer]}: ${emberwood[picks[layer]].name}`}
            onClick={() => {
              setActive(layer);
              if (layer === target) {
                setTrail([...trail, layer]);
              }
            }}
          >
            {layer === target && (
              <span aria-hidden="true" className="trail-marker">
                !
              </span>
            )}
            {layer === 0 && (
              <span className="player-name" aria-hidden="true">
                {emberwood[picks[0]].name}
              </span>
            )}
            <SpriteCell key={picks[layer]} index={picks[layer]} />
          </button>
        ))}
      </div>
      <div className="wood-deck">
        <div className="wood-index">
          <small>Scene layers</small>
          <fieldset className="wood-layers" aria-label="Scene layers">
            {layers.map((name, i) => (
              <button
                key={name}
                type="button"
                aria-pressed={active === i}
                onClick={() => {
                  setActive(i);
                }}
              >
                {name}
              </button>
            ))}
          </fieldset>
        </div>
        <PixelStudy
          key={current.path}
          name={current.name}
          index={picks[active]}
        />
        <div className="wood-inspector">
          <h3>{current.name}</h3>
          <fieldset className="wood-options" aria-label={layers[active]}>
            {picks.map((_, i) => {
              const index = active * 4 + i;
              const asset = emberwood[index];
              return (
                <button
                  key={asset.path}
                  type="button"
                  aria-label={asset.name}
                  aria-pressed={picks[active] === index}
                  onClick={() => {
                    choose(index);
                  }}
                >
                  <SpriteCell index={index} />
                  <span>{asset.name}</span>
                </button>
              );
            })}
          </fieldset>
          <button
            className="wood-edit"
            type="button"
            onClick={() => {
              open(current);
            }}
          >
            Edit {current.name} <ArrowRight size={16} />
          </button>
        </div>
      </div>
      <div className="wood-files">
        <select
          aria-label="Open sample in editor"
          value=""
          onChange={(event) => {
            const asset = catalogue.find(
              (item) => item.path === event.target.value
            );
            if (asset) {
              open(asset);
            }
          }}
        >
          <option value="" disabled>
            More samples
          </option>
          {Object.entries(collections).map(([group, items]) => (
            <optgroup key={group} label={group}>
              {items.map((item) => (
                <option value={item.path} key={item.path}>
                  {item.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <a href="/art/emberwood/atlas.png" download="Emberwood-64.png">
          <Download size={16} /> Sprite sheet · 64 × 64
        </a>
        <a href="/art/emberwood/emberwood.zip" download="Emberwood.zip">
          Game pack ↓ ZIP
        </a>
      </div>
    </div>
  );
}
