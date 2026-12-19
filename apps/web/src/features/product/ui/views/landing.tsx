import { buttonVariants } from "@gameartcraft/ui/components/button-variants";
import { useGSAP } from "@gsap/react";
import { ClientOnly } from "@tanstack/react-router";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ChevronDown,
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
import { useStaticMotion } from "../motion/motion-control";
import { assets, collections } from "./collections";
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
import { connectCartridges } from "./sprite-flight";
import { SpriteStudio } from "./sprite-studio";
import { useNearViewport } from "./use-near-viewport";
import { DownloadLink, Variation, Panorama, Library } from "./workshop";

import "./landing.css";
import "./workshop-stage.css";
import "./landing-motion.css";

gsap.registerPlugin(useGSAP, ScrollTrigger);
const PixelTrail = lazy(async () => await import("../components/PixelTrail"));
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
function CursorPixels() {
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
      <PixelTrail
        gridSize={215}
        trailSize={0.01}
        maxAge={145}
        interpolate={0.34}
        color="#ff7b38"
        trailColor="#ffa447"
        gap={0.15}
        decay="shrink"
        shine={0.15}
        glow={0}
        gooeyFilter={false}
        dpr={1}
      />
    </div>
  );
}

function inkName(swatch: { label: string }) {
  return <strong aria-live="polite">{swatch.label}</strong>;
}

