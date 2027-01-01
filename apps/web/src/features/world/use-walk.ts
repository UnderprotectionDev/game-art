import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { SplitText } from "gsap/SplitText";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { RefObject } from "react";

import {
  useFrameLoop,
  useStaticMotion,
} from "@/features/product/ui/motion/motion-control";

import { BEAT_LENGTH, beats, HERO_LENGTH, LAST_REST, lengthOf } from "./beats";
import type { BeatId } from "./beats";
import {
  currentLook,
  cuts,
  here,
  isLive,
  leave,
  pick,
  picked,
  play,
  reached,
  scrolled,
  shown,
  travel,
} from "./choices";
import type { Look, Shown } from "./choices";
import { dipAt, inkAt, outfitAt } from "./dips";
import { firstSign } from "./first-sign";
import type { hands } from "./hands";
import { breathe, loadImage } from "./images";
import type { HamletData } from "./meadow-hamlet";
import type { WorldData } from "./route";
import type { Scene, SceneImages, Walk } from "./scene";
import { useShared } from "./state";

gsap.registerPlugin(useGSAP, SplitText);

const DUSK: Partial<Record<BeatId, number>> = {
  jobs: 0.25,
  tiles: 0.55,
  hud: 0.5,
  effects: 0.35,
  library: 0.55,
  batch: 0.35,
};
/** Steps inside a stop were tuned for one of 180. */
const PACE = BEAT_LENGTH / 180;
const SHEETS = [
  "ground",
  "terrain",
  "crossing",
  "camp",
  "bridge",
  "props",
  "hero",
  "spell",
  "owls",
  "familiars",
  "people",
  "exhibits",
  "sleeper",
  "spill",
  "cats",
  "owlery",
  "acts",
  "critters",
  "vfx",
  "blades",
  "growth",
  "hamlet",
  "folk",
  "pencil",
] as const;

async function loadScene(onProgress: (share: number) => void) {
  let arrived = 0;
  const track = async <Value>(loading: Promise<Value>) => {
    const value = await loading;
    arrived += 1;
    onProgress(arrived / (SHEETS.length + 2));
    return value;
  };
  const [painter, { ScrollTrigger }, response, folk, ...sheets] =
    await Promise.all([
      import("./scene"),
      import("gsap/ScrollTrigger"),
      track(fetch("/art/world/world.json")),
      track(fetch("/art/world/hamlet.json")),
      ...SHEETS.map(async (name) => await track(loadImage(name))),
    ]);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The file ships with the page and is built for this shape.
  const data = (await response.json()) as WorldData;
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The same.
  const hamlet = (await folk.json()) as HamletData;
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- One image per name, in the same order.
  const images = Object.fromEntries(
    SHEETS.map((name, index) => [name, sheets[index]])
  ) as unknown as SceneImages;
  await breathe();
  const route = painter.createRoute(data.road);
  await breathe();
  const marks = data.stops.map(route.near);
  await breathe();
  const scene: Scene = new painter.Scene(data, images, route, hamlet);
  await breathe();
  gsap.registerPlugin(ScrollTrigger);
  return { data, marks, route, scene, ScrollTrigger };
}
type Loaded = Awaited<ReturnType<typeof loadScene>>;
type Hands = typeof hands;

/** Loads the stops down the road, then paints them ahead of time. */
function openRoad(scene: Scene, onOpen: (hands: Hands) => void) {
  let isActive = true;
  let timer = 0;
  const open = async () => {
    const [{ openStops }, late] = await Promise.all([
      import("./late"),
      import("./hands"),
    ]);
    if (!isActive) {
      return;
    }
    scene.open(openStops);
    cuts.setState(() => scene.cuts);
    onOpen(late.hands);
    const steps = scene.prepare();
    const prepare = () => {
      if (steps.next().done !== true) {
        timer = window.setTimeout(prepare, 12);
      }
    };
    prepare();
  };
  // Without them the road still leads past the words.
  // oxlint-disable-next-line promise/prefer-await-to-then
  open().catch(() => null);
  return () => {
    isActive = false;
    window.clearTimeout(timer);
  };
}

/** Whole number of CSS pixels per art pixel, so the art stays sharp. */
export function pixelSize() {
  return innerWidth < 700 ? 2 : Math.max(3, Math.ceil(innerWidth / 640));
}

