import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { SplitText } from "gsap/SplitText";
import { useRef, useState } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";

import { beats } from "./beats";
import { here } from "./choices";
import { PieceTag, TitleBar, ZoneName } from "./chrome";
import { DownloadButton } from "./download-button";
import { Loader } from "./loader";
import { dawn } from "./meadow-state";
import { part } from "./part";
import { useShared } from "./state";

import "./world.css";
import "./meadow.css";
// The panels' code arrives later, but their layout must already stand in the
// written page.
import "./character.css";
import "./engine.css";
import "./panels/batch.css";
import "./panels/change.css";
import "./panels/colours.css";
import "./panels/flight.css";
import "./panels/grid.css";
import "./panels/hud-kit.css";
import "./panels/jobs.css";
import "./panels/library.css";
import "./panels/plan.css";
import "./panels/turns.css";
import { inTurns, useWalk } from "./use-walk";

const panels = beats.map(({ id }) => part(id));
const overlay = part("overlay");
const ending = part("ending");
const TITLE = "Every game starts empty.";
/** Letters of the first title set up in one task. */
const HANDFUL = 6;
const handfuls = Array.from(
  { length: Math.ceil(TITLE.length / HANDFUL) },
  (_, turn) => turn * HANDFUL
);

export function World() {
  const root = useRef<HTMLElement>(null);
  const back = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);
  const { isReady, progress } = useWalk(root, back, front);
  const isStill = useStaticMotion();
  const current = useShared(here, (state) => state);
  const [isOpen, setIsOpen] = useState(false);

  // The first title drops onto the field as the loader opens.
  useGSAP(
    (context) => {
      if (!isOpen || isStill) {
        return null;
      }
      // Hidden until every letter waits above the screen.
      gsap.set(".opening h1", { opacity: 0 });
      let letters: Element[] = [];
      const drop = (first: number) => {
        gsap.from(letters.slice(first, first + HANDFUL), {
          y: -innerHeight * 0.6,
          rotation: () => gsap.utils.random(-24, 24),
          duration: 0.85,
          ease: "bounce.out",
          stagger: 0.032,
          delay: 0.25 + first * 0.032,
        });
      };
      const steps = [
        () => {
          gsap.from(".opening-text > *", {
            y: 60,
            opacity: 0,
            duration: 0.5,
            ease: "power3.out",
            stagger: 0.1,
            delay: 1,
          });
        },
        () => {
          const { chars } = SplitText.create(".opening h1", {
            type: "words,chars",
          });
          letters = gsap.utils.shuffle(chars);
        },
        ...handfuls.map((first) => () => {
          drop(first);
        }),
        () => {
          gsap.set(".opening h1", { opacity: 1 });
        },
      ];
      return inTurns(steps, (step) => {
        context.add(step);
      });
    },
    { dependencies: [isOpen, isStill], scope: root }
  );

  return (
    <div className="world">
      <Loader
        onOpen={() => {
          setIsOpen(true);
          dawn.setState(() => true);
        }}
        progress={progress}
      />
      <TitleBar />
      <main className="walk" data-ready={isReady} ref={root}>
        <div aria-hidden="true" className="map map-back">
          <canvas ref={back} />
        </div>
        <div aria-hidden="true" className="map map-front">
          <canvas ref={front} />
        </div>
        <section className="opening">
          <div className="opening-title">
            <h1>{TITLE}</h1>
          </div>
          <div className="opening-text">
            <p>
              GameArtCraft turns pictures made with ChatGPT into game-ready 2D
              art: clean pixels, one palette, real animation, files your engine
              opens. Walk through a wizard academy while it is being drawn.
            </p>
            <DownloadButton />
          </div>
        </section>
        {beats.map(({ id, side, title, body, brief }, index) => (
          <section
            aria-labelledby={`${id}-title`}
            className={current === id ? "beat is-here" : "beat"}
            data-side={side}
            id={id}
            key={id}
          >
            <div className="beat-title">
              <h2 id={`${id}-title`}>{title}</h2>
            </div>
            <div className="beat-text">
              <div className="panel">
                {id === "plan" ? null : (
                  <p className="panel-note" data-brief={brief}>
                    <span>{body}</span>
                    {brief === undefined ? null : <span>{brief}</span>}
                  </p>
                )}
                {panels[index]}
              </div>
            </div>
          </section>
        ))}
        <i aria-hidden="true" className="nightfall" />
        <PieceTag />
        <ZoneName />
      </main>
      {overlay}
      {ending}
    </div>
  );
}
