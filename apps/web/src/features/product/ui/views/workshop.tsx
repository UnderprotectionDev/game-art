import { buttonVariants } from "@gameartcraft/ui/components/button-variants";
import { useHydrated } from "@tanstack/react-router";
import { ArrowRight, Download } from "lucide-react";
import {
  lazy,
  Suspense,
  useEffect,
  useState,
  useRef,
  useSyncExternalStore,
} from "react";

import { ScrambleLabel } from "../components/scramble-label/scramble-label";
import { useStaticMotion } from "../motion/motion-control";
import { catalogue } from "./collections";
import { flyToEditor } from "./sprite-flight";
import { useNearViewport } from "./use-near-viewport";

const DraggableGrid = lazy(
  async () => await import("../components/draggable-grid/draggable-grid")
);
const RewriteDiff = lazy(async () => await import("../components/RewriteDiff"));
const AutoAdvanceTabs = lazy(async () => {
  const { AutoAdvanceTabs: Tabs } =
    await import("../components/auto-advance-tabs/auto-advance-tabs");
  return { default: Tabs };
});

export function Variation() {
  const [review, setReview] = useState("Preview");
  const still = useStaticMotion();
  const surf = review !== "Rejected";
  const resultLabel = surf ? "Surfboard added" : "Unchanged van";
  const poses = [
    {
      title: surf ? "Surf" : "Original",
      art: surf ? 1 : 0,
      label: review === "Preview" ? "Proposed surfboard" : resultLabel,
    },
    { title: "Reference", art: 0, label: "Original van" },
    { title: "Rear view", art: 3, label: "Rear of van" },
    { title: "Side view", art: 2, label: "Van from the side" },
  ]
    .filter((item) => surf || item.title !== "Reference")
    .map(({ title, art, label }) => ({
      id: `pose-${art}`,
      title,
      content: (
        <img
          src={`/art/showcase/coupe-${art}.webp`}
          width={550}
          height={550}
          alt={label}
          loading="lazy"
        />
      ),
    }));
  const table = useRef<HTMLDivElement>(null);
  const region = useRef<HTMLElement>(null);
  const nearby = useNearViewport(region);
  const posePreview = <div className="pose-frame">{poses[0].content}</div>;
  function advance() {
    const tabs =
      table.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    if (tabs && tabs.length > 0) {
      const active = [...tabs].findIndex(
        (tab) => tab.getAttribute("aria-selected") === "true"
      );
      tabs[(active + 1) % tabs.length].click();
    }
  }
  return (
    <section className="variations" id="edit" data-still={still} ref={region}>
      <div className="turntable" ref={table} id="pose">
        <div className="coast-print" aria-hidden="true">
          <img src="/art/showcase/coast.webp" alt="" loading="lazy" />
          <span>Pacific Coast</span>
        </div>
        <Suspense fallback={posePreview}>
          {nearby ? (
            <AutoAdvanceTabs
              key={review}
              items={poses}
              label="Van angles"
              duration={5}
              activeWeight={1}
              progressSteps={18}
              panelClassName="pose-frame"
              className="turntable-views"
            />
          ) : (
            posePreview
          )}
        </Suspense>
        <button
          type="button"
          className="turn-dial"
          onClick={advance}
          aria-label="Next van view"
        >
          <ArrowRight size={20} />
        </button>
      </div>
      <div className="variation">
        <ScrambleLabel as="small" text="PNG reference + AI edit" />
        <h2>
          Pack the van.
          <br />
          Hit the coast.
        </h2>
        <p>
          Compare the original roof rack with a surfboard strapped on top. Keep
          the edit or send it back.
        </p>
        <Suspense fallback={<p>A yellow van with a turquoise surfboard.</p>}>
          {nearby ? (
            <RewriteDiff
              original="A yellow van."
              suggestion="A yellow van with a turquoise surfboard."
              className="edit-sample"
              title="Edit prompt"
              radius={6}
              duration={still ? 0 : 240}
              onChange={(value, remaining) => {
                if (remaining > 0) {
                  setReview("Preview");
                } else {
                  setReview(
                    value.includes("surfboard") ? "Accepted" : "Rejected"
                  );
                }
              }}
            />
          ) : (
            <p>A yellow van with a turquoise surfboard.</p>
          )}
        </Suspense>
      </div>
    </section>
  );
}
export function Panorama() {
  const hydrated = useHydrated();
  const [format, setFormat] = useState("1280 × 720");
  const [fit, setFit] = useState<"cover" | "contain">("cover");
  const [w, h] = format.split(" × ").map(Number);
  const art = useRef<HTMLImageElement>(null);
  async function download() {
    const image = art.current;
    if (!image) {
      return;
    }
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }
    const ratios = [w / image.naturalWidth, h / image.naturalHeight];
    const factor = fit === "cover" ? Math.max(...ratios) : Math.min(...ratios);
    const width = image.naturalWidth * factor;
    const height = image.naturalHeight * factor;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, (w - width) / 2, (h - height) / 2, width, height);
    const link = document.createElement("a");
    link.download = `Aqueduct-${w}x${h}.png`;
    link.href = canvas.toDataURL();
    link.click();
  }

  return (
    <section className="panorama" id="hd">
      <div>
        <ScrambleLabel as="small" text="HD artwork" />
        <h2>Beyond the grid.</h2>
        <p>
          Generate an HD backdrop without a pixel grid or palette lock. Fit the
          whole scene with transparent margins or crop it to fill the frame.
        </p>
      </div>
      <aside className="hd-tools" aria-label="HD delivery">
        <div className="hd-preview" style={{ aspectRatio: `${w}/${h}` }}>
          <img
            loading="lazy"
            style={{ objectFit: fit }}
            alt="HD export preview"
            src="/art/hd.webp"
          />
        </div>
        <select
          aria-label="HD dimensions"
          disabled={!hydrated}
          value={format}
          onChange={(e) => {
            setFormat(e.target.value);
          }}
        >
          {["1280 × 720", "1024 × 1024", "1920 × 1080"].map((label) => (
            <option key={label}>{label}</option>
          ))}
        </select>
        {(["contain", "cover"] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            disabled={!hydrated}
            aria-pressed={fit === mode}
            onClick={() => {
              setFit(mode);
            }}
          >
            {mode === "contain" ? "Fit" : "Fill"}
          </button>
        ))}
        <button
          type="button"
          disabled={!hydrated}
          className={buttonVariants({ className: "download-button" })}
          onClick={() => {
            void download();
          }}
        >
          <Download size={15} />
          Save HD PNG
        </button>
      </aside>
      <img
        ref={art}
        loading="lazy"
        alt="Sunlit aqueduct spanning a waterfall between red maples and snowy peaks"
        src="/art/hd.webp"
        width={2048}
        height={820}
      />
    </section>
  );
}