/** Share of the window above the wizard's feet. */
function riseOf(drop: number) {
  // Short screens lift the wizard clear of the panels.
  const wideRise = innerHeight < 860 ? 0.54 + drop : 0.62;
  return innerWidth < 900 ? 0.4 + drop : wideRise;
}

const NARROW = "(width < 900px)";
/** Whether the words stand above and below the road instead of beside it. */
function useNarrow() {
  return useSyncExternalStore(
    (listen) => {
      const query = matchMedia(NARROW);
      query.addEventListener("change", listen);
      return () => {
        query.removeEventListener("change", listen);
      };
    },
    () => matchMedia(NARROW).matches,
    () => false
  );
}

function startWalk({ marks, route }: Loaded): Walk {
  const distance = marks[0] ?? 0;
  const isNarrow = innerWidth < 900;
  // A small window needs more of its width for the words.
  const wideFocus = innerWidth < 1400 ? 0.66 : 0.62;
  // The first screen starts at the top of the map. A low window starts a
  // little further down, so the words lie under the mill and the wizard.
  const missing = Math.max(0, 300 - innerHeight / pixelSize());
  const above = route.at(distance).y - (isNarrow ? 20 : missing * 0.75);
  return {
    distance,
    front: -60,
    // Beside the title, with the new world around him.
    focus: isNarrow ? 0.28 : wideFocus,
    lift: (above * pixelSize()) / innerHeight - riseOf(0),
    dusk: 0,
    hatch: 0,
    ink: 0,
    drop: 0,
    lens: 0,
    thaw: 0,
    dye: 0,
    wish: 0,
    brew: 0,
    flight: 0,
    sky: 0,
    voyage: 0,
    batch: 0,
    sheet: 0,
    kilns: 0,
    dial: 0,
    duel: 0,
    kit: 0,
    glare: 0,
  };
}

/** The long stop: up from the court, over four lands, down in the marsh. */
function fly(
  timeline: gsap.core.Timeline,
  walk: Walk,
  start: number,
  length: number,
  landing: Partial<Walk>
) {
  const down = start + length - 124;
  timeline
    .to(walk, { sky: 1, duration: 26, ease: "power1.in" }, start + 14)
    .to(walk, { voyage: 1, duration: length - 130 }, start + 30)
    .set(walk, { ...landing, flight: 0 }, start + 60)
    .to(walk, { sky: 0, duration: 26, ease: "power1.out" }, down);
}

