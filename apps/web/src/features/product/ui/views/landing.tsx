import { buttonVariants } from "@gameartcraft/ui/components/button-variants";
import { useGSAP } from "@gsap/react";
import { ClientOnly } from "@tanstack/react-router";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ChevronDown,
  Download,
  Pause,
  Play,
  ArrowLeft,
  ArrowDown,
  RotateCcw,
  ArrowRight,
} from "lucide-react";
import { lazy, Suspense, useState, useRef, useSyncExternalStore } from "react";

import BlockResolve from "../components/block-resolve/block-resolve";
import { DirectionallyAwareHeader } from "../components/directionally-aware-header/directionally-aware-header";
import { MotionStopButton } from "../components/motion-stop-button/motion-stop-button";
import { ScrambleLabel } from "../components/scramble-label/scramble-label";
import { SplitHeadline } from "../components/split-headline/split-headline";
import { useFrameLoop, useStaticMotion } from "../motion/motion-control";
import type { assets } from "./collections";
import { NightSwitch, useEmberwood } from "./emberwood";
import { Footer02 } from "./footer-02";
import {
  cartridgeArt,
  compactCartridgeArt,
  compactMonitorArt,
  compactMonitorQuery,
  compactMonitorSky,
  monitorArt,
  monitorSky,
} from "./monitor-art";
import { prompts, matchSample, sampleChoices } from "./prompt-samples";
import { RobotCycle } from "./robot-cycle";
import { connectCartridges } from "./sprite-flight";
import { SpriteStudio } from "./sprite-studio";
import { useNearViewport } from "./use-near-viewport";
import { DownloadLink, Library } from "./workshop";

import "./landing.css";
import "./workshop-stage.css";
import "./landing-motion.css";
import "./reel.css";
import "./journey.css";

gsap.registerPlugin(useGSAP, ScrollTrigger);
const PixelTrail = lazy(async () => await import("./cursor-sparks"));
const Jobs = lazy(async () => await import("./jobs"));
const Intro = lazy(async () => {
  const { Intro: Boot } = await import("./intro");
  return { default: Boot };
});
const SwatchFill = lazy(async () => {
  const { SwatchFill: Fill } =
    await import("../components/swatch-fill/swatch-fill");
  return { default: Fill };
});
const slots = ["01", "02", "03", "04"];
const swatches = [
  { label: "Ruby", value: "ruby", color: "#e5395f" },
  { label: "Sapphire", value: "blue", color: "#5293fc" },
  { label: "Amethyst", value: "violet", color: "#b26bf5" },
];

const pointerQuery = "(hover:hover) and (pointer:fine)";
function watchPointer(update: () => void) {
  const media = window.matchMedia(pointerQuery);
  media.addEventListener("change", update);
  return () => {
    media.removeEventListener("change", update);
  };
}
function CursorPixels({ night }: { night: boolean }) {
  const fine = useSyncExternalStore(
    watchPointer,
    () => window.matchMedia(pointerQuery).matches,
    () => false
  );
  if (!fine) {
    return null;
  }
  return (
    <div aria-hidden="true" className="pointer-trail">
      <PixelTrail night={night} />
    </div>
  );
}

function inkName(swatch: { label: string }) {
  return <strong aria-live="polite">{swatch.label}</strong>;
}

