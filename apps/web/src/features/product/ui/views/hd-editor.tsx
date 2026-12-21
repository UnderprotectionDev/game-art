import { Download, Undo2, Redo2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { EditorDock } from "./editor-dock";
import type { Tool } from "./editor-dock";

const examples = [
  { name: "Koi", src: "/art/showcase/koi.webp", side: 1254 },
  { name: "Ruby", src: "/art/ruby.webp", side: 1254 },
  { name: "Lens", src: "/art/showcase/bot-1.webp", side: 626 },
  { name: "Surf", src: "/art/showcase/coupe-1.webp", side: 626 },
];
const mattes = ["Grid", "Paper", "Ink", "Sunset"];
interface Point {
  x: number;
  y: number;
}
interface Line {
  points: Point[];
  width: number;
}
const initial = {
  size: 1254,
  cutoff: 0,
  color: "#ffffff",
  tolerance: 0,
  lines: [] as Line[],
};
type Draft = typeof initial;
function draw(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  draft: Draft
) {
  const { size, cutoff, tolerance, color, lines } = draft;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return;
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, size, size);
  if (cutoff || tolerance) {
    const pixels = ctx.getImageData(0, 0, size, size);
    const { data } = pixels;
    const [r, g, b] = [1, 3, 5].map((n) =>
      Number.parseInt(color.slice(n, n + 2), 16)
    );
    for (let i = 0; i < data.length; i += 4) {
      if (
        tolerance &&
        (data[i] - r) ** 2 + (data[i + 1] - g) ** 2 + (data[i + 2] - b) ** 2 <=
          tolerance ** 2
      ) {
        data[i + 3] = 0;
      } else if (cutoff) {
        data[i + 3] = data[i + 3] >= cutoff ? 255 : 0;
      }
    }
    ctx.putImageData(pixels, 0, 0);
  }
  ctx.globalCompositeOperation = "destination-out";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const line of lines) {
    ctx.beginPath();
    ctx.lineWidth = (line.width * size) / image.naturalWidth;
    const [first] = line.points;
    if (line.points.length === 1) {
      ctx.arc(
        first.x * size,
        first.y * size,
        ctx.lineWidth / 2,
        0,
        2 * Math.PI
      );
      ctx.fill();
      continue;
    }
    ctx.moveTo(first.x * size, first.y * size);
    for (const p of line.points) {
      ctx.lineTo(p.x * size, p.y * size);
    }
    ctx.stroke();
  }
}
function ProofToggle({
  visible,
  actual,
  matte,
  setMatte,
}: {
  visible: boolean;
  actual: boolean;
  matte: string;
  setMatte: (value: string) => void;
}) {
  if (!visible || actual) {
    return null;
  }
  return (
    <button
      className="proof-toggle"
      type="button"
      onClick={() => {
        setMatte(matte === "Grid" ? "Sunset" : "Grid");
      }}
    >
      {matte === "Grid" ? "View in scene" : "Check transparency"}{" "}
      <span aria-hidden="true">↔</span>
    </button>
  );
}
export function HdEditor() {
  const [tool, setTool] = useState<Tool>("Inspect");
  const [actual, setActual] = useState(false);
  const [mode, setMode] = useState("After");
  const [divider, setDivider] = useState(50);
  const [brush, setBrush] = useState(64);
  const [active, setActive] = useState(0);
  const [matte, setMatte] = useState("Sunset");
  const { name, src, side } = examples[active];
  const [drafts, setDrafts] = useState(() =>
    examples.map((item) => ({
      history: [{ ...initial, size: item.side }],
      index: 0,
    }))
  );
  const { history, index } = drafts[active];
  function setIndex(next: number, versions = history) {
    setDrafts(
      drafts.map((entry, i) =>
        i === active ? { index: next, history: versions } : entry
      )
    );
  }
  const draft = history[index];
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const surface = useRef<HTMLCanvasElement>(null);
  const stroke = useRef<Line | null>(null);
  useEffect(() => {
    const canvas = surface.current;
    const bitmap = new Image();
    const ready = () => {
      setImage(bitmap);
    };
    bitmap.addEventListener("load", ready);
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          bitmap.src = src;
        }
      },
      { rootMargin: "500px" }
    );
    if (canvas) {
      observer.observe(canvas);
    }
    return () => {
      observer.disconnect();
      bitmap.removeEventListener("load", ready);
    };
  }, [src]);
  useEffect(() => {
    if (surface.current && image) {
      draw(surface.current, image, draft);
    }
  }, [draft, image]);
  function change(patch: Partial<Draft>) {
    setIndex(index + 1, [
      ...history.slice(0, index + 1),
      { ...draft, ...patch },
    ]);
    setMode("After");
  }
  function download() {
    surface.current?.toBlob((blob) => {
      if (!blob) {
        return;
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${name}-${draft.size}.png`;
      a.click();
      setTimeout(() => {
        URL.revokeObjectURL(a.href);
      }, 1000);
    });
  }
  return (
    <div className="studio-body hd-studio">
      <div className="negative-strip">
        {examples.map((example, i) => (
          <button
            key={example.name}
            type="button"
            aria-label={`Edit ${example.name}`}
            aria-pressed={active === i}
            onClick={() => {
              if (active !== i) {
                stroke.current = null;
                setImage(null);
                setActive(i);
                setActual(false);
                setMode("After");
                setTool("Inspect");
              }
            }}
          >
            <img src={example.src} alt="" loading="lazy" />
            <span>{example.name}</span>
          </button>
        ))}
      </div>
      <div className="workspace-tools">
        <div>
          {["Before", "After", "Split"].map((option) => (
            <button
              type="button"
              key={option}
              aria-pressed={mode === option}
              onClick={() => {
                setMode(option);
              }}
            >
              {option}
            </button>
          ))}
        </div>
        <div className="draft-state">
          <span>{index ? `Draft · ${index} edits` : "As prepared"}</span>
          <button
            type="button"
            aria-label="Undo HD edit"
            disabled={!index}
            onClick={() => {
              setIndex(index - 1);
            }}
          >
            <Undo2 size={15} />
          </button>
          <button
            type="button"
            aria-label="Redo HD edit"
            disabled={index === history.length - 1}
            onClick={() => {
              setIndex(index + 1);
            }}
          >
            <Redo2 size={15} />
          </button>
        </div>
        <button type="button" disabled={!image} onClick={download}>
          <Download size={15} />
          Export PNG
        </button>
      </div>
      <div className="hd-stage" data-actual={actual} data-paper={matte}>
        <span>
          {name} · {mode === "Before" ? side : draft.size} ×{" "}
          {mode === "Before" ? side : draft.size}
        </span>
        <ProofToggle
          visible={tool === "Inspect"}
          actual={actual}
          matte={matte}
          setMatte={setMatte}
        />
        {tool === "Inspect" && (
          <button
            className="hd-zoom"
            type="button"
            aria-pressed={actual}
            onClick={() => {
              setActual(!actual);
            }}
          >
            {actual ? "Fit" : "1:1"}
          </button>
        )}
        <div
          className="hd-sheet"
          key={src}
          style={
            actual
              ? { width: mode === "Before" ? side : draft.size }
              : undefined
          }
        >
          {image && (
            <img
              style={{
                clipPath: `inset(0 ${mode === "Split" ? 100 - divider : Number(mode === "After") * 100}% 0 0)`,
              }}
              alt={`Original ${name}`}
              src={src}
            />
          )}
          <canvas
            aria-label={`Edited HD ${name}`}
            ref={surface}
            style={{
              clipPath: `inset(0 0 0 ${mode === "Split" ? divider : Number(mode === "Before") * 100}%)`,
              touchAction: tool === "Eraser" ? "none" : "auto",
              cursor: tool === "Eraser" ? "crosshair" : "auto",
            }}
            onPointerDown={(e) => {
              if (tool !== "Eraser" || mode !== "After" || !e.isPrimary) {
                return;
              }
              const c = e.currentTarget;
              c.setPointerCapture(e.pointerId);
              const rect = c.getBoundingClientRect();
              stroke.current = {
                width: brush,
                points: [
                  {
                    x: (e.clientX - rect.left) / rect.width,
                    y: (e.clientY - rect.top) / rect.height,
                  },
                ],
              };
            }}
            onPointerMove={(e) => {
              const c = e.currentTarget;
              if (!stroke.current || !c.hasPointerCapture(e.pointerId)) {
                return;
              }
              const rect = c.getBoundingClientRect();
              const last = stroke.current.points.at(-1);
              const point = {
                x: (e.clientX - rect.left) / rect.width,
                y: (e.clientY - rect.top) / rect.height,
              };
              stroke.current.points.push(point);
              const ctx = c.getContext("2d");
              if (ctx && last) {
                ctx.beginPath();
                ctx.lineWidth = (brush * c.width) / side;
                ctx.moveTo(last.x * c.width, last.y * c.height);
                ctx.lineTo(point.x * c.width, point.y * c.height);
                ctx.stroke();
              }
            }}
            onLostPointerCapture={() => {
              if (stroke.current) {
                change({ lines: [...draft.lines, stroke.current] });
                stroke.current = null;
              }
            }}
          />
          {mode === "Split" && (
            <>
              <i style={{ left: `${divider}%` }} />
              <input
                type="range"
                aria-label="HD comparison"
                value={divider}
                onChange={(e) => {
                  setDivider(Number(e.target.value));
                }}
              />
            </>
          )}
        </div>
      </div>
      {tool === "Inspect" && (
        <div className="preview-paper">
          <span>Preview only</span>
          {mattes.map((paper) => (
            <button
              key={paper}
              type="button"
              data-paper={paper}
              aria-label={`${paper} preview`}
              title={paper}
              aria-pressed={matte === paper}
              onClick={() => {
                setMatte(paper);
              }}
            />
          ))}
          <span>Background excluded from PNG</span>
        </div>
      )}
      {tool !== "Inspect" && (
        <div className="hd-controls">
          {tool === "HD size" &&
            [256, 512, 1024, side]
              .toSorted((a, b) => a - b)
              .map((size) => (
                <button
                  type="button"
                  key={size}
                  aria-pressed={draft.size === size}
                  onClick={() => {
                    change({ size });
                  }}
                >
                  {size} × {size}
                </button>
              ))}
          {tool === "Cutout" && (
            <>
              <label>
                Remove{" "}
                <input
                  type="color"
                  value={draft.color}
                  onChange={(e) => {
                    change({
                      color: e.target.value,
                      tolerance: draft.tolerance || 32,
                    });
                  }}
                />
              </label>
              <label>
                Tolerance {draft.tolerance}
                <input
                  type="range"
                  max={255}
                  value={draft.tolerance}
                  onChange={(e) => {
                    change({ tolerance: Number(e.target.value) });
                  }}
                />
              </label>
            </>
          )}
          {tool === "Alpha" && (
            <label>
              Alpha cutoff {draft.cutoff}
              <input
                type="range"
                max={255}
                value={draft.cutoff}
                onChange={(e) => {
                  change({ cutoff: Number(e.target.value) });
                }}
              />
            </label>
          )}
          {tool === "Eraser" && (
            <label>
              Brush {brush} px
              <input
                type="range"
                min={8}
                max={180}
                value={brush}
                onChange={(e) => {
                  setBrush(Number(e.target.value));
                }}
              />
            </label>
          )}
          <button
            type="button"
            onClick={() => {
              setIndex(0);
              setMode("After");
            }}
          >
            Reset
          </button>
        </div>
      )}
      <EditorDock
        hd
        active={tool}
        choose={(next) => {
          setActual(false);
          setTool(next);
          setMode("After");
        }}
      />
    </div>
  );
}