function buildTimeline(
  loaded: Loaded,
  walk: Walk,
  onUpdate: () => void
): gsap.core.Timeline {
  const { marks, route, scene } = loaded;
  const isNarrow = innerWidth < 900;
  const timeline = gsap.timeline({ defaults: { ease: "none" }, onUpdate });
  const markAt = (index: number) => marks[index] ?? 0;
  const markOf = (id: BeatId) =>
    markAt(beats.findIndex((beat) => beat.id === id) + 1);
  scene.wakeAt = markOf("plan");
  scene.joinAt = markOf("familiar");
  scene.worksAt = markOf("batch");
  let next = HERO_LENGTH;
  for (const [index, beat] of beats.entries()) {
    const start = next;
    const length = lengthOf(beat);
    next += length;
    const distance = markAt(index + 1);
    const focus = isNarrow ? beat.narrow : beat.focus;
    // The opening screen already walks, so the first scroll moves the map.
    const lead = index === 0 ? HERO_LENGTH : 100 * PACE;
    timeline
      .to(
        walk,
        {
          distance,
          focus,
          lift: 0,
          drop: (isNarrow ? beat.drop : beat.low) ?? 0,
          duration: lead,
          ease: "power1.inOut",
        },
        start - lead
      )
      .to(
        walk,
        {
          front: route.at(distance).y + (isNarrow ? 340 : 270),
          duration: lead,
          ease: index === 0 ? "none" : "power2.in",
        },
        start - lead
      )
      .to(
        walk,
        { dusk: DUSK[beat.id] ?? 0, duration: 90 * PACE },
        start - 100 * PACE
      );
    const at = (offset: number) => start + offset * PACE;
    const during = (
      key: "lens" | "brew" | "wish" | "duel" | "glare",
      from: number
    ) => {
      timeline.set(walk, { [key]: 1 }, at(from));
      timeline.set(walk, { [key]: 0 }, at(92));
    };
    const run = (values: Partial<Walk>, from: number, span: number) => {
      timeline.to(walk, { ...values, duration: span * PACE }, at(from));
    };
    if (beat.id === "colours") {
      run({ ink: 3 }, 6, 66);
      timeline.set(walk, { ink: 0 }, at(96));
    } else if (beat.id === "familiar") {
      run({ hatch: 1 }, -14, 82);
    } else if (beat.id === "jobs") {
      run({ kilns: 1 }, -16, 84);
    } else if (beat.id === "grid") {
      during("lens", -14);
      // The rest of the glass waits for a hand; the scroll clears the rest.
      run({ thaw: 0.42 }, -4, 46);
      run({ thaw: 1 }, 68, 16);
    } else if (beat.id === "change") {
      during("brew", -14);
      timeline.set(walk, { wish: 1 }, at(52));
      timeline.set(walk, { wish: 2 }, at(74));
      run({ dye: 3 }, 2, 48);
    } else if (beat.id === "turns") {
      run({ dial: 1 }, -12, 78);
      timeline.set(walk, { dial: 0 }, at(96));
    } else if (beat.id === "flight") {
      timeline.set(walk, { flight: 1 }, at(-10));
      // The owl comes down one land further on.
      const landing = markAt(index + 2) - 96;
      const front = route.at(landing).y + 330;
      fly(timeline, walk, start, length, { distance: landing, front });
    } else if (beat.id === "hud") {
      during("duel", -6);
      timeline.set(walk, { kit: 1 }, at(42));
    } else if (beat.id === "effects") {
      run({ glare: 1 }, -30, 24);
      timeline.set(walk, { glare: 0 }, at(96));
    } else if (beat.id === "batch") {
      run({ batch: 1 }, 16, 54);
    } else if (beat.id === "export") {
      run({ sheet: 1 }, -50, 70);
    }
  }
  const total = next + LAST_REST - 100;
  timeline.set({}, {}, total);
  return timeline;
}

/** Works out the look the scroll has reached. */
function report({ dye, wish, ink, batch, kilns, dial, kit }: Walk) {
  const { state } = scrolled;
  const next: Look = {
    owl: 0,
    feather: dipAt(dye),
    outfit: outfitAt(wish),
    palette: inkAt(ink),
    approved: batch > 0.3,
    retried: kilns > 0.74,
    turned: dial > 0.82,
    kit: kit > 0,
  };
  if (JSON.stringify(state) !== JSON.stringify(next)) {
    scrolled.setState(() => next);
  }
}

/** Hands what the map drew to the panels, only when it changed. */
function publish(next: Shown, size: number) {
  const { frame, arrived, slots, zone, piece } = next;
  const { state } = shown;
  if (
    state.frame === frame &&
    state.arrived === arrived &&
    slots.every((slot, index) => slot === state.slots[index]) &&
    state.zone === zone &&
    state.piece?.name === piece?.name &&
    state.piece?.y === (piece ? piece.y * size : undefined)
  ) {
    return;
  }
  shown.setState(() => ({
    frame,
    arrived,
    slots,
    zone,
    piece: piece && { ...piece, x: piece.x * size, y: piece.y * size },
  }));
}

const ARRIVALS: Partial<Record<string, gsap.TweenVars>> = {
  pop: { scale: 0, duration: 0.45, ease: "back.out(2)", stagger: 0.35 },
  drop: {
    y: -46,
    opacity: 0,
    duration: 0.42,
    ease: "bounce.out",
    stagger: 0.06,
  },
  deal: {
    x: -90,
    rotation: -14,
    opacity: 0,
    duration: 0.5,
    ease: "back.out(1.4)",
    stagger: 0.07,
  },
  roll: { y: 130, duration: 0.55, ease: "power3.out", stagger: 0.045 },
  fill: {
    scaleY: 0,
    transformOrigin: "50% 100%",
    duration: 0.5,
    ease: "power3.out",
    stagger: 0.06,
  },
};

/** Finds the stop on the screen; past the last one it stays the last. */
function locate({ parentElement }: HTMLElement) {
  const stops = [...(parentElement?.querySelectorAll(".beat") ?? [])];
  const line = innerHeight * 0.6 + 1;
  const current = stops.findLast(
    (stop) => stop.getBoundingClientRect().top <= line
  );
  here.setState(() => current?.id ?? "");
}