const tiles = catalogue.map((asset) => ({
  image: { src: `/art/${asset.path}.png`, alt: asset.name },
}));
type Sample = (typeof catalogue)[number];

const compactQuery = "(max-width: 700px)";
function watchWidth(update: () => void) {
  const media = window.matchMedia(compactQuery);
  media.addEventListener("change", update);
  return () => {
    media.removeEventListener("change", update);
  };
}

export function Library({ onSelect }: { onSelect: (asset: Sample) => void }) {
  const still = useStaticMotion();
  const region = useRef<HTMLElement>(null);
  const showGrid = useNearViewport(region);
  const compact = useSyncExternalStore(
    watchWidth,
    () => window.matchMedia(compactQuery).matches,
    () => false
  );
  const side = compact ? 116 : 200;
  const [keyboard, setKeyboard] = useState(false);
  const staticGrid = keyboard || still;
  const flyer = useRef<HTMLImageElement>(null);
  const flight = useRef<ReturnType<typeof flyToEditor> | null>(null);
  useEffect(() => {
    if (staticGrid) {
      flight.current?.kill();
    }
    return () => {
      flight.current?.kill();
    };
  }, [staticGrid]);
  function open(asset: Sample) {
    onSelect(asset);
    document
      .querySelector("#zoom")
      ?.scrollIntoView({ behavior: still ? "instant" : "smooth" });
  }
  return (
    <section
      id="library"
      className="asset-wall"
      aria-label="Sprite gallery"
      ref={region}
    >
      {staticGrid ? (
        <div className="asset-scroll">
          <div className="inventory">
            {catalogue.map((asset) => (
              <button
                key={asset.path}
                type="button"
                onClick={() => {
                  open(asset);
                }}
              >
                <img
                  src={`/art/${asset.path}.png`}
                  width={96}
                  height={96}
                  alt={asset.name}
                />
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          <button
            className="sr-only focus:not-sr-only"
            type="button"
            onClick={() => {
              setKeyboard(true);
            }}
          >
            Browse sprites by keyboard
          </button>
          <img
            alt=""
            aria-hidden="true"
            hidden
            ref={flyer}
            className="editor-flight"
          />
          <div className="drag-board">
            <Suspense fallback={null}>
              {showGrid && (
                <DraggableGrid
                  items={tiles}
                  columns={14}
                  imageWidth={side}
                  imageHeight={side}
                  rounded={3}
                  gap={compact ? 2 : 5}
                  enableWheel={false}
                  placeholderColor="transparent"
                  style={{ minWidth: 0, minHeight: 0 }}
                  onItemClick={(tile) => {
                    const asset = catalogue.find(
                      (entry) => `/art/${entry.path}.png` === tile.image?.src
                    );
                    if (asset) {
                      const copy = flyer.current;
                      const tileImage = copy?.parentElement?.querySelector(
                        `.drag-board img[src="/art/${asset.path}.png"]`
                      );
                      if (copy && tileImage) {
                        flight.current?.kill();
                        onSelect(asset);
                        copy.src = `/art/${asset.path}.png`;
                        flight.current = flyToEditor(
                          tileImage.getBoundingClientRect(),
                          copy
                        );
                        return;
                      }
                      open(asset);
                    }
                  }}
                />
              )}
            </Suspense>
          </div>
        </>
      )}
    </section>
  );
}

export function DownloadLink() {
  return (
    <a
      href="/downloads/"
      className={buttonVariants({ className: "download-button" })}
    >
      <Download size={18} />
      Download for macOS
    </a>
  );
}