function ColourLab({
  onSelect,
}: {
  onSelect: (asset: (typeof assets)[number]) => void;
}) {
  const [tone, setTone] = useState("ruby");
  const [shape, setShape] = useState(3);
  const section = useRef<HTMLElement>(null);
  const nearby = useNearViewport(section);
  const path = `potions/${slots[shape]}${tone === "ruby" ? "" : `-${tone}`}`;
  const name = `${swatches.find((s) => s.value === tone)?.label} ${["Drop", "Flask", "Heart", "Flight"][shape]}`;
  const specimen = (
    <>
      <img
        className="shell"
        width={1024}
        height={1024}
        src="/art/dome.webp"
        loading="lazy"
        alt=""
      />
      <div key={tone + shape} className="vial" data-shape={shape}>
        <div className="glass" aria-hidden="true">
          <img src="/art/potion-line.webp" alt="" loading="lazy" />
          <img src="/art/potion-line.webp" alt="" loading="lazy" />
        </div>
        <div aria-hidden="true" className="fizz">
          <i />
          <i />
          <i />
        </div>
      </div>
    </>
  );
  return (
    <section
      className="ink-lab"
      id="colour"
      ref={section}
      data-tone={tone}
      data-still={useStaticMotion()}
    >
      <div className="mix-copy">
        <ScrambleLabel as="small" text="05 / Potion lab · 12 recipes" />
        <h2>
          Brew your
          <br />
          own loot.
        </h2>
        <p>
          Pick a bottle, then press a colour on the machine. Take the pixel
          sprite into your game.
        </p>
        <div className="bottles">
          {slots.map((number, i) => (
            <button
              type="button"
              key={number}
              aria-pressed={shape === i}
              onClick={() => {
                setShape(i);
              }}
            >
              <img
                src={`/art/potions/${number}${tone === "ruby" ? "" : `-${tone}`}.png`}
                width={96}
                height={96}
                alt={`${tone} potion ${number}`}
                loading="lazy"
              />
            </button>
          ))}
        </div>
        <div className="recipe">
          <img
            key={path}
            width="64"
            height="64"
            alt=""
            src={`/art/${path}.png`}
          />
          <div>
            <output>{name}</output>
            <small>32 × 32 · PNG</small>
          </div>
          <a
            href="#zoom"
            onClick={() => {
              onSelect({ path, name, group: "Potions" });
            }}
          >
            Edit pixels ↗
          </a>
          <a download={`${name}.png`} href={`/art/${path}.png`}>
            Save PNG ↓
          </a>
        </div>
      </div>
      <div className="specimen">
        <Suspense fallback={specimen}>
          {nearby ? (
            <SwatchFill
              className="contents"
              swatches={swatches}
              value={tone}
              onValueChange={setTone}
              legend="Potion colour"
              caption={inkName}
            >
              {specimen}
            </SwatchFill>
          ) : (
            specimen
          )}
        </Suspense>
      </div>
    </section>
  );
}
const shipEdits = [
  {
    name: "Koi courier",
    zone: "Cloudport",
    prompt: "Replace the sail with a koi balloon. Load the deck with mail.",
  },
  {
    name: "Salvage sub",
    zone: "Sunken ruins",
    prompt: "Seal the cabin in glass and add a salvage claw for deep dives.",
  },
  {
    name: "Raven scout",
    zone: "Aurora pass",
    prompt: "Give the hull raven wings and twin jets for night flights.",
  },
];
const classes = [
  { name: "Knight", gear: "Ivory armour & a broadsword" },
  { name: "Mage", gear: "Starry robes & a crystal staff" },
  { name: "Ranger", gear: "Forest leathers & a longbow" },
];
const reels = [
  {
    title: "8 Views",
    art: "turn",
    label: "8 Views",
    frames: [
      "Front",
      "Front right",
      "Right",
      "Back right",
      "Back",
      "Back left",
      "Left",
      "Front left",
    ],
    caption: "Character turnaround study · 45° between views.",
    duration: 1050,
  },
  {
    title: "Motion",
    art: "bot",
    label: "Animation",
    frames: ["Idle", "Jump", "Sleep", "Run"],
    caption: "Preview four character loops.",
    duration: 3200,
  },
  {
    title: "AI Edit",
    art: "fleet",
    label: "AI Edit",
    frames: shipEdits.map((edit) => edit.name),
    caption: "Refit a skiff for three missions.",
    duration: 3500,
  },
  {
    title: "Batch",
    art: "lantern",
    label: "Background jobs",
    frames: [],
    caption: "Retry the missing lantern.",
    duration: 8500,
  },
  {
    title: "PNG Reference",
    art: "cinder",
    label: "PNG Reference",
    frames: classes.map((role) => role.name),
    caption: "Keep the character, change the class.",
    duration: 3500,
  },
];
const shipStyles = ["Pixel Art", "HD Art"] as const;
type ShipStyle = (typeof shipStyles)[number];

