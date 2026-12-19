import { buttonVariants } from "@gameartcraft/ui/components/button";
import { ClientOnly } from "@tanstack/react-router";
import {
  Download,
  Grid2X2,
  RotateCcw,
  Undo2,
  Redo2,
  Upload,
} from "lucide-react";
import { useEffect, useState, useRef, useMemo } from "react";
import type { PointerEvent } from "react";

import Crosshair from "../components/Crosshair";
import { IntegerZoom } from "../components/integer-zoom/integer-zoom";
import SplitFlapText from "../components/SplitFlapText";
import { ThresholdSlider } from "../components/threshold-slider/threshold-slider";
import { DitherUpload } from "../components/uicapsule/dither-upload/dither-upload";
import { useStaticMotion } from "../motion/motion-control";
import { EditorDock } from "./editor-dock";
import type { Tool } from "./editor-dock";
import { HdEditor } from "./hd-editor";
import { applyTools, defaults, frameImage } from "./pixel-tools";
import type { Settings } from "./pixel-tools";
import { StudioInspector } from "./studio-inspector";

const steps = [1, 2, 4, 8, 16];
interface Point {
  x: number;
  y: number;
}
interface Stroke {
  pixels: Set<number>;
  last: Point;
}
const directions: Partial<Record<string, Point>> = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
};

function stamp(stroke: Stroke, to: Point, width: number) {
  const { x: fromX, y: fromY } = stroke.last;
  const length = Math.max(1, Math.abs(to.x - fromX), Math.abs(to.y - fromY));
  for (let n = 0; n <= length; n += 1) {
    const px = Math.round(fromX + ((to.x - fromX) * n) / length);
    const py = Math.round(fromY + ((to.y - fromY) * n) / length);
    const start = -Math.floor(width / 2);
    for (let x = start; x < start + width; x += 1) {
      for (let y = start; y < start + width; y += 1) {
        if (px + x >= 0 && px + x < 32 && py + y >= 0 && py + y < 32) {
          stroke.pixels.add((py + y) * 32 + px + x);
        }
      }
    }
  }
  stroke.last = to;
}

const ramps = [
  { name: "Original", colors: [] },
  {
    name: "Jade",
    colors: [
      "#101d1d",
      "#174039",
      "#186052",
      "#208a66",
      "#3bb78a",
      "#7adfb4",
      "#b7f9cb",
      "#f6ffe2",
    ],
  },
  {
    name: "Ember",
    colors: [
      "#271a21",
      "#512032",
      "#90312b",
      "#c14d2d",
      "#ee7838",
      "#fbab4d",
      "#ffdb89",
      "#fff3dc",
    ],
  },
  {
    name: "Orchid",
    colors: [
      "#190e27",
      "#45205d",
      "#753483",
      "#ac489d",
      "#d566b6",
      "#f494ca",
      "#ffbddd",
      "#fff5f9",
    ],
  },
  {
    name: "Silver",
    colors: [
      "#131313",
      "#303030",
      "#444444",
      "#6a6a6a",
      "#999999",
      "#bbbbbb",
      "#dddddd",
      "#ffffff",
    ],
  },
];
function remap(source: ImageData, colors: string[]) {
  const frame = new ImageData(new Uint8ClampedArray(source.data), 32, 32);
  const palette = colors.map((hex) =>
    [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16))
  );
  const pixels = frame.data;
  for (let i = 0; i < pixels.length; i += 4) {
    const level = Math.floor(
      (pixels[i] * 0.299 + pixels[i + 1] * 0.587 + pixels[i + 2] * 0.114) / 32
    );
    const colour = palette[level];
    pixels.set(colour, i);
  }
  return frame;
}
function splitFrame(source: ImageData, edited: ImageData, column: number) {
  const frame = new ImageData(new Uint8ClampedArray(edited.data), 32, 32);
  for (let y = 0; y < 32; y += 1) {
    const offset = y * 128;
    frame.data.set(source.data.subarray(offset, offset + column * 4), offset);
  }
  return frame;
}