/** Titles land letter by letter, like the props, and clear the way for the next. */
function animateText(
  section: HTMLElement,
  isStill: boolean,
  ScrollTrigger: Loaded["ScrollTrigger"]
) {
  const go = () => {
    leave(section.id);
    locate(section);
  };
  const come = () => {
    locate(section);
  };
  // A jump can pass a stop without ever being inside it, so every edge counts.
  ScrollTrigger.create({
    trigger: section,
    start: "top 60%",
    end: "bottom 60%",
    onEnter: come,
    onEnterBack: come,
    onLeave: go,
    onLeaveBack: go,
  });
  // The last stop stays on screen until the footer.
  if (section.nextElementSibling?.matches("section") === true) {
    gsap.to(section.children, {
      // Opacity alone keeps the headings available to screen readers.
      opacity: 0,
      ease: "none",
      scrollTrigger: {
        trigger: section,
        start: "bottom 92%",
        end: "bottom 62%",
        scrub: true,
      },
    });
  }
  const title = section.querySelector("h2");
  if (!title || isStill) {
    return;
  }
  const { chars } = SplitText.create(title, { type: "words,chars" });
  gsap.from(chars, {
    y: -70,
    opacity: 0,
    duration: 0.5,
    ease: "back.out(1.7)",
    stagger: 0.028,
    scrollTrigger: {
      trigger: section,
      start: "top 55%",
      toggleActions: "play none none reverse",
    },
  });
}

/** What a panel holds arrives with it, each kind in its own way. */
function animatePanel(section: HTMLElement) {
  for (const group of section.querySelectorAll<HTMLElement>("[data-arrive]")) {
    const arrival = ARRIVALS[group.dataset.arrive ?? ""];
    if (arrival) {
      gsap.from(group.children, {
        ...arrival,
        scrollTrigger: {
          trigger: section,
          start: "top 34%",
          toggleActions: "play none none reverse",
        },
      });
    }
  }
}

/** Stops passed so far, with the share of the way to the next one. */
function stopsPassed(marks: number[], distance: number) {
  const next = marks.findIndex((mark) => mark > distance);
  if (next < 1) {
    return next === 0 ? 0 : marks.length - 1;
  }
  const from = marks[next - 1] ?? 0;
  const share = (distance - from) / Math.max(1, (marks[next] ?? 0) - from);
  return Math.round((next - 1 + share) * 200) / 200;
}

/** Tells the mini map and the asset list how far the walk has come. */
function chart(passed: number, hands: Hands | null) {
  if (passed === travel.state) {
    return;
  }
  travel.setState(() => passed);
  hands?.roam(passed);
  reached.setState((last) => Math.max(last, Math.floor(passed) - 1));
}

/** Handles one item per task, so setting up never holds a frame. */
export function inTurns<Item>(items: Item[], act: (item: Item) => void) {
  const waiting = [...items];
  let timer = 0;
  const next = () => {
    const item = waiting.shift();
    if (item !== undefined) {
      act(item);
      timer = window.setTimeout(next, 0);
    }
  };
  next();
  return () => {
    window.clearTimeout(timer);
  };
}

/** The stops, from the top. */
function sectionsOf(root: HTMLElement) {
  return [...root.querySelectorAll("section")];
}

