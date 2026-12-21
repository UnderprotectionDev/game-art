import { Upload } from "lucide-react";
import { lazy, Suspense, useEffect, useState, useRef } from "react";

import { useStaticMotion } from "../motion/motion-control";
import { useNearViewport } from "./use-near-viewport";

const DitherUpload = lazy(async () => {
  const module =
    await import("../components/uicapsule/dither-upload/dither-upload");
  return { default: module.DitherUpload };
});
const HdEditor = lazy(async () => {
  const { HdEditor: Editor } = await import("./hd-editor");
  return { default: Editor };
});
const PixelEditor = lazy(async () => await import("./pixel-editor"));

const hdPreview = (
  <img
    className="hd-placeholder"
    src="/art/showcase/koi-preview.webp"
    width={360}
    height={360}
    alt="Koi sample"
    loading="lazy"
    fetchPriority="low"
  />
);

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
  const region = useRef<HTMLElement>(null);
  const showEditor = useNearViewport(region);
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
    <section id="zoom" className="studio" data-still={still} ref={region}>
      <header>
        <div>
          <small className="chapter">04 / Try the editor</small>
          <h2>
            {hd ? "Prep a game asset" : "Edit a sprite"}
            <span>.</span>
          </h2>
          <p>
            {hd
              ? "Choose a sample. Check its edges on the grid, then export a transparent PNG."
              : "Select a palette or erase stray pixels. Export your sprite at the scale you need."}
          </p>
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
          <Suspense fallback={<output>Loading PNG import…</output>}>
            <DitherUpload
              accept="image/png"
              hint="Local only · Fit a PNG to the 32 × 32 pixel grid"
              onFiles={(files) => {
                if (files.length) {
                  void importPng(files[0]);
                }
              }}
            />
          </Suspense>
        </div>
      )}
      <div className="editor-shell" hidden={!hd}>
        <Suspense fallback={hdPreview}>
          {showEditor ? <HdEditor /> : hdPreview}
        </Suspense>
      </div>
      <div className="editor-shell" hidden={hd}>
        <Suspense fallback={<output>Loading pixel editor…</output>}>
          {(showEditor || !hd) && (
            <PixelEditor
              key={url || path}
              name={url && file ? file.name.replace(/\.png$/iu, "") : name}
              imageUrl={url || `/art/${path}.png`}
            />
          )}
        </Suspense>
      </div>
    </section>
  );
}