function editedFrame(
  source: ImageData,
  removed: Set<number>,
  cutoff: number | null
) {
  const frame = new ImageData(new Uint8ClampedArray(source.data), 32, 32);
  for (let i = 0; i < 1024; i += 1) {
    const offset = i * 4 + 3;
    if (removed.has(i)) {
      frame.data[offset] = 0;
    } else if (cutoff !== null) {
      frame.data[offset] = frame.data[offset] >= cutoff ? 255 : 0;
    }
  }
  return frame;
}
function renderPng(
  frame: ImageData,
  size: number,
  height = size,
  framing = "Pad"
) {
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return null;
  }
  ctx.putImageData(frame, 0, 0);
  if (size === 32 && height === 32) {
    return canvas.toDataURL();
  }
  const large = document.createElement("canvas");
  large.width = size;
  large.height = height;
  const output = large.getContext("2d");
  if (!output) {
    return null;
  }
  output.imageSmoothingEnabled = false;
  const side =
    framing === "Pad" ? Math.min(size, height) : Math.max(size, height);
  output.drawImage(
    canvas,
    Math.floor((size - side) / 2),
    Math.floor((height - side) / 2),
    side,
    side
  );
  return large.toDataURL();
}

function useImage(src: string) {
  const [loaded, setLoaded] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    const image = new Image();
    const load = () => {
      setLoaded(image);
    };
    image.addEventListener("load", load);
    image.src = src;
    return () => {
      image.removeEventListener("load", load);
    };
  }, [src]);
  return loaded;
}

function locate(event: PointerEvent<HTMLButtonElement>) {
  const box = event.currentTarget.getBoundingClientRect();
  return {
    x: Math.min(
      31,
      Math.max(0, Math.floor(((event.clientX - box.left) * 32) / box.width))
    ),
    y: Math.min(
      31,
      Math.max(0, Math.floor(((event.clientY - box.top) * 32) / box.height))
    ),
  };
}

