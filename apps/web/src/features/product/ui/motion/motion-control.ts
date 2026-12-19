import { gsap } from "gsap";
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import type { RefObject } from "react";

// Global motion policy for landing components (17-tasarim-plani 1.3):
// a stop switch that halts every GSAP timeline and canvas loop and shows
// the finished state, plus the reduced-motion preference (with an override
// the lab uses to preview the reduced state).
//
// Canvas loops: use `useFrameLoop(callback, { target, enabled })` instead of
// a raw requestAnimationFrame. It runs only while motion is allowed (not
// stopped, no reduced motion), `target` is on screen and the tab is visible.
// Return `false` from the callback to go idle; call the returned `wake()` to
// start again. Draw the finished state yourself when `useStaticMotion()` is
// true, because the loop does not run then.

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";
const listeners = new Set<() => void>();
let stopped = false;
let reducedOverride: boolean | null = null;

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const media = globalThis.matchMedia?.(REDUCED_QUERY);
  media?.addEventListener("change", listener);
  return () => {
    listeners.delete(listener);
    media?.removeEventListener("change", listener);
  };
}

export function isMotionStopped() {
  return stopped;
}

export function setMotionStopped(next: boolean) {
  if (next === stopped) {
    return;
  }
  stopped = next;
  if (next) {
    gsap.globalTimeline.pause();
  } else {
    gsap.globalTimeline.resume();
  }
  emit();
}

export function prefersReducedMotion() {
  if (reducedOverride !== null) {
    return reducedOverride;
  }
  return globalThis.matchMedia?.(REDUCED_QUERY).matches ?? false;
}

/** Lab only: force reduced motion on or off; `null` follows the OS. */
export function setReducedMotionOverride(next: boolean | null) {
  reducedOverride = next;
  emit();
}

const serverFalse = () => false;

export function useMotionStopped() {
  return useSyncExternalStore(subscribe, isMotionStopped, serverFalse);
}

export function usePrefersReducedMotion() {
  return useSyncExternalStore(subscribe, prefersReducedMotion, serverFalse);
}

/** True when a component should skip animation and render its finished state. */
export function useStaticMotion() {
  const isStopped = useMotionStopped();
  const isReduced = usePrefersReducedMotion();
  return isStopped || isReduced;
}

interface FrameLoopOptions {
  /** Element whose visibility gates the loop (IntersectionObserver). */
  target?: RefObject<Element | null>;
  /** Set to false to keep the loop off. Defaults to true. */
  enabled?: boolean;
}

/**
 * requestAnimationFrame loop that honours the motion policy, off-screen
 * targets and hidden tabs. `callback(time, delta)` gets milliseconds; return
 * `false` to stop until `wake()` is called or a gate reopens.
 */
export function useFrameLoop(
  callback: (time: number, delta: number) => boolean | undefined,
  { target, enabled = true }: FrameLoopOptions = {}
) {
  const isStatic = useStaticMotion();
  const callbackRef = useRef(callback);
  const wakeRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    callbackRef.current = callback;
  });

  useEffect(() => {
    if (!enabled || isStatic) {
      wakeRef.current = null;
      return () => {
        wakeRef.current = null;
      };
    }
    let frame = 0;
    let last = 0;
    let onScreen = true;
    let idle = false;
    const canRun = () => !idle && onScreen && !document.hidden;
    function tick(time: number) {
      frame = 0;
      const delta = last === 0 ? 0 : time - last;
      last = time;
      if (callbackRef.current(time, delta) === false) {
        idle = true;
        last = 0;
        return;
      }
      if (canRun()) {
        frame = requestAnimationFrame(tick);
      }
    }
    const schedule = () => {
      if (frame === 0 && canRun()) {
        frame = requestAnimationFrame(tick);
      }
    };
    const halt = () => {
      if (frame !== 0) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
      last = 0;
    };
    const onVisibility = () => {
      if (document.hidden) {
        halt();
      } else {
        schedule();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    let observer: IntersectionObserver | undefined;
    const element = target?.current;
    if (element && typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(([entry]) => {
        onScreen = entry?.isIntersecting ?? true;
        if (onScreen) {
          schedule();
        } else {
          halt();
        }
      });
      observer.observe(element);
    }
    wakeRef.current = () => {
      idle = false;
      schedule();
    };
    schedule();
    return () => {
      halt();
      observer?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      wakeRef.current = null;
    };
  }, [enabled, isStatic, target]);

  return useCallback(() => {
    wakeRef.current?.();
  }, []);
}
