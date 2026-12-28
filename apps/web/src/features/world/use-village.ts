import { useEffect, useMemo, useRef } from "react";
import type { RefObject } from "react";

import {
  useFrameLoop,
  useStaticMotion,
} from "@/features/product/ui/motion/motion-control";

import { dressOf, openLights } from "./village-art";
import type { Mood } from "./village-art";
import { Fair, SOLES, TALL } from "./village-fair";
import { BOXES } from "./village-place";

/** The three canvases of the feast, from the back to the front. */
interface Boards {
  back: HTMLCanvasElement | null;
  street: HTMLCanvasElement | null;
  front: HTMLCanvasElement | null;
}

/** Everything one frame needs, measured once for every size of the screen. */
interface Frame {
  back: CanvasRenderingContext2D;
  street: CanvasRenderingContext2D;
  scratch: CanvasRenderingContext2D;
  front: CanvasRenderingContext2D;
  zoom: number;
  /** Left edge of the drawing of the ground on the street canvas. */
  near: number;
}

/** Whole art pixels at a whole size, centred on the box around the canvas. */
function fit(
  canvas: HTMLCanvasElement,
  zoom: number,
  width: number,
  height: number
) {
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
    canvas.style.width = `${width * zoom}px`;
    canvas.style.height = `${height * zoom}px`;
    canvas.style.marginLeft = `${(width * zoom) / -2}px`;
  }
  return canvas.getContext("2d");
}

/** Distance from the top of an ancestor, whatever is moving in between. */
function topIn(node: HTMLElement, ancestor: HTMLElement) {
  let top = 0;
  let at: Element | null = node;
  while (at instanceof HTMLElement && at !== ancestor) {
    top += at.offsetTop;
    at = at.offsetParent;
  }
  return top;
}

const even = (value: number) => Math.ceil(value / 2) * 2;

function measure(
  fair: Fair,
  scene: HTMLElement,
  { back, street, front }: Boards,
  scratch: HTMLCanvasElement
): Frame | null {
  const word = scene.querySelector<HTMLElement>(".wordmark");
  const sky = back?.parentElement;
  const ground = street?.parentElement;
  if (!back || !street || !front || !word || !sky || !ground) {
    return null;
  }
  const zoom = Number(getComputedStyle(front).getPropertyValue("--zoom")) || 3;
  const width = even(scene.clientWidth / zoom);
  const height = Math.ceil(scene.clientHeight / zoom);
  const wide = even(ground.clientWidth / zoom);
  const behind = fit(back, zoom, width, height);
  const middle = fit(street, zoom, wide, TALL);
  const above = fit(front, zoom, width, height);
  const spare = fit(scratch, zoom, wide, TALL);
  if (!behind || !middle || !above || !spare) {
    return null;
  }
  const letters = topIn(word, scene) / zoom;
  fair.measure({
    width,
    height,
    floor: Math.round(topIn(street, scene) / zoom) + SOLES,
    top: Math.round(topIn(sky, scene) / zoom),
    word: {
      top: Math.round(letters),
      bottom: Math.round(letters + word.offsetHeight / zoom),
    },
    moon: {
      x: 129 + Math.min(width / 2 - 180, 490 - width / 2),
      y: Math.round(topIn(sky, scene) / zoom) + 97,
    },
  });
  return {
    back: behind,
    street: middle,
    front: above,
    scratch: spare,
    zoom,
    near: wide / 2 - 360,
  };
}

/**
 * Runs the feast: loads it, draws it, and answers the pointer. The street asks
 * first; what it does not take is left for the sky.
 */
export function useVillage(
  scene: RefObject<HTMLElement | null>,
  mood: Mood | undefined
) {
  const fair = useMemo(() => new Fair(), []);
  const back = useRef<HTMLCanvasElement>(null);
  const street = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);
  const isStill = useStaticMotion();
  const frame = useRef<Frame | null>(null);
  const isOpen = useRef(false);

  const paint = (time: number) => {
    const now = frame.current;
    if (!now || !fair.isReady) {
      return;
    }
    const { near } = now;
    const { width } = now.street.canvas;
    fair.drawBack(now.back, time);
    fair.drawStreet(now.street, now.scratch, { width, near }, time);
    fair.drawFront(now.front, time);
  };
  const pose = useRef<(() => void) | null>(null);
  useEffect(() => {
    pose.current = () => {
      if (isStill && frame.current && fair.isReady) {
        paint(fair.pose());
      }
    };
    pose.current?.();
  });

  useEffect(() => {
    if (!mood) {
      return () => null;
    }
    let isActive = true;
    const dress = async () => {
      const [lights, next] = await Promise.all([
        openLights(),
        dressOf(mood, BOXES),
      ]);
      if (isActive) {
        fair.equip(lights);
        fair.wear(next, isStill ? -1e6 : performance.now());
        pose.current?.();
      }
    };
    // oxlint-disable-next-line promise/prefer-await-to-then -- The valley is there without its folk.
    dress().catch(() => null);
    return () => {
      isActive = false;
    };
  }, [fair, mood, isStill]);

  useEffect(() => {
    const node = scene.current;
    if (!node) {
      return () => null;
    }
    const scratch = document.createElement("canvas");
    const size = () => {
      const boards = {
        back: back.current,
        street: street.current,
        front: front.current,
      };
      frame.current = measure(fair, node, boards, scratch);
      pose.current?.();
    };
    size();
    const observer = new ResizeObserver(size);
    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, [fair, scene]);

  useFrameLoop(
    (time, delta) => {
      if (isOpen.current && fair.isReady) {
        // A tab that slept does not catch up in one leap.
        fair.update(time, Math.min(delta, 60));
        paint(time);
      }
      return true;
    },
    { target: scene }
  );

  /** Place of a pointer on the street, in pixels of its canvas. */
  const onStreet = (x: number, y: number) => {
    const canvas = street.current;
    const box = canvas?.getBoundingClientRect();
    return canvas && box
      ? {
          x: ((x - box.left) / box.width) * canvas.width,
          y: ((y - box.top) / box.height) * canvas.height,
          wide: canvas.width,
        }
      : null;
  };
  const inAir = (x: number, y: number) => {
    const node = scene.current;
    const box = node?.getBoundingClientRect();
    const zoom = frame.current?.zoom ?? 3;
    return {
      x: (x - (box?.left ?? 0) - (box?.width ?? 0) / 2) / zoom,
      y: (y - (box?.top ?? 0)) / zoom,
    };
  };

  return {
    back,
    street,
    front,
    /** The valley comes up, or goes. */
    open: (isShown: boolean) => {
      isOpen.current = isShown;
      if (isShown) {
        fair.open(performance.now());
      }
    },
    /** How far the visitor looks to the side, in CSS pixels. */
    lean: (pixels: number) => {
      fair.lean(pixels / (frame.current?.zoom ?? 3));
    },
    /** A click; true when somebody or something answered it. */
    touch: (x: number, y: number) => {
      const time = performance.now();
      const place = onStreet(x, y);
      const air = inAir(x, y);
      if (isStill || !place) {
        return false;
      }
      return (
        fair.air.touch(air.x, air.y, time) ||
        fair.touchStreet(place.x, place.y, place.wide, time)
      );
    },
    /** The pointer moves; true when a click there would be answered. */
    look: (x: number, y: number) => {
      const place = onStreet(x, y);
      const air = inAir(x, y);
      if (!place) {
        return false;
      }
      fair.look(place, place.wide);
      return (
        fair.air.at(air.x, air.y, performance.now()) !== null ||
        fair.hitAt(place.x, place.y, place.wide) !== null
      );
    },
  };
}