function ReferenceStudy({
  frame,
  choose,
  playing,
}: {
  frame: number;
  choose: (index: number) => void;
  playing: boolean;
}) {
  const role = classes[frame];
  return (
    <div className="reference-study" data-role={role.name}>
      <div className="reference-brief">
        <small>PNG Reference</small>
        <h2>Class change.</h2>
        <p>
          Keep Cinder’s mint eyes, red scarf and gold star. Choose a new class.
        </p>
        <figure>
          <img
            src="/art/showcase/cinder-0.webp"
            alt="Cinder wearing a red scarf with a gold star"
          />
          <figcaption>cinder.png</figcaption>
        </figure>
      </div>
      <figure className="class-result" aria-live={playing ? "off" : "polite"}>
        <img
          key={role.name}
          src={`/art/showcase/cinder-${frame + 1}.webp`}
          alt={`Cinder the ${role.name}`}
        />
        <figcaption>{role.name}</figcaption>
      </figure>
      <fieldset aria-label="Choose Cinder’s class">
        {classes.map(({ name, gear }, i) => (
          <button
            aria-label={`${name} · ${gear}`}
            type="button"
            key={name}
            aria-pressed={frame === i}
            onClick={() => {
              choose(i);
            }}
          >
            <img alt="" src={`/art/showcase/cinder-${i + 1}.webp`} />
            <span>
              <strong>{name}</strong>
              <small>{gear}</small>
            </span>
          </button>
        ))}
      </fieldset>
    </div>
  );
}
function ShipEdit({
  style,
  setStyle,
  frame,
  choose,
  playing,
}: {
  style: ShipStyle;
  setStyle: (style: ShipStyle) => void;
  frame: number;
  choose: (i: number) => void;
  playing: boolean;
}) {
  const selected = shipEdits[frame];
  const pixel = style === "Pixel Art";
  function source(index: number) {
    return pixel
      ? `/art/showcase/fleet-pixel-${index}.png`
      : `/art/showcase/fleet-${index}.webp`;
  }
  const image = source(frame + 1);
  return (
    <div className="ship-edit" data-pixel={pixel} data-route={frame}>
      <div className="ship-window" aria-live={playing ? "off" : "polite"}>
        {shipEdits.map(({ zone }, i) => (
          <div
            key={zone}
            className="biome"
            aria-hidden="true"
            data-active={i === frame}
            style={{ backgroundImage: `url(/art/showcase/route-${i}.webp)` }}
          />
        ))}
        <figure className="ship-source">
          <img alt="Sun sail skiff" src={source(0)} />
          <figcaption>Original</figcaption>
        </figure>
        <svg className="flight-path" viewBox="0 0 360 110" aria-hidden="true">
          <path d="M5 74 C96 49 140 101 152 56 C163 12 106 24 138 57 S265 68 348 26" />
          <path d="M327 22 L349 25 L339 45" />
        </svg>
        <div className="ship-caption">
          <small>
            AI Edit <span aria-hidden="true">✦</span> {selected.zone}
          </small>
          <h2>{selected.name}</h2>
          <p className="ship-prompt">“{selected.prompt}”</p>
        </div>
        <fieldset className="ship-copy" aria-label="Choose an edit">
          <button
            aria-label="Previous edit"
            type="button"
            onClick={() => {
              choose(frame - 1);
            }}
          >
            <ArrowLeft size={19} />
          </button>
          <span>0{frame + 1}</span>
          <div className="ship-meter" aria-hidden="true">
            {shipEdits.map(({ name }, i) => (
              <i key={name} data-active={frame === i} />
            ))}
          </div>
          <span>0{shipEdits.length}</span>
          <button
            aria-label="Next edit"
            type="button"
            onClick={() => {
              choose(frame + 1);
            }}
          >
            <ArrowRight size={19} />
          </button>
        </fieldset>
        <img key={selected.zone} alt={selected.name} src={image} />
        <div className="ship-tools">
          <fieldset aria-label="Ship art style">
            {shipStyles.map((option) => (
              <button
                type="button"
                key={option}
                aria-pressed={style === option}
                onClick={() => {
                  choose(frame);
                  setStyle(option);
                }}
              >
                {option}
              </button>
            ))}
          </fieldset>
        </div>
      </div>
    </div>
  );
}
interface Slide {
  index: number;
  frame: number;
  paused: boolean;
}
function ArtReel({
  slide,
  change,
}: {
  slide: Slide;
  change: (value: Slide) => void;
}) {
  const [shipStyle, setShipStyle] = useState<ShipStyle>("Pixel Art");
  const { index, frame, paused } = slide;
  const reel = reels[index];
  const count = reel.frames.length;
  const storyboard = reel.art === "turn" || reel.art === "bot";
  const still = useStaticMotion();
  const playing = !still && !paused;
  const stage = useRef<HTMLDivElement>(null);
  const progress = useRef<HTMLSpanElement>(null);
  const start = useRef<number | null>(null);
  function choose(next: number) {
    change({ index, frame: (next + count) % count, paused: true });
  }
  useFrameLoop(
    (_, delta) => {
      const line = progress.current;
      if (!line) {
        return;
      }
      const time = Number(line.dataset.elapsed ?? 0) + delta;
      line.dataset.elapsed = String(time);
      line.style.transform = `scaleX(${Math.min(1, time / reel.duration)})`;
      if (time >= reel.duration) {
        const end = frame + 1 >= count;
        change({
          index: end ? (index + 1) % reels.length : index,
          frame: end ? 0 : frame + 1,
          paused: false,
        });
      }
    },
    { target: stage, enabled: playing }
  );
  return (
    <section
      id="generate"
      className="reel"
      data-still={still}
      data-art={reel.art}
      aria-label="Art reel"
      aria-roledescription="carousel"
      onPointerMove={(e) => {
        if (still || e.pointerType !== "mouse") {
          return;
        }
        const rect = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty(
          "--light",
          `${(100 * (e.clientX - rect.left)) / rect.width}% ${(100 * (e.clientY - rect.top)) / rect.height}%`
        );
      }}
    >
      <div className="reel-head">
        <div className="reel-status">
          {!still && (
            <button
              type="button"
              aria-label={playing ? "Pause slideshow" : "Play slideshow"}
              onClick={() => {
                change({ index, frame, paused: !paused });
              }}
            >
              {playing ? <Pause size={16} /> : <Play size={16} />}
            </button>
          )}
          <small>03 / Explore the tools</small>
        </div>
        <fieldset aria-label="Choose an example">
          {reels.map((r, i) => (
            <button
              key={r.art}
              type="button"
              aria-pressed={index === i}
              onClick={() => {
                change({ index: i, frame: 0, paused: true });
              }}
            >
              {r.label}
            </button>
          ))}
        </fieldset>
        <span
          className="reel-time"
          key={reel.art + frame}
          ref={progress}
          aria-hidden="true"
        />
      </div>
      <div ref={stage} className="reel-body">
        {reel.art === "cinder" && (
          <ReferenceStudy frame={frame} choose={choose} playing={playing} />
        )}
        {reel.art === "fleet" && (
          <ShipEdit
            style={shipStyle}
            setStyle={setShipStyle}
            frame={frame}
            choose={choose}
            playing={playing}
          />
        )}{" "}
        {count === 0 && (
          <div
            className="job-mode"
            onFocus={() => {
              if (playing) {
                change({ ...slide, paused: true });
              }
            }}
          >
            <Suspense fallback={<output>Loading background jobs…</output>}>
              <Jobs />
            </Suspense>
          </div>
        )}{" "}
        {storyboard && (
          <>
            <div
              className="reel-stage"
              onTouchStart={(e) => {
                start.current = e.touches[0].clientX;
              }}
              onTouchEnd={(e) => {
                if (start.current !== null) {
                  const dx = e.changedTouches[0].clientX - start.current;
                  if (Math.abs(dx) > 40) {
                    choose(frame + (dx < 0 ? 1 : -1));
                  }
                }
                start.current = null;
              }}
            >
              <h2 className="reel-title" key={reel.art}>
                {reel.title}
              </h2>
              {index === 0 && (
                <div className="turn-base" aria-hidden="true">
                  <span style={{ rotate: `${frame * 45}deg` }} />
                </div>
              )}
              <div className="reel-object" key={reel.art + frame}>
                {reel.art === "bot" ? (
                  <RobotCycle frame={frame} name={reel.frames[frame]} />
                ) : (
                  <img
                    draggable={false}
                    alt={reel.frames[frame]}
                    src={`/art/showcase/${reel.art}-${frame}.webp`}
                    loading="lazy"
                  />
                )}
              </div>
              <button
                type="button"
                aria-label="Previous frame"
                onClick={() => {
                  choose(frame - 1);
                }}
              >
                <ArrowLeft />
              </button>
              <button
                type="button"
                aria-label="Next frame"
                onClick={() => {
                  choose(frame + 1);
                }}
              >
                <ArrowRight />
              </button>
            </div>
            <div className="reel-controls">
              <div aria-live={playing ? "off" : "polite"}>
                <small>
                  {index === 0
                    ? `VIEW / ${frame * 45}°`
                    : `${reel.art === "bot" ? "LOOP" : "FRAME"} / 0${frame + 1}`}
                </small>
                <h3>{reel.frames[frame]}</h3>
              </div>
              <div className="reel-track">
                <fieldset aria-label="Frames">
                  {reel.frames.map((name, i) => (
                    <button
                      type="button"
                      aria-label={name}
                      aria-pressed={frame === i}
                      key={name}
                      onClick={() => {
                        choose(i);
                      }}
                    >
                      <img
                        alt=""
                        loading="lazy"
                        src={`/art/showcase/${reel.art}-${i}.webp`}
                      />
                    </button>
                  ))}
                </fieldset>
                <input
                  aria-label="Scrub frames"
                  type="range"
                  min="0"
                  max={count - 1}
                  value={frame}
                  aria-valuetext={reel.frames[frame]}
                  onChange={(e) => {
                    choose(e.currentTarget.valueAsNumber);
                  }}
                />
              </div>
              <p>{reel.caption}</p>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
function useLandingMotion() {
  const still = useStaticMotion();
  const scope = useRef<HTMLElement>(null);
  useGSAP(
    () => {
      const disconnect =
        !still && scope.current ? connectCartridges(scope.current) : null;
      return () => {
        disconnect?.();
      };
    },
    { scope, dependencies: [still], revertOnUpdate: true }
  );
  useGSAP(
    (context) => {
      const root = scope.current;
      if (still || !root) {
        return null;
      }

      const desktop = gsap.matchMedia();
      desktop.add("(min-width: 801px)", () => {
        gsap.to(".hero-exhibit", {
          xPercent: (i) => (i % 2 === 0 ? -85 : 85),
          yPercent: (i) => (i < 2 ? -55 : 35),
          rotation: (i) => (i % 2 === 0 ? -32 : 32),
          opacity: 0,
          ease: "power1.in",
          scrollTrigger: {
            trigger: ".masthead",
            start: "top top",
            end: "55% top",
            scrub: true,
          },
        });
      });
      const sceneSetups = {
        ".ink-lab": () => {
          gsap.from(".specimen", {
            scrollTrigger: {
              trigger: ".ink-lab",
              start: "top 90%",
              end: "center 66%",
              scrub: true,
            },
            yPercent: 18,
            rotation: -3,
            scale: 0.83,
            ease: "power2.out",
          });
        },
      };
      const pending = new Map<Element, () => void>();
      const observer = new IntersectionObserver(
        (entries) => {
          for (const { isIntersecting, target } of entries) {
            const startScene = pending.get(target);
            if (isIntersecting && startScene) {
              observer.unobserve(target);
              pending.delete(target);
              context.add(startScene);
            }
          }
        },
        { rootMargin: "320px 0px" }
      );
      for (const [selector, startScene] of Object.entries(sceneSetups)) {
        const section = root.querySelector(selector);
        if (section) {
          pending.set(section, startScene);
          observer.observe(section);
        }
      }
      return () => {
        observer.disconnect();
        desktop.revert();
        pending.clear();
      };
    },
    { scope, dependencies: [still], revertOnUpdate: true }
  );
  useGSAP(
    () => {
      const content = scope.current?.querySelector(".landing-content");
      if (still || !content) {
        return null;
      }
      const layout = new ResizeObserver(() => {
        ScrollTrigger.refresh(true);
      });
      layout.observe(content);
      return () => {
        layout.disconnect();
      };
    },
    { scope, dependencies: [still], revertOnUpdate: true }
  );
  return scope;
}

const exhibits = [
  { art: "bot", name: "8 Views", mode: 0 },
  { art: "fleet", name: "AI Edit", mode: 2 },
  { art: "lantern", name: "Background jobs", shortName: "Jobs", mode: 3 },
  { art: "cinder", name: "PNG Reference", shortName: "PNG", mode: 4 },
];

export function Landing() {
  const [preview, setPreview] = useState<(typeof exhibits)[number] | null>(
    null
  );
  const world = useEmberwood();
  const [slide, setSlide] = useState<Slide>({
    index: 0,
    frame: 0,
    paused: false,
  });
  const [selected, setSelected] = useState<(typeof assets)[number] | null>(
    null
  );
  const [hd, setHd] = useState(true);
  function selectSprite(asset: (typeof assets)[number]) {
    setHd(false);
    setSelected(asset);
  }
  const [draft, setDraft] = useState(prompts[0].prompt);
  const [submitted, setSubmitted] = useState(prompts[0].prompt);
  const [invalid, setInvalid] = useState(false);

  const [slot, setSlot] = useState(matchSample(prompts[0].prompt)?.slot ?? 0);
  const [started, setStarted] = useState(false);
  const [boot, setBoot] = useState(0);
  const [run, setRun] = useState(0);
  const still = useStaticMotion();
  const scope = useLandingMotion();
  const index = matchSample(submitted)?.index ?? 0;
  const item = prompts[index];
  const choices = sampleChoices(item, submitted);
  const choice = choices[slot];
  const editorAsset = selected ?? choice;
  function previewPath(path: string) {
    return `/art/${path}${item.name === "Heroes" ? "-large" : ""}.png`;
  }
  const display = useRef<HTMLFieldSetElement>(null);
  function revealDisplay() {
    const screen = display.current;
    if (screen && screen.getBoundingClientRect().top < 0) {
      screen.scrollIntoView({
        block: "center",
        behavior: still ? "instant" : "smooth",
      });
    }
  }
  function generate(text: string) {
    const match = matchSample(text);
    setInvalid(!match);
    if (!match) {
      return;
    }

    setSubmitted(text.trim());
    setRun(run + 1);
    setSlot(match.slot);
    world.insertCartridge(
      sampleChoices(prompts[match.index], text)[match.slot]
    );
  }
  function cycle(delta: number) {
    const next = prompts[(index + delta + prompts.length) % prompts.length];
    setDraft(next.prompt);
    generate(next.prompt);
  }
  function replay() {
    revealDisplay();
    setRun(run + 1);
  }
  return (
    <main
      className="landing"
      data-motion={!still}
      data-night={world.night}
      ref={scope}
      id="top"
    >
      {!still && (
        <Suspense fallback={null}>
          <CursorPixels night={world.night} />
        </Suspense>
      )}
      {!still && (
        <ClientOnly>
          <Suspense fallback={null}>
            <Intro
              key={boot}
              sprite={choice.path}
              replay={boot > 0}
              onReady={() => {
                setStarted(true);
                setRun(run + 1);
              }}
            />
          </Suspense>
        </ClientOnly>
      )}
      <DirectionallyAwareHeader className="bar">
        <a href="#top" className="mark" aria-label="GAC · GameArtCraft home">
          <img src="/art/logo.svg" width={42} height={42} alt="" />
          GAC
        </a>
        <nav aria-label="Sections">
          <a href="#compare">Sprites</a>
          <a href="#library">Scene</a>
          <a
            href="#generate"
            onClick={() => {
              setSlide({ index: 2, frame: 0, paused: true });
            }}
          >
            AI Edit
          </a>
          <a href="#zoom">Try editor</a>
          <a href="#colour">Potions</a>
        </nav>
        {!still && (
          <button
            className="loading-test"
            type="button"
            onClick={() => {
              setStarted(false);
              setBoot(boot + 1);
            }}
          >
            Replay startup
          </button>
        )}
        <MotionStopButton
          stopText={<span>Pause motion</span>}
          resumeText={<span>Play motion</span>}
        />
        <DownloadLink />
      </DirectionallyAwareHeader>
      <div aria-hidden="true" className="transfer">
        {choices.map((asset, i) => (
          <img key={slots[i]} hidden alt="" src={previewPath(asset.path)} />
        ))}
      </div>
      <div className="landing-content">
        <section className="masthead">
          <p className="pitch">
            Create game sprites on your Mac<span> · </span>Export transparent
            PNGs
          </p>
          <SplitHeadline
            text="GameArtCraft"
            as="h1"
            by="lines"
            steps={8}
            duration={0.52}
            delay={0.14}
          />
          <form
            className="monitor-demo"
            onSubmit={(event) => {
              event.preventDefault();
              generate(draft);
            }}
          >
            <div className="hardware">
              <picture>
                <source
                  media={compactMonitorQuery}
                  srcSet={compactMonitorArt}
                />
                <img
                  className="shell"
                  src={monitorArt}
                  fetchPriority="high"
                  alt=""
                  width={1659}
                  height={948}
                />
              </picture>
              <div
                className="lcd"
                data-started={started}
                onAnimationEnd={(event) => {
                  if (event.animationName === "signal-in") {
                    setStarted(false);
                  }
                }}
              >
                <picture className="lcd-sky">
                  <source
                    media={compactMonitorQuery}
                    srcSet={compactMonitorSky}
                  />
                  <img src={monitorSky} alt="" fetchPriority="low" />
                </picture>
                <div className="night-sky" aria-hidden="true" />
                <div className="horizon" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </div>
                {preview && (
                  <div
                    className="exhibit-screen"
                    key={preview.art}
                    aria-hidden="true"
                  >
                    <strong>{preview.name}</strong>
                    <div>
                      {slots.map((slotNumber, i) => (
                        <img
                          key={slotNumber}
                          src={`/art/showcase/${reels[preview.mode].art}-${preview.mode === 0 ? i * 2 : i}.webp`}
                          alt=""
                        />
                      ))}
                    </div>
                    <span>Open example ↗</span>
                  </div>
                )}
                <div className="hud">
                  <label className="channel">
                    <img
                      alt=""
                      width={24}
                      height={24}
                      src={`/art/${item.choices[0].path}.png`}
                    />
                    {item.name} <ChevronDown aria-hidden="true" />
                    <select
                      aria-label="Sample prompts"
                      value={index}
                      onChange={(event) => {
                        cycle(Number(event.currentTarget.value) - index);
                      }}
                    >
                      {prompts.map((sample, i) => (
                        <option key={sample.name} value={i}>
                          {sample.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <span>
                    DEMO · {index + 1} / {prompts.length}
                  </span>
                </div>
                <div className="roll" data-chests={item.name === "Chest"}>
                  {slots.map((number, i) => (
                    <a
                      key={number}
                      href="#compare"
                      aria-current={slot === i ? "true" : undefined}
                      aria-label={`Pick ${choices[i].name}`}
                      onClick={() => {
                        setSlot(i);
                        world.insertCartridge(choices[i]);
                      }}
                    >
                      {item.name === "Chest" && (
                        <span aria-hidden="true" className="coin-shower">
                          {i === 0 && <img alt="" src="/art/edit/03.png" />}
                        </span>
                      )}
                      <BlockResolve
                        image={previewPath(choices[i].path)}
                        alt={choices[i].name}
                        scale={3}
                        mode="dither"
                        playing={run > 0}
                        replayKey={run}
                        duration={0.85 + i * 0.15}
                        showProgress={false}
                        formatLabel={() => number}
                      />
                    </a>
                  ))}
                </div>
                <div className="entry">
                  <input
                    aria-label="Asset prompt"
                    enterKeyHint="go"
                    aria-describedby="sample-hint"
                    aria-invalid={invalid}
                    placeholder="Describe an asset"
                    maxLength={72}
                    value={draft}
                    onFocus={(event) => {
                      setStarted(false);
                      event.currentTarget.select();
                    }}
                    onChange={(event) => {
                      setDraft(event.target.value);
                      setInvalid(false);
                    }}
                  />
                  {!still && run > 0 && (
                    <span
                      key={run}
                      className="prompt-glint"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <span
                  id="sample-hint"
                  className={invalid ? "prompt-error" : "sr-only"}
                  aria-live="polite"
                >
                  {invalid
                    ? "Try “a violet lantern” or pick a sample."
                    : "Choose a local sample or type a prompt and press Enter."}
                </span>
              </div>
              <button
                className="pad back"
                type="button"
                title="Previous sample"
                aria-label="Previous monitor sample"
                onClick={() => {
                  cycle(-1);
                }}
              />
              <button
                className="pad forward"
                type="button"
                title="Next sample"
                aria-label="Next monitor sample"
                onClick={() => {
                  cycle(1);
                }}
              />
              <button
                className="pad fire"
                type="submit"
                title="Generate"
                aria-label="Generate on monitor"
              />
            </div>
          </form>
          <div className="exhibits">
            {exhibits.map((exhibit) => (
              <a
                key={exhibit.art}
                className={`hero-exhibit exhibit-${exhibit.art}`}
                aria-label={exhibit.name}
                href="#generate"
                onPointerEnter={(event) => {
                  if (event.pointerType === "mouse") {
                    setPreview(exhibit);
                  }
                }}
                onPointerLeave={() => {
                  setPreview(null);
                }}
                onFocus={(event) => {
                  if (event.currentTarget.matches(":focus-visible")) {
                    setPreview(exhibit);
                  }
                }}
                onBlur={() => {
                  setPreview(null);
                }}
                onClick={() => {
                  setPreview(null);
                  setSlide({ index: exhibit.mode, frame: 0, paused: true });
                }}
              >
                <img
                  alt=""
                  width="160"
                  height="160"
                  fetchPriority="low"
                  src={`/art/showcase/${exhibit.art}-0.webp`}
                />
                <span>{exhibit.shortName ?? exhibit.name} ↗</span>
              </a>
            ))}
          </div>
          <div className="monitor-bottom">
            <NightSwitch world={world} />
            <a href="#compare">
              Pick a sprite <ArrowDown size={16} />
            </a>
          </div>
        </section>
        <section className="collection" id="compare">
          <small className="chapter">01 / Choose a sprite</small>
          <h2>Pick a cartridge.</h2>
          <fieldset ref={display} className="candidates">
            <legend className="sr-only">Choose a candidate</legend>
            {slots.map((number, i) => (
              <label className="cartridge" key={number}>
                <picture className="cartridge-art">
                  <source
                    media={compactMonitorQuery}
                    srcSet={compactCartridgeArt}
                  />
                  <img
                    src={cartridgeArt}
                    alt=""
                    loading="lazy"
                    fetchPriority="low"
                  />
                </picture>
                <input
                  type="radio"
                  name="candidate"
                  aria-label={choices[i].name}
                  checked={i === slot}
                  onChange={() => {
                    setSlot(i);
                    world.insertCartridge(choices[i]);
                  }}
                />
                <span className="stamp">{choices[i].name}</span>
                <BlockResolve
                  image={previewPath(choices[i].path)}
                  alt={choices[i].name}
                  scale={4}
                  mode="dither"
                  playing={run > 0}
                  replayKey={run}
                  duration={1.15 + i * 0.16}
                  showProgress={false}
                  formatLabel={() => number}
                />
              </label>
            ))}
          </fieldset>
          <div className="prompt-panel">
            <div className="prompt-switch">
              <button
                type="button"
                aria-label="Previous sample prompt"
                onClick={() => {
                  cycle(-1);
                }}
              >
                <ArrowLeft size={17} />
              </button>
              <div className="command" aria-live="polite">
                <small>
                  Prompt · {index + 1} / {prompts.length}
                </small>
                <ScrambleLabel
                  key={run}
                  text={submitted}
                  duration={0.55}
                  replayOnHover={false}
                />
              </div>
              <button
                type="button"
                aria-label="Next sample prompt"
                onClick={() => {
                  cycle(1);
                }}
              >
                <ArrowRight size={17} />
              </button>
              <button
                type="button"
                aria-label="Replay candidates"
                title="Replay candidates"
                onClick={replay}
                disabled={still}
              >
                <RotateCcw size={16} />
              </button>
            </div>
            <div className="chosen">
              <img
                src={`/art/${choice.path}.png`}
                width={32}
                height={32}
                alt="Actual size"
              />
              <span>32 × 32</span>
              <a
                className={buttonVariants({ className: "download-button" })}
                href="#zoom"
                onClick={() => {
                  selectSprite(choice);
                }}
              >
                Inspect {choice.name} <ArrowRight size={16} />
              </a>
            </div>
          </div>
          <div className="subline">
            <p>
              {choice.name} <span>·</span>{" "}
              <a
                download={`${choice.name}.png`}
                href={`/art/${choice.path}.png`}
              >
                Save sprite ↓
              </a>
            </p>
            {!still && (
              <button
                className="boot-again"
                type="button"
                onClick={() => {
                  setStarted(false);
                  setBoot(boot + 1);
                }}
              >
                <RotateCcw size={14} /> Replay intro
              </button>
            )}
            <a href="#library">
              {choice.group === "Emberwood"
                ? `Play with ${choice.name}`
                : "Explore Emberwood"}{" "}
              <ArrowDown size={16} />
            </a>
          </div>
        </section>
        <Library onSelect={selectSprite} world={world} />
        <ArtReel slide={slide} change={setSlide} />
        <SpriteStudio
          hd={hd}
          setHd={setHd}
          key={selected?.path ?? "sample"}
          name={editorAsset.name}
          path={editorAsset.path}
        />

        <ColourLab onSelect={selectSprite} />
        <section className="sendoff" aria-label="Get GameArtCraft">
          <div>
            <small>GameArtCraft / macOS · Apple silicon</small>
            <h2>Make it yours.</h2>
            <p>
              Take your sample sprite, or download GameArtCraft to create your
              own.
            </p>
            <DownloadLink />
          </div>
          <a
            className="takeaway"
            download={`${choice.name}.png`}
            href={`/art/${choice.path}.png`}
          >
            <img src={previewPath(choice.path)} alt="" loading="lazy" />
            <span>
              Save {choice.name} <Download size={16} />
            </span>
          </a>
        </section>
      </div>

      <Footer02 />
    </main>
  );
}