function ColourLab() {
  const [tone, setTone] = useState("ruby");
  const [shape, setShape] = useState(3);
  const section = useRef<HTMLElement>(null);
  const nearby = useNearViewport(section);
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
        <ScrambleLabel as="small" text="Local colour" />
        <h2>
          Mix your
          <br />
          own magic.
        </h2>
        <p>Choose a bottle. Press a colour on the base to change the liquid.</p>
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
const modes = [
  {
    title: "Text to image",
    icon: "grove/23",
    phrase: ["A world in", "one line."],
    copy: "Pick a detail on the island to see its sprite and the words behind it.",
    href: "#top",
    action: "Try a prompt",
  },
  {
    title: "PNG reference",
    icon: "orbit/30",
    phrase: ["One little", "lens."],
    copy: "Start with one PNG. Ask for a leap, a nap or a sprint. Look for the same brass joints and twin red antennae in every pose.",
    href: "#pose",
    action: "Compare angles",
  },
  {
    title: "AI Edit",
    icon: "transit/17",
    phrase: ["Make it", "airborne."],
    copy: "Keep the walnut hull and brass portholes. Swap the sails for a balloon, butterfly wings or a midnight sky.",
    href: "#edit",
    action: "Review a change",
  },
  {
    title: "Project style",
    icon: "pantry/45",
    phrase: ["Keep the", "family look."],
    copy: "Switch collections. Each set shares a scale, outline and light direction so the pieces read together at 32 × 32.",
    href: "#library",
    action: "Explore the sets",
  },
  {
    title: "Offline tools",
    icon: "potions/01",
    phrase: ["Lose the sky.", "Keep the glass."],
    copy: "Drag the seam to check the silhouette on transparency. In the editor, clean up stray pixels and export a PNG offline.",
    href: "#zoom",
    action: "Open the editor",
  },
  {
    title: "Background jobs",
    icon: "lights/01",
    phrase: ["Light up", "the night."],
    copy: "If one lantern goes dark, retry just that slot. The other three keep glowing while you work.",
    href: "#jobs",
    action: "",
  },
];

const studioSets = [
  { label: "Bakery", items: collections.Kitchen.slice(40, 49) },
  { label: "Woodland", items: collections.Forest.slice(0, 9) },
  { label: "Orbit", items: collections.Space.slice(0, 9) },
];
const scenes = [
  ["Island", "Cottage", "Maple", "Waterfall"],
  ["Reference", "Leap", "Sleep", "Run"],
  ["Original", "Balloon", "Wings", "Moonlight"],
  studioSets.map((set) => set.label),
];
const samplePrompts = [
  [
    "A floating island with a mossy cottage, a red maple and a waterfall.",
    "A tiny woodland cottage with a steep moss roof and warm windows. 32 × 32 pixel art.",
    "A single autumn maple with a fiery orange crown. 32 × 32 pixel art.",
    "A grassy rock floating in midair, with a narrow waterfall spilling over the edge.",
  ],
  [
    "An ivory camera robot with a brass lens, red antennae and two short legs.",
    "Keep the same lens and antennae. Show the robot leaping with both feet off the ground.",
    "Fold the legs away and close the lens cap. Keep the antennae upright.",
    "Show the robot running to the right, in profile, with one foot stretched forward.",
  ],
  [
    "A carved walnut sailing ship with ivory sails and round brass portholes.",
    "Replace the sails with a red and cream balloon. Keep the wooden hull.",
    "Give the ship two luminous butterfly wings in place of its sails.",
    "Paint the sails midnight blue with gold stars and crescent moons.",
  ],
  [
    "Nine bakery treats in warm pixel art. Use dark outlines and light from the upper left.",
    "Nine woodland buildings and props. Use the same pixel scale and warm highlights.",
    "Nine spacecraft and orbital tools. Keep each silhouette readable at 32 × 32.",
  ],
];
const forestParts = [1, 23, 20];

function ModeArtwork({ index }: { index: number }) {
  const [pick, setPick] = useState(index === 2 ? 1 : 0);
  const [edge, setEdge] = useState(48);
  const choices = scenes[index];
  const still = useStaticMotion();
  function source(n: number) {
    if (index === 0) {
      return n === 0
        ? "/art/island.webp"
        : `/art/grove/${forestParts[n - 1]}.png`;
    }
    return `/art/showcase/${index === 1 ? "bot" : "fleet"}-${n}.webp`;
  }
  function artwork() {
    if (index === 3) {
      return (
        <div className="sample-set">
          {studioSets[pick].items.map(({ name, path }) => (
            <img key={path} alt={name} src={`/art/${path}.png`} />
          ))}
        </div>
      );
    }
    if (index === 0 && pick > 0) {
      return (
        <BlockResolve
          image={source(pick)}
          alt={choices[pick]}
          playing={!still}
          showProgress={false}
          duration={0.55}
          steps={16}
        />
      );
    }
    if (index === 2) {
      return (
        <div className="air-parade">
          {[-1, 0, 1].map((offset) => {
            const n = (pick + offset + choices.length) % choices.length;
            if (!offset) {
              return <img key={n} src={source(n)} alt={choices[n]} />;
            }
            return (
              <button
                key={n}
                type="button"
                aria-label={`Preview ${choices[n]}`}
                onClick={() => {
                  setPick(n);
                }}
              >
                <img src={source(n)} alt="" />
              </button>
            );
          })}
        </div>
      );
    }
    if (index === 1) {
      return (
        <div
          className="viewfinder"
          data-rest={pick === 0}
          onPointerMove={(event) => {
            if (still || pick !== 0) {
              return;
            }
            const node = event.currentTarget;
            const box = node.getBoundingClientRect();
            node.style.setProperty(
              "--eye-x",
              `${((event.clientX - box.left) / box.width - 0.5) * 60}%`
            );
            node.style.setProperty(
              "--eye-y",
              `${((event.clientY - box.top) / box.height - 0.5) * 60}%`
            );
          }}
        >
          <img src={source(pick)} alt={`Camera robot · ${choices[pick]}`} />
          <i aria-hidden="true" className="lens-flare" />
          <span aria-hidden="true">0{pick + 1} / 04</span>
        </div>
      );
    }
    return (
      <>
        {pick === 0 ? (
          <img
            src={source(pick)}
            srcSet="/art/island-700.webp 700w, /art/island.webp 1060w"
            sizes="(max-width: 700px) 80vw, 800px"
            alt={choices[pick]}
            loading="lazy"
          />
        ) : (
          <img src={source(pick)} alt={choices[pick]} loading="lazy" />
        )}
        {forestParts.map((part, i) => (
          <button
            key={part}
            type="button"
            className="map-point"
            aria-label={`Inspect ${choices[i + 1]}`}
            onClick={() => {
              setPick(i + 1);
            }}
          >
            <span>+</span>
          </button>
        ))}
      </>
    );
  }
  return (
    <div className="mode-scene" data-example={index}>
      {index === 4 ? (
        <div className="cut-glass">
          <div style={{ width: `${edge}%` }} />
          <img
            src="/art/ruby.webp"
            alt="Ruby potion on sky and transparent backgrounds"
          />
          <span style={{ left: `${edge}%` }} aria-hidden="true">
            ↔
          </span>
          <input
            aria-label="Transparency comparison"
            type="range"
            value={edge}
            min={0}
            max={100}
            onChange={(event) => {
              setEdge(event.currentTarget.valueAsNumber);
            }}
          />
        </div>
      ) : (
        <>
          <div key={pick} className="exhibit">
            {artwork()}
          </div>
          <fieldset
            className="scene-choices"
            aria-label={`${modes[index].title} samples`}
          >
            {choices.map((label, n) => (
              <button
                type="button"
                key={label}
                aria-pressed={n === pick}
                onClick={() => {
                  setPick(n);
                }}
              >
                {index !== 3 && (
                  <img
                    src={
                      index === 0 && n === 0
                        ? "/art/island-700.webp"
                        : source(n)
                    }
                    alt=""
                    loading="lazy"
                  />
                )}{" "}
                {label}
              </button>
            ))}
          </fieldset>
          <div className="sample-prompt" aria-live="polite">
            <span key={pick}>“{samplePrompts[index][pick]}”</span>
          </div>
        </>
      )}
    </div>
  );
}
function GenerationGuide() {
  const [index, setIndex] = useState(0);
  const mode = modes[index];
  const still = useStaticMotion();
  const section = useRef<HTMLElement>(null);
  const nearby = useNearViewport(section);
  return (
    <section
      className="methods"
      id="generate"
      aria-label="Generation tools"
      data-still={still}
      ref={section}
      onPointerMove={(event) => {
        if (still || event.pointerType !== "mouse") {
          return;
        }
        const area = event.currentTarget.getBoundingClientRect();
        event.currentTarget.style.setProperty(
          "--float-x",
          `${((event.clientX - area.left) / area.width - 0.5) * 30}px`
        );
        event.currentTarget.style.setProperty(
          "--float-y",
          `${((event.clientY - area.top) / area.height - 0.5) * 20}px`
        );
      }}
      onPointerLeave={(event) => {
        event.currentTarget.style.removeProperty("--float-x");
        event.currentTarget.style.removeProperty("--float-y");
      }}
    >
      <div className="cloudscape" aria-hidden="true">
        <div className="horizon">
          <i />
          <i />
          <i />
        </div>
      </div>
      <fieldset
        className="feature-line"
        aria-label="Studio tools"
        data-station={index}
      >
        <span className="station-track" aria-hidden="true" />
        {modes.map((m, i) => (
          <button
            key={m.title}
            type="button"
            aria-pressed={index === i}
            aria-controls="feature-stage"
            onClick={() => {
              setIndex(i);
            }}
          >
            <img
              src={`/art/${m.icon}.png`}
              alt=""
              width={32}
              height={32}
              loading="lazy"
            />
            <span>{m.title}</span>
          </button>
        ))}
      </fieldset>
      <div id="feature-stage" key={mode.title}>
        <div className="signal-wipe" aria-hidden="true">
          {Array.from({ length: 12 }, (_, i) => (
            <i key={i} />
          ))}
        </div>
        <div className="mode-story">
          <ScrambleLabel
            as="small"
            text={`0${index + 1} / ${mode.title}`}
            duration={0.6}
          />
          <h2>
            {mode.phrase.map((line) =>
              nearby ? (
                <SplitHeadline
                  as="span"
                  by="words"
                  steps={8}
                  key={line}
                  text={line}
                />
              ) : (
                <span className="block" key={line}>
                  {line}
                </span>
              )
            )}
          </h2>
          <p>{mode.copy}</p>
          {mode.action && (
            <a className={buttonVariants()} href={mode.href}>
              {mode.action}
              <ArrowRight size={16} />
            </a>
          )}
        </div>
        {index === 5 ? (
          <div className="job-mode">
            <Suspense fallback={<output>Loading background jobs…</output>}>
              <Jobs />
            </Suspense>
          </div>
        ) : (
          <ModeArtwork index={index} />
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

      const sceneSetups = {
        ".methods": () => {
          gsap.from(".feature-line button", {
            scrollTrigger: {
              trigger: ".methods",
              start: "top 90%",
              once: true,
            },
            y: 32,
            opacity: 0,
            stagger: 0.07,
            duration: 0.55,
            ease: "back.out(1.8)",
          });
          gsap.from(".methods", {
            scrollTrigger: {
              trigger: ".methods",
              start: "top bottom",
              end: "top 48%",
              scrub: true,
            },
            clipPath: "ellipse(8% 8% at 50% 0%)",
            ease: "power2.out",
          });
          gsap.fromTo(
            ".cloudscape",
            { yPercent: -7 },
            {
              yPercent: 6,
              ease: "none",
              scrollTrigger: {
                trigger: ".methods",
                start: "top bottom",
                end: "bottom top",
                scrub: true,
              },
            }
          );
        },
        ".variations": () => {
          gsap.from(".studio-step i", {
            scrollTrigger: {
              trigger: ".variations",
              start: "top 102%",
              end: "top 59%",
              scrub: 0.25,
            },
            scaleY: 0,
            stagger: { from: "center", each: 0.035 },
            ease: "steps(5)",
          });
          gsap.from(".coast-print", {
            scrollTrigger: {
              trigger: ".variations",
              start: "top 84%",
              end: "top 32%",
              scrub: true,
            },
            rotation: 13,
            xPercent: -20,
            filter: "sepia(1) brightness(1.5)",
          });
          gsap.from(".turntable", {
            scrollTrigger: {
              trigger: ".variations",
              start: "top 85%",
              once: true,
            },
            y: 70,
            scale: 0.92,
            opacity: 0,
            duration: 0.75,
            ease: "power3.out",
          });
        },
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
        ".panorama": () => {
          gsap.from(".panorama > img", {
            clipPath: "inset(24% 38% 24% 38%)",
            ease: "steps(28)",
            scrollTrigger: {
              trigger: ".panorama",
              start: "top 75%",
              end: "center 50%",
              scrub: true,
            },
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

export function Landing() {
  const [selected, setSelected] = useState(
    assets.find((asset) => asset.path === "lights/02") ?? assets[0]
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
    <main className="landing" data-motion={!still} ref={scope} id="top">
      {!still && (
        <Suspense fallback={null}>
          <CursorPixels />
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
          <a href="#compare">Pick</a>
          <a href="#library">Gallery</a>
          <a href="#zoom">Try editor</a>
          <a href="#hd">HD art</a>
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
            Loading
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
          <img key={slots[i]} hidden alt="" src={`/art/${asset.path}.png`} />
        ))}
      </div>
      <div className="landing-content">
        <section className="masthead">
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
                <div className="horizon" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </div>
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
                    DEMO · 0{index + 1} / 0{prompts.length}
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
                      }}
                    >
                      {item.name === "Chest" && (
                        <span aria-hidden="true" className="coin-shower">
                          {i === 0 && <img alt="" src="/art/edit/03.png" />}
                        </span>
                      )}
                      <BlockResolve
                        image={`/art/${choices[i].path}.png`}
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
          <div className="monitor-bottom">
            <a href="#compare">
              Compare results <ArrowDown size={16} />
            </a>
          </div>
        </section>
        <section className="collection" id="compare">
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
                  }}
                />
                <span className="stamp">{choices[i].name}</span>
                <BlockResolve
                  image={`/art/${choices[i].path}.png`}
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
                  Prompt · 0{index + 1} / 0{prompts.length}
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
              Make game art on your Mac.
              <br />
              From a prompt to a transparent PNG.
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
              Drag through the gallery <ArrowDown size={16} />
            </a>
          </div>
        </section>
        <GenerationGuide />
        <Library onSelect={selectSprite} />
        <SpriteStudio
          hd={hd}
          setHd={setHd}
          key={selected.path}
          name={selected.name}
          path={selected.path}
        />
        <Variation />
        <ColourLab />
        <Panorama />
      </div>

      <Footer02 sprites={choices} selected={selected} />
    </main>
  );
}
