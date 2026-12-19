import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

const mix = gsap.utils.interpolate;

// Both endpoints can move (scroll, selected cartridge lift, responsive layout).
// Sample them together before writing to the floating layer.
export function connectCartridges(root: HTMLElement) {
  const copies = [...root.querySelectorAll<HTMLElement>(".transfer img")];
  const cards = [...root.querySelectorAll<HTMLElement>(".cartridge")];
  const screens = [...root.querySelectorAll<HTMLElement>(".roll figure")];
  const labels = [...root.querySelectorAll<HTMLElement>(".cartridge figure")];
  if (screens.length !== copies.length || labels.length !== copies.length) {
    return null;
  }
  const roll = root.querySelector<HTMLElement>(".roll");
  const compact = window.matchMedia("(max-width: 700px)");
  function draw({ progress }: ScrollTrigger) {
    const t = progress;
    roll?.toggleAttribute("data-moving", t > 0 && t < 1);
    const fold = (1 - Math.min(1, Math.max(0, (t - 0.72) / 0.28))) ** 3;
    for (const [i, card] of cards.entries()) {
      card.style.transform =
        fold && !compact.matches
          ? `translateX(${(1.5 - i) * fold * 49}%) rotate(${(1.5 - i) * fold * 6}deg)`
          : "";
    }
    const travel = Math.min(1, t / 0.72);
    const ease = travel * travel * (3 - 2 * travel);
    const rects =
      travel > 0 && travel < 1
        ? copies.map((_, i) => ({
            from: screens[i].getBoundingClientRect(),
            to: labels[i].getBoundingClientRect(),
            size: labels[i].offsetHeight * 0.88,
          }))
        : [];
    for (const [i, copy] of copies.entries()) {
      const rect = rects.at(i);
      screens[i].style.opacity = String(
        Math.max(0, 1 - travel * 9, (t - 0.72) / 0.28)
      );
      labels[i].style.opacity =
        travel === 1 || (compact.matches && travel === 0) ? "1" : "0";
      copy.hidden = !rect;
      if (!rect) {
        continue;
      }
      const { from, to } = rect;
      const size = mix(from.width, rect.size, ease);
      const wave = Math.sin(travel * Math.PI);
      const x =
        mix(from.left + from.width / 2, to.left + to.width / 2, ease) +
        (i - 1.5) * wave * innerWidth * 0.08;
      const y =
        mix(from.top + from.height / 2, to.top + to.height / 2, ease) +
        (i % 2 ? -1 : 1) * wave * 24;
      copy.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-50%) scale(${size / 128}) rotate(${(i - 1.5) * wave * 12}deg)`;
      copy.style.opacity = String(Math.min(1, travel * 9));
    }
  }
  ScrollTrigger.create({
    trigger: ".roll",
    start: "clamp(center 32%)",
    endTrigger: ".candidates",
    end: () => (compact.matches ? "top 43%" : "center 54%"),
    scrub: true,
    onRefresh: draw,
    onUpdate: draw,
  });
  return () => {
    delete roll?.dataset.moving;
    for (const card of cards) {
      card.style.removeProperty("transform");
    }
    for (const node of [...screens, ...labels]) {
      node.style.removeProperty("opacity");
    }
    for (const copy of copies) {
      copy.hidden = true;
    }
  };
}

export function flyToEditor(origin: DOMRect, copy: HTMLImageElement) {
  const progress = { t: 0 };
  const startX = origin.left + origin.width / 2;
  const startY = origin.top + origin.height / 2;
  const startScroll = window.scrollY;
  copy.style.opacity = "0";
  copy.hidden = false;
  const events = new AbortController();
  function clear() {
    copy.hidden = true;
    events.abort();
  }
  // The HD and pixel editors have different heights. A layout refresh during the
  // switch cancels native smooth scrolling, so the same tween drives both.
  const tween = gsap.to(progress, {
    t: 1,
    duration: 0.8,
    ease: "power2.inOut",
    onComplete: clear,
    onInterrupt: clear,
    onUpdate: () => {
      const editor = document.querySelector("#zoom");
      const target = editor
        ?.querySelector(".studio-viewport img")
        ?.getBoundingClientRect();
      if (!editor || !target) {
        return;
      }
      const { t } = progress;
      const endScroll = window.scrollY + editor.getBoundingClientRect().top;
      const scroll = mix(startScroll, endScroll, t);
      const x = mix(startX, target.left + target.width / 2, t);
      const y =
        mix(
          startY,
          target.top + window.scrollY + target.height / 2 - endScroll,
          t
        ) -
        Math.sin(Math.PI * t) * 84;
      const size = mix(origin.width * 0.66, target.width, t);
      window.scrollTo({ top: scroll, behavior: "instant" });
      copy.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-50%) scale(${size / 128})`;
      copy.style.opacity = String(Math.min(1, (1 - t) * 10));
    },
  });
  for (const type of ["wheel", "pointerdown", "keydown", "touchmove"]) {
    window.addEventListener(
      type,
      () => {
        tween.kill();
      },
      { signal: events.signal, passive: true }
    );
  }
  return tween;
}
