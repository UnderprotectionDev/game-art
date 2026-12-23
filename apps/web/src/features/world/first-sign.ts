/** Signs that the visitor is about to leave the opening screen. */
const SIGNS = [
  "wheel",
  "touchstart",
  "pointermove",
  "pointerdown",
  "keydown",
  "focusin",
];
/** Without any sign the rest still comes alive. */
const LONGEST = 30_000;

async function watch() {
  if (scrollY > 0 || location.hash !== "") {
    return;
  }
  // oxlint-disable-next-line promise/avoid-new -- Events have no promise of their own.
  await new Promise<void>((resolve) => {
    const controller = new AbortController();
    const { signal } = controller;
    const go = () => {
      controller.abort();
      resolve();
    };
    const scroll = () => {
      // Setting up the scroll effects fires this event at the very top too.
      if (scrollY > 0) {
        go();
      }
    };
    window.addEventListener("scroll", scroll, { passive: true, signal });
    for (const sign of SIGNS) {
      window.addEventListener(sign, go, { passive: true, signal });
    }
    window.setTimeout(go, LONGEST);
  });
}

let sign: Promise<void> | null = null;

/** Resolves once the visitor moves; work for later stops waits for it. */
export async function firstSign() {
  sign ??= watch();
  await sign;
}
