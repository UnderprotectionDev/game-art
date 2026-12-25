import { change, play } from "./choices";
import { speedOf } from "./owl-clips";
import type { Clip } from "./owl-clips";

/** What the owl shows by itself, and for how many milliseconds. */
const NUMBERS: { clip: Clip; span: number }[] = [
  { clip: "fly", span: 6500 },
  { clip: "dive", span: 4300 },
  { clip: "glide", span: 5200 },
  { clip: "carry", span: 7600 },
  { clip: "loop", span: 4400 },
  { clip: "ice", span: 7600 },
  { clip: "roll", span: 3600 },
  { clip: "blink", span: 5000 },
  { clip: "land", span: 8400 },
];

/**
 * Flies one clip after another until the visitor touches the clip editor.
 * From then on the editor decides, for as long as the page is open.
 */
export class Programme {
  private isTaken = false;
  private ear: AbortController | null = null;
  private number = 0;
  private since: number | null = null;

  private listen() {
    if (this.isTaken || this.ear) {
      return;
    }
    this.ear = new AbortController();
    const { signal } = this.ear;
    const take = ({ target }: Event) => {
      if (target instanceof Element && target.closest("#flight .panel")) {
        this.isTaken = true;
        this.ear?.abort();
      }
    };
    document.addEventListener("pointerdown", take, { capture: true, signal });
    document.addEventListener("focusin", take, { capture: true, signal });
  }

  public run(time: number) {
    this.listen();
    const { clip, frame } = play.state;
    const own = NUMBERS[this.number]?.clip;
    // Another hand has been at the controls.
    this.isTaken ||= frame !== null || clip !== own;
    if (this.isTaken) {
      return;
    }
    this.since ??= time;
    if (time - this.since < (NUMBERS[this.number]?.span ?? 0)) {
      return;
    }
    this.number = (this.number + 1) % NUMBERS.length;
    this.since = time;
    const next = NUMBERS[this.number]?.clip ?? "fly";
    change({ clip: next, speed: speedOf(next) });
  }

  /** The sky closes: the owl flies on as it came. */
  public stop() {
    this.ear?.abort();
    this.ear = null;
    if (this.since === null) {
      return;
    }
    this.since = null;
    this.number = 0;
    if (!this.isTaken) {
      change({ clip: "fly", speed: speedOf("fly") });
    }
  }
}
