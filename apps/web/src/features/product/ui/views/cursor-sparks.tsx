import { useEffect, useRef } from "react";

import { useFrameLoop } from "../motion/motion-control";

interface Spark {
  x: number;
  y: number;
  born: number;
  dx: number;
  dy: number;
  star: boolean;
}

const day = ["#66213a", "#ff6326", "#ffb030", "#fff5af"];
const moon = ["#302463", "#726bff", "#34caff", "#e2ffff"];
const spacing = 8;
const limit = 15;
const lifetime = 210;
const quiet =
  ".studio, .command, .asset-wall, .specimen, .monitor-demo, .cartridge, footer, input, textarea, select, [contenteditable=true]";

// One canvas unit is a two-pixel tile. Draw the glints as stepped crosses.
function draw(
  pen: CanvasRenderingContext2D,
  spark: Spark,
  fade: number,
  palette: string[]
) {
  const [shadow, body, glow, light] = palette;
  const travel = 1 - (1 - fade) ** 2;
  const x = Math.round((spark.x + spark.dx * travel) / 2);
  const y = Math.round((spark.y + spark.dy * travel) / 2);
  const radius = Math.round((1 - fade) * (spark.star ? 2 : 1.65));
  pen.globalAlpha = Math.min(1, (1 - fade) * 2);
  pen.fillStyle = shadow;
  pen.fillRect(x - radius, y - radius + 1, radius * 2 + 1, radius * 2 + 1);
  pen.fillStyle = body;
  pen.fillRect(x - radius, y - radius, radius * 2 + 1, radius * 2 + 1);
  if (spark.star) {
    const ray = radius + 2;
    pen.fillStyle = glow;
    pen.fillRect(x - ray, y, 2 * ray + 1, 1);
    pen.fillRect(x, y - ray, 1, 2 * ray + 1);
  }
  if (radius > 0) {
    pen.fillStyle = spark.star || radius === 2 ? light : glow;
    pen.fillRect(
      x - radius + 1,
      y - radius + 1,
      2 * radius - 1,
      2 * radius - 1
    );
  }
}

export default function CursorSparks({ night }: { night: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const sparks = useRef<Spark[]>([]);
  const wake = useFrameLoop((time) => {
    const surface = canvas.current;
    const pen = surface?.getContext("2d");
    if (!surface || !pen) {
      return false;
    }
    pen.clearRect(0, 0, surface.width, surface.height);
    const points = sparks.current;
    while (points.length && time - points[0].born >= lifetime) {
      points.shift();
    }
    for (const [index, spark] of points.entries()) {
      const fade = Math.max(
        0,
        (time - spark.born) / lifetime,
        (points.length - index - 1) / limit
      );
      draw(pen, spark, fade, night ? moon : day);
    }
    return points.length > 0;
  });
  useEffect(() => {
    const surface = canvas.current;
    let previous: { x: number; y: number; time: number } | undefined;
    let phase = 0;
    let remainder = 0;
    function reset() {
      previous = undefined;
      remainder = 0;
      sparks.current.length = 0;
      surface?.getContext("2d")?.clearRect(0, 0, surface.width, surface.height);
    }
    function resize() {
      reset();
      if (surface) {
        surface.width = Math.ceil(window.innerWidth / 2);
        surface.height = Math.ceil(window.innerHeight / 2);
      }
    }
    resize();
    function move(e: PointerEvent) {
      const { clientX: x, clientY: y } = e;
      const time = performance.now();
      const start = previous;
      previous = { x, y, time };
      if (!start || time - start.time > 100) {
        remainder = 0;
        return;
      }
      const dx = x - start.x;
      const dy = y - start.y;
      const length = Math.hypot(dx, dy);
      // Retain fractional distance across events, even on high polling-rate mice.
      const count = Math.floor((length + remainder) / spacing);
      remainder += length - count * spacing;
      for (let i = Math.min(limit, count) - 1; i >= 0; i -= 1) {
        const t = (remainder + i * spacing) / length;
        phase += 1;
        const star = phase % 5 === 0;
        const drift = star ? Math.sin(phase) * 20 : 0;
        sparks.current.push({
          x: x - dx * t,
          y: y - dy * t,
          born: time - (time - start.time) * t,
          dx: (-dy / length) * drift,
          dy: (dx / length) * drift - 5,
          star,
        });
      }
    }
    function emit(e: PointerEvent) {
      if (
        e.pointerType !== "mouse" ||
        (e.target instanceof Element && e.target.closest(quiet))
      ) {
        if (previous || sparks.current.length) {
          reset();
        }
        return;
      }
      if (e.type === "pointerdown" && e.button === 0) {
        reset();
        const born = performance.now();
        for (const [dx, dy] of [
          [-24, -14],
          [16, -24],
          [24, 14],
          [-16, 24],
        ]) {
          sparks.current.push({
            x: e.clientX + dx / 3,
            y: e.clientY + dy / 3,
            born,
            dx,
            dy,
            star: true,
          });
        }
      } else if (e.buttons === 0) {
        move(e);
      } else {
        previous = undefined;
      }
      if (sparks.current.length > limit) {
        sparks.current.splice(0, sparks.current.length - limit);
      }
      if (sparks.current.length) {
        wake();
      }
    }
    window.addEventListener("resize", resize);
    window.addEventListener("blur", reset);
    document.addEventListener("pointerleave", reset);
    window.addEventListener("pointermove", emit);
    window.addEventListener("pointerdown", emit);
    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("blur", reset);
      document.removeEventListener("pointerleave", reset);
      window.removeEventListener("pointermove", emit);
      window.removeEventListener("pointerdown", emit);
    };
  }, [wake]);
  return (
    <canvas
      ref={canvas}
      style={{ width: "100%", height: "100%", imageRendering: "pixelated" }}
    />
  );
}
