import type { Page } from "@playwright/test";

export interface Measure {
  w: number;
  h: number;
  docX: number;
  docY: number;
  clipped: string[];
  overlaps: string[];
  textCut: string[];
}

/**
 * Finds what a person cannot read or reach at the current window size:
 * page scroll, boxes cut off by a non-scrolling ancestor (or the window),
 * text cut without an ellipsis, and controls drawn over other controls.
 */
export async function measure(page: Page): Promise<Measure> {
  return await page.evaluate(() => {
    // The helpers below stay inside the callback: Playwright serializes it into the page.
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- serialized into the page, cannot be hoisted
    const label = (el: Element) => {
      const cls = [...el.classList].slice(0, 2).map((c) => `.${c}`);
      const name =
        el.getAttribute("aria-label") ??
        (el.textContent ?? "").trim().slice(0, 28);
      return `${el.localName}${cls.join("")}${name ? ` "${name}"` : ""}`;
    };
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- serialized into the page, cannot be hoisted
    const srOnly = (el: Element) => {
      for (let p: Element | null = el; p; p = p.parentElement) {
        const r = p.getBoundingClientRect();
        if (r.width <= 1 || r.height <= 1) {
          return true;
        }
      }
      return false;
    };
    const shown = (el: Element) => {
      if (srOnly(el)) {
        return false;
      }
      const cs = getComputedStyle(el);
      return (
        cs.visibility !== "hidden" &&
        cs.display !== "none" &&
        Number(cs.opacity) > 0.05 &&
        el.closest("[hidden],[inert],[aria-hidden='true']") === null
      );
    };
    const root = document.documentElement;
    const vw = root.clientWidth;
    const vh = root.clientHeight;
    const all = [...document.body.querySelectorAll("*")].filter(
      (el) => !(el instanceof SVGElement && el.ownerSVGElement !== null)
    );

    /** The nearest clipping ancestor box, or "scrolls" when it scrolls. */
    const clipBox = (el: Element) => {
      for (
        let p = el.parentElement;
        p && p !== document.body && p !== root;
        p = p.parentElement
      ) {
        const cs = getComputedStyle(p);
        if (cs.overflowX === "visible" && cs.overflowY === "visible") {
          continue;
        }
        if (/auto|scroll/u.test(cs.overflowX + cs.overflowY)) {
          return "scrolls" as const;
        }
        const pr = p.getBoundingClientRect();
        return {
          clipper: p,
          box: { l: pr.left, t: pr.top, r: pr.right, b: pr.bottom },
        };
      }
      return { clipper: null, box: { l: 0, t: 0, r: vw, b: vh } };
    };

    const findClipped = () => {
      const clipped: string[] = [];
      const hits = new Map<Element, string>();
      for (const el of all) {
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2 || !shown(el)) {
          continue;
        }
        const found = clipBox(el);
        if (found === "scrolls") {
          continue;
        }
        const { box, clipper } = found;
        const out =
          r.left < box.l - 1 ||
          r.top < box.t - 1 ||
          r.right > box.r + 1 ||
          r.bottom > box.b + 1;
        if (out) {
          hits.set(el, clipper === null ? "window" : label(clipper));
        }
      }
      // Report only the outermost element of each cut-off subtree.
      for (const [el, by] of hits) {
        let parent = el.parentElement;
        let nested = false;
        while (parent) {
          if (hits.has(parent)) {
            nested = true;
            break;
          }
          parent = parent.parentElement;
        }
        if (!nested) {
          const r = el.getBoundingClientRect();
          clipped.push(
            `${label(el)} [${Math.round(r.left)},${Math.round(r.top)} → ${Math.round(r.right)},${Math.round(r.bottom)}] by ${by}`
          );
        }
      }
      return clipped;
    };

    const findTextCut = () => {
      const textCut: string[] = [];
      for (const el of all) {
        if (!(el instanceof HTMLElement) || !shown(el)) {
          continue;
        }
        const cs = getComputedStyle(el);
        if (!/hidden|clip/u.test(cs.overflowX + cs.overflowY)) {
          continue;
        }
        const ellipsis =
          cs.textOverflow === "ellipsis" || cs.webkitLineClamp !== "none";
        const hasText = [...el.childNodes].some(
          (n) =>
            n.nodeType === Node.TEXT_NODE && (n.textContent ?? "").trim() !== ""
        );
        if (!hasText || ellipsis) {
          continue;
        }
        if (
          el.scrollWidth > el.clientWidth + 1 ||
          el.scrollHeight > el.clientHeight + 1
        ) {
          textCut.push(
            `${label(el)} ${el.scrollWidth}×${el.scrollHeight} in ${el.clientWidth}×${el.clientHeight}`
          );
        }
      }
      return textCut;
    };

    const visibleRect = (el: Element) => {
      const r = el.getBoundingClientRect();
      let l = Math.max(r.left, 0);
      let t = Math.max(r.top, 0);
      let rr = Math.min(r.right, vw);
      let b = Math.min(r.bottom, vh);
      for (let p = el.parentElement; p && p !== root; p = p.parentElement) {
        const cs = getComputedStyle(p);
        if (cs.overflowX === "visible" && cs.overflowY === "visible") {
          continue;
        }
        const pr = p.getBoundingClientRect();
        l = Math.max(l, pr.left);
        t = Math.max(t, pr.top);
        rr = Math.min(rr, pr.right);
        b = Math.min(b, pr.bottom);
      }
      return { left: l, top: t, right: rr, bottom: b };
    };
    // Number fields draw their own step buttons inside the input.
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- serialized into the page, cannot be hoisted
    const stepper = (x: Element, y: Element) =>
      x.localName === "input" &&
      /^(?:Increase|Decrease) /u.test(y.getAttribute("aria-label") ?? "");
    const overlapOf = (a: Element, b: Element) => {
      if (a.contains(b) || b.contains(a)) {
        return null;
      }
      if (stepper(a, b) || stepper(b, a)) {
        return null;
      }
      const ra = visibleRect(a);
      const rb = visibleRect(b);
      const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (w < 3 || h < 3) {
        return null;
      }
      const x = Math.max(ra.left, rb.left) + w / 2;
      const y = Math.max(ra.top, rb.top) + h / 2;
      if (x < 0 || y < 0 || x > vw || y > vh) {
        return null;
      }
      const top = document.elementFromPoint(x, y);
      if (top !== null && (a.contains(top) || b.contains(top))) {
        return `${label(a)} × ${label(b)} (${Math.round(w)}×${Math.round(h)})`;
      }
      return null;
    };
    const findOverlaps = () => {
      const controls = [
        ...document.querySelectorAll(
          "button,a[href],input,select,textarea,[role=button],[role=tab],[role=switch],[role=menuitem]"
        ),
      ].filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 2 && r.height > 2 && shown(el);
      });
      const overlaps: string[] = [];
      for (const [i, a] of controls.entries()) {
        for (const b of controls.slice(i + 1)) {
          const found = overlapOf(a, b);
          if (found !== null) {
            overlaps.push(found);
          }
        }
      }
      return overlaps;
    };
    return {
      w: window.innerWidth,
      h: window.innerHeight,
      docX: root.scrollWidth - root.clientWidth,
      docY: root.scrollHeight - root.clientHeight,
      clipped: findClipped(),
      overlaps: findOverlaps(),
      textCut: findTextCut(),
    };
  });
}

/** Resizes the window content and waits until the renderer sees it. */
export async function resize(
  app: import("@playwright/test").ElectronApplication,
  page: Page,
  width: number,
  height: number
) {
  await app.evaluate(
    ({ BrowserWindow }, size) => {
      BrowserWindow.getAllWindows()[0]?.setContentSize(size.width, size.height);
    },
    { width, height }
  );
  for (let tries = 0; tries < 50; tries += 1) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
    const ok = await page.evaluate(
      (size) =>
        window.innerWidth === size.width && window.innerHeight === size.height,
      { width, height }
    );
    if (ok) {
      break;
    }
    // oxlint-disable-next-line eslint/no-await-in-loop -- UI steps must run one after another
    await page.waitForTimeout(50);
  }
  await page.evaluate(async () => {
    // oxlint-disable-next-line promise/avoid-new -- rAF has no promise API
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          resolve();
        });
      });
    });
  });
  await page.waitForTimeout(120);
}
