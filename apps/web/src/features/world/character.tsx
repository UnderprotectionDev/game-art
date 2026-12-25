import { useCallback, useRef, useState } from "react";

import { Attributes } from "./attributes";
import { Chrome } from "./frame";
import { levelAt, pointsLeft, talentsLeft } from "./hero";
import type { Spot } from "./hero";
import { hero, road } from "./hero-state";
import { idAt, Inventory, Picture } from "./inventory";
import { useShared } from "./state";
import { Talents } from "./talents";

const tabs = ["Inventory", "Character", "Talents"] as const;
type Tab = (typeof tabs)[number];

/** One window for all the wizard has: things, numbers and talents. */
export function CharacterWindow() {
  const root = useRef<HTMLElement>(null);
  const [tab, setTab] = useState<Tab>("Inventory");
  const [held, setHeld] = useState<Spot | null>(null);
  const state = useShared(hero, (current) => current);
  const level = useShared(road, (at) => levelAt(at, state.earned).level);
  const hold = useCallback((spot: Spot | null) => {
    setHeld(spot);
  }, []);
  const lifted = idAt(held);
  const waiting: Record<Tab, number> = {
    Inventory: 0,
    Character: pointsLeft(state, level),
    Talents: talentsLeft(state, level),
  };
  const go = (to: Tab) => {
    setTab(to);
    setHeld(null);
  };
  return (
    <section
      aria-label="Character window"
      className="hero-window"
      data-part="bag"
      onPointerMove={({ clientX, clientY }) => {
        const box = root.current?.getBoundingClientRect();
        if (box) {
          const { style } = root.current ?? {};
          style?.setProperty("--x", `${clientX - box.left}px`);
          style?.setProperty("--y", `${clientY - box.top}px`);
        }
      }}
      ref={root}
    >
      <Chrome part="window" />
      <h3>
        <Chrome part="title" />
        <span>Wizard, level {level}</span>
      </h3>
      <div
        aria-label="Character window"
        className="window-tabs"
        onKeyDown={({ key, currentTarget }) => {
          const step = { ArrowRight: 1, ArrowLeft: -1 }[key];
          const index = tabs.indexOf(tab) + (step ?? 0);
          const next = tabs.at(index % tabs.length);
          if (step !== undefined && next) {
            go(next);
            currentTarget
              .querySelectorAll<HTMLElement>("[role=tab]")
              .item(tabs.indexOf(next))
              .focus();
          }
        }}
        role="tablist"
        tabIndex={-1}
      >
        {tabs.map((name) => (
          <button
            aria-controls="hero-page"
            aria-selected={tab === name}
            id={`hero-tab-${name}`}
            key={name}
            onClick={() => {
              go(name);
            }}
            role="tab"
            tabIndex={tab === name ? 0 : -1}
            type="button"
          >
            {name}
            {waiting[name] > 0 ? (
              <b>
                <span className="sr-only">, points left: </span>
                {waiting[name]}
              </b>
            ) : null}
          </button>
        ))}
      </div>
      <div
        aria-labelledby={`hero-tab-${tab}`}
        className="window-page"
        data-tab={tab}
        id="hero-page"
        role="tabpanel"
      >
        {tab === "Inventory" ? <Inventory held={held} onHold={hold} /> : null}
        {tab === "Character" ? <Attributes /> : null}
        {tab === "Talents" ? <Talents /> : null}
      </div>
      <Chrome part="grip" />
      {lifted === null ? null : (
        <span aria-hidden="true" className="lifted">
          <Picture id={lifted} />
        </span>
      )}
    </section>
  );
}