function Editor({ name, imageUrl }: { name: string; imageUrl: string }) {
  const image = useImage(imageUrl);
  const [settings, setSettings] = useState(defaults);
  const source = useMemo(() => image && frameImage(image, defaults), [image]);
  const src = useMemo(
    () =>
      imageUrl.startsWith("blob:") && source
        ? (renderPng(source, 32) ?? imageUrl)
        : imageUrl,
    [imageUrl, source]
  );
  const framed = useMemo(
    () => image && frameImage(image, settings),
    [image, settings]
  );
  const prepared = useMemo(
    () => framed && applyTools(framed, settings),
    [framed, settings]
  );
  const [redo, setRedo] = useState<Set<number>[]>([]);

  const still = useStaticMotion();
  const [scale, setScale] = useState(8);
  const [size, setSize] = useState(32);
  const [height, setHeight] = useState(32);
  const [tool, setTool] = useState<Tool>("Inspect");
  const [grid, setGrid] = useState(true);
  const [erase, setErase] = useState(false);
  const [original, setOriginal] = useState(false);
  const [alpha, setAlpha] = useState<number | null>(null);
  const [history, setHistory] = useState<Set<number>[]>([]);
  const [cursor, setCursor] = useState({ x: 16, y: 16 });
  const stroke = useRef<Stroke | null>(null);
  const removed = history.at(-1);
  const [brushSize, setBrushSize] = useState(1);
  const [palette, setPalette] = useState(ramps[0]);
  const [split, setSplit] = useState(false);
  const [divider, setDivider] = useState(16);
  const [matte, setMatte] = useState("checker");
  const board = useRef<HTMLDivElement>(null);
  const changed =
    settings !== defaults ||
    alpha !== null ||
    removed !== undefined ||
    palette.colors.length > 0;
  const toned = useMemo(
    () =>
      prepared && palette.colors.length > 0
        ? remap(prepared, palette.colors)
        : prepared,
    [palette, prepared]
  );
  const before = useMemo(
    () => (toned && removed ? editedFrame(toned, removed, null) : toned),
    [toned, removed]
  );
  const edited = useMemo(
    () =>
      before && alpha !== null ? editedFrame(before, new Set(), alpha) : before,
    [before, alpha]
  );
  const alphaInput = useMemo(
    () => (before && before !== source ? (renderPng(before, 32) ?? src) : src),
    [before, source, src]
  );
  const output = useMemo(
    () => (edited && changed ? (renderPng(edited, 32) ?? src) : src),
    [edited, changed, src]
  );
  const preview = useMemo(() => {
    if (original) {
      return src;
    }
    if (split && source && edited) {
      return renderPng(splitFrame(source, edited, divider), 32) ?? output;
    }
    return output;
  }, [original, src, split, source, edited, divider, output]);
  const url = useMemo(() => {
    if (size === 32 && height === 32) {
      return output;
    }
    return edited
      ? (renderPng(edited, size, height, settings.framing) ?? output)
      : output;
  }, [size, height, settings.framing, output, edited]);
  const [saved, setSaved] = useState<{
    settings: Settings;
    history: Set<number>[];
    palette: typeof palette;
    alpha: number | null;
    output: string;
    size: number;
    height: number;
  } | null>(null);
  function update(patch: Partial<Settings>) {
    setSettings({ ...settings, ...patch });
    setOriginal(false);
  }
  function start(point: Point) {
    setRedo([]);
    setCursor(point);
    const active = { last: point, pixels: new Set(removed) };
    stamp(active, point, brushSize);
    stroke.current = active;
    setHistory([...history.slice(-31), new Set(active.pixels)]);
  }
  function restore() {
    setHistory([]);
    setRedo([]);
    setSettings(defaults);
    setPalette(ramps[0]);
    setSplit(false);
    setDivider(16);
    setAlpha(null);
    setOriginal(false);
    setErase(false);
  }
  return (
    <div className="studio-body pixel-studio">
      <div className="workspace-title">
        <div>
          <a href="#library">Library</a> › Pixel art
          <strong>
            Edit {name} <span>Candidate</span>
          </strong>
        </div>
        <button
          type="button"
          onClick={() => {
            setOriginal(true);
            setSplit(false);
            setErase(false);
          }}
        >
          <img width={32} height={32} src={src} alt="" />
          Source · 32²
        </button>
      </div>
      <div className="stage">
        <div className="workspace-tools">
          <div className="segments">
            <button
              type="button"
              aria-pressed={original}
              onClick={() => {
                setOriginal(true);
                setSplit(false);
                setErase(false);
              }}
            >
              Before
            </button>
            <button
              type="button"
              aria-pressed={!original && !split}
              onClick={() => {
                setOriginal(false);
                setSplit(false);
                setErase(tool === "Eraser");
              }}
            >
              After
            </button>
            <button
              type="button"
              aria-pressed={split}
              onClick={() => {
                setOriginal(false);
                setSplit(true);
                setScale(8);
                setErase(false);
              }}
            >
              Split
            </button>
          </div>
          <div className="draft-state">
            <span>{changed ? "Editing draft" : "As prepared"}</span>
            <button
              type="button"
              aria-label="Undo eraser stroke"
              disabled={!removed}
              onClick={() => {
                if (removed) {
                  setRedo([...redo, removed]);
                }
                setHistory(history.slice(0, -1));
                setOriginal(false);
              }}
            >
              <Undo2 size={16} />
            </button>
            <button
              type="button"
              aria-label="Redo eraser stroke"
              disabled={!redo.length}
              onClick={() => {
                const next = redo.at(-1);
                if (next) {
                  setHistory([...history, next]);
                  setRedo(redo.slice(0, -1));
                  setOriginal(false);
                }
              }}
            >
              <Redo2 size={16} />
            </button>
            <button
              type="button"
              aria-label="Reset edits"
              disabled={!changed}
              onClick={restore}
            >
              <RotateCcw size={16} />
            </button>
          </div>
          <button
            type="button"
            aria-pressed={grid}
            onClick={() => {
              setGrid(!grid);
            }}
          >
            <Grid2X2 size={15} />
            Pixel grid
          </button>
        </div>
        <div className="artboard" ref={board} data-matte={matte}>
          {split && (
            <div className="wipe">
              <span style={{ left: divider * 8 }} />
              <input
                type="range"
                min="0"
                max="32"
                value={divider}
                onChange={(e) => {
                  setDivider(Number(e.target.value));
                }}
                aria-label="Original and edited split"
              />
            </div>
          )}
          <div className="surface-choices">
            {["checker", "light", "dark"].map((option) => (
              <button
                type="button"
                key={option}
                aria-label={`${option} background`}
                aria-pressed={option === matte}
                onClick={() => {
                  setMatte(option);
                }}
                data-surface={option}
              />
            ))}
          </div>
          {!still && erase && (
            <Crosshair
              containerRef={board}
              color="#1fd6a0"
              hideCursor={false}
              showCoordinates={false}
              targetEffect="none"
              clickPulse={false}
              gap={8}
              smoothing={0}
            />
          )}
          <div className="magnification">
            {still ? (
              `${scale}×`
            ) : (
              <SplitFlapText
                text={`${scale}X`}
                loop={false}
                intro={false}
                fontSize={20}
                padTo={3}
                flipsPerChar={2}
                flipDuration={0.06}
                stagger={0.015}
              />
            )}
          </div>
          <ClientOnly
            fallback={<img src={src} width={256} height={256} alt={name} />}
          >
            <IntegerZoom
              src={preview}
              alt={name}
              scale={scale}
              steps={steps}
              showGrid={grid}
              gridThreshold={2}
              onScaleChange={(value) => {
                setScale(value);
                setSplit(false);
                setErase(false);
              }}
              viewportClassName="studio-viewport"
            />
          </ClientOnly>
          {erase && (
            <button
              type="button"
              className="brush"
              aria-label="Erase pixels with arrow keys and Space"
              onPointerDown={(event) => {
                if (!event.isPrimary || event.button !== 0) {
                  return;
                }
                event.currentTarget.setPointerCapture(event.pointerId);
                start(locate(event));
              }}
              onPointerMove={(event) => {
                const point = locate(event);
                setCursor(point);
                if (
                  !stroke.current ||
                  !event.currentTarget.hasPointerCapture(event.pointerId)
                ) {
                  return;
                }
                stamp(stroke.current, point, brushSize);
                const next = new Set(stroke.current.pixels);
                setHistory((previous) => [...previous.slice(0, -1), next]);
              }}
              onLostPointerCapture={() => {
                stroke.current = null;
              }}
              onKeyDown={(event) => {
                const delta = directions[event.key];
                if (delta) {
                  event.preventDefault();
                  setCursor({
                    x: Math.min(31, Math.max(0, cursor.x + delta.x)),
                    y: Math.min(31, Math.max(0, cursor.y + delta.y)),
                  });
                }
              }}
              onClick={(event) => {
                if (event.detail === 0) {
                  start(cursor);
                  stroke.current = null;
                }
              }}
            >
              <span
                style={{
                  left: (cursor.x - Math.floor(brushSize / 2)) * 8,
                  top: (cursor.y - Math.floor(brushSize / 2)) * 8,
                  width: brushSize * 8,
                  height: brushSize * 8,
                }}
              />
            </button>
          )}
        </div>
        <div className="compare-rail">
          <strong>{original ? "Before" : "After"} · 32 × 32</strong>
          <span>{erase ? `Erase · X ${cursor.x} Y ${cursor.y}` : "Zoom"}</span>
        </div>
      </div>
      <EditorDock
        active={tool}
        choose={(next) => {
          setTool(next);
          setErase(next === "Eraser");
          if (next === "Eraser") {
            setScale(8);
            setOriginal(false);
            setSplit(false);
          }
        }}
      />
      <div className="bench">
        {["Inspect", "Grid", "Cutout", "Variant"].includes(tool) && (
          <div className="tool-panel">
            <h3>{tool}</h3>{" "}
            <StudioInspector
              tool={tool}
              settings={settings}
              source={framed}
              edited={edited}
              palette={palette.colors}
              update={update}
              actualSize={() => {
                setScale(1);
                setSplit(false);
                setErase(false);
              }}
            />
          </div>
        )}
        <div
          hidden={tool !== "Palette" && tool !== "Eraser"}
          className="colour-tools"
        >
          <h3>{tool}</h3>
          <div hidden={tool !== "Palette"} className="ramp-list">
            {ramps.map((ramp) => (
              <button
                key={ramp.name}
                aria-label={`${ramp.name} palette`}
                type="button"
                aria-pressed={ramp === palette}
                title={ramp.name}
                onClick={() => {
                  setPalette(ramp);
                  setOriginal(false);
                }}
              >
                {ramp.colors.length === 0 ? (
                  <RotateCcw size={16} />
                ) : (
                  ramp.colors
                    .slice(2, 7)
                    .map((color) => (
                      <span key={color} style={{ background: color }} />
                    ))
                )}
              </button>
            ))}
          </div>
          <div hidden={tool !== "Eraser"} className="brush-options">
            <span>Brush</span>
            {[1, 2, 4].map((width) => (
              <button
                type="button"
                key={width}
                aria-pressed={width === brushSize}
                onClick={() => {
                  setBrushSize(width);
                  setScale(8);
                  setOriginal(false);
                  setSplit(false);
                  setErase(true);
                }}
              >
                {width} px
              </button>
            ))}
          </div>
        </div>
        <div hidden={tool !== "Alpha"} id="alpha">
          <h3>Alpha cleanup</h3>
          <ThresholdSlider
            mode="alpha"
            src={alphaInput}
            alt={name}
            value={alpha ?? 72}
            scale={2}
            label="Alpha threshold"
            min={1}
            sourceLabel="Input"
            resultLabel="Preview"
            onValueChange={(value) => {
              setAlpha(value);
              setOriginal(false);
            }}
          />
          <button
            type="button"
            onClick={() => {
              setAlpha(alpha === null ? 72 : null);
              setOriginal(false);
            }}
          >
            {alpha === null ? "Apply preview" : "Restore alpha"}
          </button>
        </div>
        <div id="export">
          <div className="output-file">
            <img src={url} width={64} height={64} alt={name} />
            <div>
              <h3>{name}.png</h3>
              <small>
                RGBA · {size} × {height}
              </small>
            </div>
          </div>
          <fieldset hidden={tool !== "Scale"}>
            <legend className="sr-only">Export dimensions</legend>
            {[32, 64, 96, 128].map((n) => (
              <label key={n}>
                <input
                  type="radio"
                  name="size"
                  checked={size === n && height === n}
                  onChange={() => {
                    setSize(n);
                    setHeight(n);
                  }}
                />
                {n} × {n}
              </label>
            ))}
          </fieldset>
          <details hidden={tool !== "Scale"} className="target-size">
            <summary>Custom size · {settings.framing}</summary>
            <div>
              {["Width", "Height"].map((label) => (
                <label key={label}>
                  {label}
                  <input
                    type="number"
                    min={1}
                    max={128}
                    value={label === "Width" ? size : height}
                    onChange={(e) => {
                      const value = Math.max(
                        1,
                        Math.min(128, Math.round(Number(e.target.value)))
                      );
                      if (label === "Width") {
                        setSize(value);
                      } else {
                        setHeight(value);
                      }
                    }}
                  />
                </label>
              ))}
            </div>
          </details>
          <a
            href={url}
            download={`${name}-${size}${height === size ? "" : `x${height}`}.png`}
            className={buttonVariants({ className: "download-button" })}
          >
            <Download size={16} />
            {imageUrl.startsWith("blob:")
              ? "Download PNG"
              : "Download sample PNG"}
          </a>
          <div className="versions">
            <button
              type="button"
              onClick={() => {
                setSaved({
                  settings,
                  history,
                  palette,
                  alpha,
                  output,
                  size,
                  height,
                });
              }}
            >
              Save revision
            </button>
            {saved && (
              <button
                type="button"
                onClick={() => {
                  restore();
                  setSettings(saved.settings);
                  setHistory(saved.history);
                  setPalette(saved.palette);
                  setAlpha(saved.alpha);
                  setSize(saved.size);
                  setHeight(saved.height);
                }}
              >
                <img width={22} height={22} src={saved.output} alt="" />
                Restore
              </button>
            )}
          </div>
          <a href="#library">← Choose another sprite</a>
        </div>
      </div>
    </div>
  );
}

