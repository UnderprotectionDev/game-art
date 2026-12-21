import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { useRef, useState } from "react";

import { useStaticMotion } from "../motion/motion-control";

function readCells(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  index: number
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return null;
  }
  ctx.clearRect(0, 0, 384, 384);
  ctx.drawImage(
    image,
    (index % 4) * 64,
    Math.floor(index / 4) * 64,
    64,
    64,
    0,
    0,
    64,
    64
  );
  const rgba = ctx.getImageData(0, 0, 64, 64).data;
  const colors = new Set<string>();
  const cells: { x: number; y: number; color: string; light: number }[] = [];
  for (let i = 0; i < 4096; i += 1) {
    const [r, g, b, a] = rgba.subarray(i * 4, i * 4 + 4);
    if (!a) {
      continue;
    }
    const color = `rgb(${r} ${g} ${b} / ${a / 255})`;
    colors.add(color);
    cells.push({
      color,
      x: i % 64,
      y: Math.floor(i / 64),
      light: r * 3 + g * 6 + b,
    });
  }
  cells.sort((a, b) => a.light - b.light);
  const bins = Array.from({ length: 64 }, () => 0);
  const targets = cells.map(({ light }) => {
    const col = Math.floor(light / 40);
    const row = bins[col];
    bins[col] += 1;
    return { col, row };
  });
  const step = Math.min(6, 380 / Math.max(...bins));
  const draw = (progress: number, reveal: number) => {
    ctx.clearRect(0, 0, 384, 384);
    for (const [i, cell] of cells.entries()) {
      const { col, row } = targets[i];
      const t = Math.min(
        1,
        Math.max(0, progress * 1.35 - (cell.y / 64) * 0.35)
      );
      const x = cell.x + (col - cell.x) * t;
      const y = cell.y * 6 + (384 - step * (row + 1) - cell.y * 6) * t;
      const size = 6 - Math.round(t * 3);
      if (reveal * 80 < 64 - cell.y + cell.x / 5) {
        ctx.strokeStyle = "#967e67";
        ctx.strokeRect(cell.x * 6 + 0.5, cell.y * 6 + 0.5, 5, 5);
      } else {
        ctx.fillStyle = cell.color;
        ctx.fillRect(
          Math.round(x * 6),
          Math.round(y),
          size,
          Math.ceil(6 + (step - 6) * t)
        );
      }
    }
  };
  return { draw, count: colors.size };
}

export function PixelStudy({ index, name }: { index: number; name: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [count, setCount] = useState(0);
  const [sorted, setSorted] = useState(false);
  const still = useStaticMotion();
  const position = useRef(0);
  useGSAP(
    () => {
      if (
        !canvas.current ||
        !image.current ||
        image.current.naturalWidth === 0
      ) {
        return;
      }
      const study = readCells(canvas.current, image.current, index);
      if (!study) {
        return;
      }
      setCount(study.count);
      const progress = { t: position.current, reveal: 1 };
      function paint() {
        position.current = progress.t;
        study?.draw(progress.t, progress.reveal);
      }

      if (
        !still &&
        !sorted &&
        canvas.current.getBoundingClientRect().top > window.innerHeight
      ) {
        gsap.fromTo(
          progress,
          { reveal: 0 },
          {
            reveal: 1,
            duration: 0.48,
            onUpdate: paint,
            scrollTrigger: {
              trigger: canvas.current,
              start: "top 93%",
              once: true,
            },
          }
        );
      }
      paint();
      gsap.to(progress, {
        t: sorted ? 1 : 0,
        duration: still ? 0 : 0.88,
        ease: "power3.inOut",
        onUpdate: paint,
      });
    },
    {
      dependencies: [loaded, sorted, still, index],
      scope: canvas,
      revertOnUpdate: true,
    }
  );
  return (
    <button
      type="button"
      className="pixel-study"
      title={`${name} pixels by brightness`}
      aria-pressed={sorted}
      disabled={!count}
      onClick={() => {
        setSorted(!sorted);
      }}
    >
      <span>64 × 64 PX</span>
      <img
        ref={image}
        src="/art/emberwood/atlas.png"

        alt=""
        hidden
        onLoad={() => {
          setLoaded(true);
        }}
      />
      <canvas width={384} height={384} ref={canvas} />
      <span>
        {count > 0 && `${count} colors · `}
        {sorted ? "Rebuild sprite" : "Sort pixels"} ↗
      </span>
    </button>
  );
}