/** Runs the map: scroll drives the walk, the frame loop draws it. */
export function useWalk(
  root: RefObject<HTMLElement | null>,
  back: RefObject<HTMLCanvasElement | null>,
  front: RefObject<HTMLCanvasElement | null>
) {
  const isStill = useStaticMotion();
  // Each layout frames the stops its own way, so the walk is planned anew.
  const isNarrow = useNarrow();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [progress, setProgress] = useState(0);
  const [hasFailed, setHasFailed] = useState(false);
  // The later stops are set up when the visitor is about to go there.
  const [isLeaving, setIsLeaving] = useState(false);
  // What the visitor can do at those stops comes with their code.
  const [hands, setHands] = useState<Hands | null>(null);
  const walk = useRef<Walk | null>(null);
  const lastView = useRef({ x: 0, y: 0, size: 1 });

  useEffect(() => {
    let isActive = true;
    const load = async () => {
      const next = await loadScene((share) => {
        if (isActive) {
          setProgress(share);
        }
      });
      if (isActive) {
        setLoaded(next);
      }
    };
    // Without the map the page still reads as plain sections.
    // oxlint-disable-next-line promise/prefer-await-to-then
    load().catch(() => {
      setHasFailed(true);
    });
    return () => {
      isActive = false;
    };
  }, []);

  useEffect(() => {
    let isActive = true;
    const wait = async () => {
      await firstSign();
      if (isActive) {
        setIsLeaving(true);
      }
    };
    void wait();
    return () => {
      isActive = false;
    };
  }, []);

  useEffect(() => {
    if (!loaded || !isLeaving) {
      return () => null;
    }
    return openRoad(loaded.scene, setHands);
  }, [loaded, isLeaving]);

  const pointer = useRef<{ x: number; y: number } | null>(null);
  /** Every place the brush has been since the last frame. */
  const trail = useRef<[x: number, y: number][]>([]);
  useEffect(() => {
    if (!hands) {
      return () => null;
    }
    const { watchArchive, watchCourt, watchLand } = hands;
    const stops = [watchLand, watchArchive, watchCourt].map((watch) =>
      watch(root, lastView)
    );
    return () => {
      for (const stop of stops) {
        stop();
      }
    };
  }, [hands, root]);

  useEffect(
    () =>
      loaded && hands && !isStill
        ? hands.watchMagic(loaded.scene, walk)
        : () => null,
    [loaded, hands, isStill]
  );

  const paint = (time: number) => {
    const backContext = back.current?.getContext("2d");
    const frontContext = front.current?.getContext("2d");
    if (!loaded || !walk.current || !backContext || !frontContext) {
      return;
    }
    const size = pixelSize();
    const width = Math.ceil(innerWidth / size) + 1;
    const height = Math.ceil(innerHeight / size) + 1;
    const rise = riseOf(walk.current.drop) + walk.current.lift;
    const exact = loaded.scene.camera(walk.current, width, height, rise);
    const view = { ...exact, x: Math.floor(exact.x), y: Math.floor(exact.y) };
    for (const { canvas } of [backContext, frontContext]) {
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        canvas.style.width = `${width * size}px`;
        canvas.style.height = `${height * size}px`;
      }
      // The art moves in whole pixels; the canvas carries the remainder.
      const x = Math.min(1, exact.x - view.x) * size;
      const y = Math.min(1, exact.y - view.y) * size;
      canvas.style.transform = `translate(${-x}px, ${-y}px)`;
    }
    lastView.current = { x: view.x, y: view.y, size };
    report(walk.current);
    const spotted = pointer.current;
    loaded.scene.point(spotted ? [spotted.x / size, spotted.y / size] : null);
    loaded.scene.touch(
      trail.current.map(([x, y]) => [view.x + x / size, view.y + y / size])
    );
    trail.current = [];
    loaded.scene.draw(
      backContext,
      frontContext,
      walk.current,
      currentLook(),
      play.state,
      view,
      time,
      isStill
    );
    publish(loaded.scene.shown, size);
    if (!isStill && walk.current.duel > 0) {
      hands?.practise(loaded.scene, time);
    }
    chart(stopsPassed(loaded.marks, walk.current.distance), hands);
  };
  const paintRef = useRef(paint);
  // Before the timeline effect below, whose first repaint needs this paint.
  useLayoutEffect(() => {
    paintRef.current = paint;
  });

  useEffect(() => {
    const follow = (event: PointerEvent) => {
      const { clientX, clientY, pointerType } = event;
      // A finger only gets here sideways; the page scrolls under the others.
      trail.current.push([clientX, clientY]);
      if (pointerType === "mouse") {
        pointer.current = { x: clientX, y: clientY };
        if (isStill && (walk.current?.sheet ?? 0) > 0) {
          paintRef.current(performance.now());
        }
      }
    };
    const lift = ({ type, pointerType }: PointerEvent) => {
      if (type === "pointercancel" || pointerType !== "mouse") {
        loaded?.scene.lift();
      }
    };
    const away = () => {
      loaded?.scene.lift();
    };
    // The wizard answers a click on open ground with a spell.
    const act = (event: MouseEvent) => {
      const { clientX, clientY, target } = event;
      const isMap =
        target instanceof Element &&
        target.closest(".walk") !== null &&
        target.closest("a, button, .opening p, .panel, .map-list") === null;
      if (!loaded || !walk.current || !isMap) {
        return;
      }
      const { size, x, y } = lastView.current;
      const mapX = x + clientX / size;
      const mapY = y + clientY / size;
      if (walk.current.sheet > 0) {
        return;
      }
      const isLake =
        (hands?.lakeSpot(event, lastView.current) ?? null) !== null;
      if (isStill || isLake) {
        return;
      }
      const now = performance.now();
      const { width = 0, height = 0 } = back.current ?? {};
      const poked = loaded.scene.poke(
        mapX,
        mapY,
        walk.current,
        { x, y, width, height },
        now
      );
      if (typeof poked === "number") {
        pick({ owl: poked });
      }
      if (poked !== null) {
        return;
      }
      if (currentLook().kit) {
        hands?.cast(loaded.scene, [mapX, mapY], now);
      } else {
        loaded.scene.cast(mapX, mapY, now);
      }
    };
    window.addEventListener("pointermove", follow, { passive: true });
    window.addEventListener("pointerup", lift);
    window.addEventListener("pointercancel", lift);
    document.documentElement.addEventListener("pointerleave", away);
    window.addEventListener("click", act);
    return () => {
      window.removeEventListener("pointermove", follow);
      window.removeEventListener("pointerup", lift);
      window.removeEventListener("pointercancel", lift);
      document.documentElement.removeEventListener("pointerleave", away);
      window.removeEventListener("click", act);
    };
  }, [loaded, hands, isStill, back]);

  useEffect(() => {
    if (!hands || !isStill) {
      return () => null;
    }
    const repaint = () => {
      paintRef.current(performance.now());
    };
    repaint();
    return hands.follow(repaint);
  }, [hands, isStill]);

  useFrameLoop(
    (time) => {
      paintRef.current(time);
      return true;
    },
    { target: back, enabled: loaded !== null }
  );

  useGSAP(
    () => {
      if (!loaded || !root.current) {
        return null;
      }
      const repaint = () => {
        paintRef.current(performance.now());
      };
      walk.current = startWalk(loaded);
      loaded.ScrollTrigger.create({
        trigger: root.current,
        // One pixel early, so the very top of the page counts too.
        start: "top 1px",
        end: () => `+=${innerHeight * 1.2}`,
        toggleClass: "is-opening",
      });
      if (!isStill) {
        return null;
      }
      repaint();
      const subscriptions = [
        picked.subscribe(repaint),
        play.subscribe(repaint),
      ];
      window.addEventListener("resize", repaint);
      return () => {
        for (const { unsubscribe } of subscriptions) {
          unsubscribe();
        }
        window.removeEventListener("resize", repaint);
      };
    },
    { dependencies: [loaded, isStill, isNarrow], revertOnUpdate: true }
  );

  useGSAP(
    (context) => {
      if (!loaded || !isLeaving || !walk.current || !root.current) {
        return null;
      }
      const animation = buildTimeline(loaded, walk.current, () => {
        if (isStill) {
          paintRef.current(performance.now());
        }
      });
      loaded.ScrollTrigger.create({
        trigger: root.current,
        start: "top top",
        end: "bottom bottom",
        scrub: isStill ? true : 0.6,
        animation,
      });
      return inTurns(sectionsOf(root.current), (section) => {
        context.add(() => {
          animateText(section, isStill, loaded.ScrollTrigger);
        });
      });
    },
    {
      dependencies: [loaded, isLeaving, isStill, isNarrow],
      revertOnUpdate: true,
    }
  );

  // Only a panel that works may be moved; before that React still owns it.
  const isWorking = useShared(isLive, (state) => state);
  useGSAP(
    (context) => {
      if (!loaded || !isWorking || isStill || !root.current) {
        return null;
      }
      return inTurns(sectionsOf(root.current), (section) => {
        context.add(() => {
          animatePanel(section);
        });
      });
    },
    { dependencies: [loaded, isWorking, isStill], revertOnUpdate: true }
  );

  return { isReady: loaded !== null, progress: hasFailed ? 1 : progress };
}
