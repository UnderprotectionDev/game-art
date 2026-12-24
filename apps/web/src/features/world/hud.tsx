import { Check } from "lucide-react";
import { useEffect, useRef } from "react";
import type { RefObject } from "react";

import {
  useFrameLoop,
  useStaticMotion,
} from "@/features/product/ui/motion/motion-control";

import {
  casts,
  change,
  cue,
  drink,
  here,
  mapTarget,
  lit,
  manaAt,
  play,
  reached,
  travel,
} from "./choices";
import { Chrome } from "./frame";
import { Inventory } from "./inventory";
import { needs, orderOf } from "./panels/plan";
import { useShared } from "./state";

/** Every part of the kit, with its size in art pixels. */
export const parts = [
  { id: "map", name: "Map frame", size: "112 × 112" },
  { id: "unit", name: "Hero frame", size: "173 × 59" },
  { id: "tracker", name: "Quest list", size: "9-slice" },
  { id: "bag", name: "Inventory", size: "9-slice" },
  { id: "life", name: "Life orb", size: "76 × 76" },
  { id: "bar", name: "Action bar", size: "3-slice" },
  { id: "slots", name: "Skill slots", size: "36 × 36" },
  { id: "mana", name: "Mana orb", size: "76 × 76" },
] as const;

export const spells = [
  { name: "Thunderclap", icon: "thunder" },
  { name: "Briar maw", icon: "briar" },
  { name: "Tidal surge", icon: "tide" },
  { name: "Soul reaper", icon: "reaper" },
] as const;

const LIQUIDS = {
  life: ["#ffb3a0", "#ff5f4d", "#d62d35", "#8d1730"],
  mana: ["#c4f1ff", "#4fc0ff", "#2673e0", "#1c3796"],
} as const;
const MIDDLE = 38;
const RADIUS = 26;

/** Liquid with a rolling surface and rising bubbles, behind the glass. */
function pour(
  context: CanvasRenderingContext2D,
  colours: readonly string[],
  level: number,
  time: number
) {
  context.clearRect(0, 0, MIDDLE * 2, MIDDLE * 2);
  for (let x = -RADIUS; x <= RADIUS; x += 1) {
    const half = Math.round(Math.sqrt(RADIUS ** 2 - x ** 2));
    const wave = Math.sin(time / 340 + x / 6) * 1.5 + Math.sin(time / 210 - x);
    const surface = Math.round(RADIUS - level * RADIUS * 2 + wave * 0.7);
    const top = Math.max(-half, surface);
    context.fillStyle = "#0e0d1c";
    context.fillRect(MIDDLE + x, MIDDLE - half, 1, half * 2);
    for (const [index, colour] of colours.entries()) {
      const from = index === 0 ? top : Math.max(top + 2, -34 + index * 17);
      if (from < half) {
        context.fillStyle = colour;
        context.fillRect(MIDDLE + x, MIDDLE + from, 1, half - from);
      }
    }
  }
  context.fillStyle = colours[0] ?? "";
  for (let index = 0; index < 5; index += 1) {
    const rise = (time / (38 + index * 9) + index * 13) % (RADIUS * 2);
    const y = RADIUS - rise;
    const x = Math.round(Math.sin(index * 2.4 + time / 700) * 14);
    if (y > RADIUS - level * RADIUS * 2 + 5 && Math.hypot(x, y) < RADIUS - 3) {
      context.fillRect(MIDDLE + x, MIDDLE + Math.round(y), 2, 2);
    }
  }
}

function Orb({
  canvas,
  part,
}: {
  canvas: RefObject<HTMLCanvasElement | null>;
  part: "life" | "mana";
}) {
  return (
    <span aria-hidden="true" className={`orb orb-${part}`} data-part={part}>
      <canvas height={76} ref={canvas} width={76} />
      <img
        alt=""
        height={152}
        src="/art/world/hud/orb-gloss.webp"
        width={152}
      />
      <Chrome part="orb" />
    </span>
  );
}

interface SlotProps {
  icon: string;
  name: string;
  label?: string;
  since?: number | undefined;
  isOn?: boolean;
  onPress: () => void;
}

function Slot({ icon, name, label, since = 0, isOn, onPress }: SlotProps) {
  const isStill = useStaticMotion();
  return (
    <li data-icon={icon} data-key={label}>
      <button
        aria-label={name}
        aria-pressed={isOn}
        onClick={onPress}
        type="button"
      >
        <Chrome part={isOn === true ? "slot-on" : "slot"} />
        <img
          alt=""
          height={56}
          src={`/art/world/hud/icon-${icon}.webp`}
          width={56}
        />
        {since > 0 && !isStill ? (
          <span className="cooling" key={since} />
        ) : null}
      </button>
      <span aria-hidden="true" className="slot-name">
        {name}
      </span>
    </li>
  );
}

function press(act: number | "owl") {
  if (act !== "owl") {
    change({ spell: act, spellFrame: null });
  }
  cue.setState(({ id }) => ({ id: id + 1, act }));
}

/** Number keys work while the bar is mounted; Escape ends it. */
function useKeys() {
  const isArmed = useRef(true);
  useEffect(() => {
    const listen = (event: KeyboardEvent) => {
      const { target, key } = event;
      const isTyping =
        target instanceof Element &&
        target.closest("input, textarea, [role=slider], [role=dialog]") !==
          null;
      if (key === "Escape") {
        isArmed.current = false;
      }
      const hasModifier = event.metaKey || event.ctrlKey || event.altKey;
      const spell = ["1", "2", "3", "4"].indexOf(key);
      if (isArmed.current && !isTyping && !hasModifier && spell !== -1) {
        press(spell);
      }
    };
    window.addEventListener("keydown", listen);
    return () => {
      window.removeEventListener("keydown", listen);
    };
  }, []);
  return () => {
    isArmed.current = true;
  };
}