export function SpriteStudio({
  name,
  path,
  hd,
  setHd,
}: {
  name: string;
  path: string;
  hd: boolean;
  setHd: (value: boolean) => void;
}) {
  const still = useStaticMotion();
  const [drop, setDrop] = useState(false);
  const [file, setFile] = useState<{ name: string; url: string } | null>(null);
  const [error, setError] = useState("");
  const url = file?.url ?? "";
  useEffect(
    () => () => {
      if (url) {
        URL.revokeObjectURL(url);
      }
    },
    [url]
  );
  const request = useRef(0);
  async function importPng(next: File) {
    request.current += 1;
    const id = request.current;
    const object = URL.createObjectURL(next);
    const image = new Image();
    image.src = object;
    try {
      await image.decode();
    } catch {
      URL.revokeObjectURL(object);
      if (id === request.current) {
        setError("Could not open this PNG.");
      }
      return;
    }
    if (id !== request.current) {
      URL.revokeObjectURL(object);
      return;
    }
    setError("");
    setFile({ name: next.name, url: object });
    setHd(false);
    setDrop(false);
  }

  return (
    <section id="zoom" className="studio" data-still={still}>
      <div className="studio-step" aria-hidden="true">
        {Array.from({ length: 48 }, (_, n) => (
          <i key={n} />
        ))}
      </div>
      <header>
        <div>
          <h2>
            Pixel workshop<span>.</span>
          </h2>
        </div>
        <div>
          <div className="file-actions">
            <button
              type="button"
              aria-pressed={hd}
              onClick={() => {
                setHd(true);
              }}
            >
              HD art
            </button>
            <button
              type="button"
              aria-pressed={!hd}
              onClick={() => {
                setHd(false);
              }}
            >
              Pixel art
            </button>
            <button
              type="button"
              aria-expanded={drop}
              onClick={() => {
                setDrop(!drop);
              }}
            >
              <Upload size={15} />
              Import PNG
            </button>
            {url && (
              <button
                type="button"
                onClick={() => {
                  request.current += 1;
                  setFile(null);
                }}
              >
                Back to sample
              </button>
            )}
          </div>
          {error && <span role="alert">{error}</span>}
        </div>
      </header>
      {drop && (
        <div className="drop-file">
          <DitherUpload
            accept="image/png"
            hint="Local only · Fit a PNG to the 32 × 32 pixel grid"
            onFiles={(files) => {
              if (files.length) {
                void importPng(files[0]);
              }
            }}
          />
        </div>
      )}
      <div className="editor-shell" hidden={!hd}>
        <HdEditor />
      </div>
      <div className="editor-shell" hidden={hd}>
        <Editor
          key={url}
          name={url && file ? file.name.replace(/\.png$/iu, "") : name}
          imageUrl={url || `/art/${path}.png`}
        />
      </div>
    </section>
  );
}