/** Name of the spell on its way, above the bar. */
function CastBar() {
  const since = useShared(casts, (state) => state);
  const last = Math.max(...since.slice(0, spells.length));
  const spell = spells.at(since.indexOf(last));
  if (last <= 0 || !spell) {
    return null;
  }
  return (
    <p aria-hidden="true" className="cast-bar" key={last}>
      <i />
      <Chrome part="cast" />
      <span>{spell.name}</span>
    </p>
  );
}

/** What is left of the HUD on the open road: the bag, under the map. */
export function Satchel() {
  const isOpen = useShared(play, (state) => state.bag) ?? false;
  return (
    <section aria-label="Road bag" className="satchel">
      <ul aria-label="Satchel" className="tray-slots">
        <Slot
          icon="bag"
          isOn={isOpen}
          name="Inventory"
          onPress={() => {
            change({ bag: !isOpen });
          }}
        />
      </ul>
      {isOpen ? <Inventory /> : null}
    </section>
  );
}

/** The action bar with its two orbs, while there is magic to cast. */
export function Dock() {
  const root = useRef<HTMLElement>(null);
  const life = useRef<HTMLCanvasElement>(null);
  const mana = useRef<HTMLCanvasElement>(null);
  const isStill = useStaticMotion();
  const spell = useShared(play, (state) => state.spell);
  const since = useShared(casts, (state) => state);
  const road = useShared(travel, (state) => Math.round(state * 20) / 20);
  const isAtHud = useShared(here, (state) => state === "hud");
  const isOpen = useShared(play, (state) => state.bag) ?? isAtHud;
  const born = useRef(0);
  const arm = useKeys();
  const paint = (time: number) => {
    if (born.current === 0) {
      born.current = time;
    }
    // Both vessels fill up as the bar arrives.
    const filled = isStill ? 1 : Math.min(1, (time - born.current - 500) / 900);
    const level = Math.max(0, filled) * (manaAt(performance.now()) / 100);
    const lifeContext = life.current?.getContext("2d");
    const manaContext = mana.current?.getContext("2d");
    if (lifeContext && manaContext) {
      pour(lifeContext, LIQUIDS.life, Math.max(0, filled) * 0.86, time);
      pour(manaContext, LIQUIDS.mana, level * 0.92, time + 900);
    }
    root.current
      ?.closest<HTMLElement>(".overlay")
      ?.style.setProperty("--mana", level.toFixed(3));
  };
  useFrameLoop(
    (time) => {
      paint(time);
      return true;
    },
    { target: root }
  );
  useEffect(() => {
    if (isStill) {
      paint(1000);
    }
  });
  return (
    <section
      aria-label="Game interface"
      className="dock"
      onClickCapture={arm}
      ref={root}
    >
      {isOpen ? <Inventory /> : null}
      <CastBar />
      <Orb canvas={life} part="life" />
      <div className="tray" data-part="bar">
        <Chrome part="bar" />
        <i
          aria-hidden="true"
          className="road-bar"
          style={{ scale: `${road / 15} 1` }}
        />
        <ul aria-label="Action bar" data-part="slots">
          {spells.map(({ name, icon }, index) => (
            <Slot
              icon={icon}
              isOn={spell === index}
              key={icon}
              label={`${index + 1}`}
              name={name}
              onPress={() => {
                press(index);
              }}
              since={since[index]}
            />
          ))}
          <Slot
            icon="potion"
            name="Mana potion"
            onPress={() => {
              drink(performance.now());
            }}
            since={since[4]}
          />
          <Slot
            icon="owl"
            name="Call the owl"
            onPress={() => {
              press("owl");
            }}
          />
          <Slot
            icon="map"
            name="World map"
            onPress={() => {
              mapTarget.setState(() => true);
            }}
          />
          <Slot
            icon="bag"
            isOn={isOpen}
            name="Inventory"
            onPress={() => {
              change({ bag: !isOpen });
            }}
          />
        </ul>
      </div>
      <Orb canvas={mana} part="mana" />
    </section>
  );
}

export function UnitFrame() {
  const level = useShared(reached, (state) => state + 1);
  return (
    <div aria-hidden="true" className="unit" data-part="unit">
      <img
        alt=""
        className="unit-face"
        height={96}
        src="/art/world/portrait.webp"
        width={96}
      />
      <i className="unit-life" />
      <i className="unit-mana" />
      <Chrome part="unit" />
      <span>Old wizard</span>
      <strong>86 / 100</strong>
      <b>{level}</b>
    </div>
  );
}

/** The project's own asset list, worn as a quest list. */
export function Tracker() {
  const furthest = useShared(reached, (state) => state);
  return (
    <div aria-hidden="true" className="tracker" data-part="tracker">
      <Chrome part="window" />
      <h3>Asset list</h3>
      <ul>
        {needs.slice(-4).map(({ art, stop }) => {
          const isDone = orderOf(stop) < furthest;
          return (
            <li data-done={isDone} key={stop}>
              <i>{isDone ? <Check size={12} strokeWidth={4} /> : null}</i>
              {art}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Marks the parts of the HUD that the list points at. */
export function point(id: string | null) {
  lit.setState(() => id);
  for (const part of document.querySelectorAll<HTMLElement>("[data-part]")) {
    part.toggleAttribute("data-lit", part.dataset.part === id);
  }
}
