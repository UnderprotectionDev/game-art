// OriginKit footer-02, adapted from diip3sh/sections (section 21).
import { RotateCcw } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";

import { useOnScreen } from "../components/job-lanes/use-on-screen";
import { useStaticMotion } from "../motion/motion-control";

const DitheredLogo = lazy(async () => {
  const { DitheredLogo: Logo } = await import("../components/ui/dithered-logo");
  return { default: Logo };
});
const Tetris = lazy(
  async () => await import("../components/ui/footer-02/tetris")
);
const MagneticButton = lazy(async () => {
  const { MagneticButton: Button } =
    await import("../components/magnetic-button/magnetic-button");
  return { default: Button };
});

const ivory = ["#fdf9ed"];
const columns = [
  {
    title: "Create",
    links: [
      ["Candidates", "compare"],
      ["Prompt edit", "edit"],
      ["Poses", "pose"],
    ],
  },
  {
    title: "Refine",
    links: [
      ["Palette", "colour"],
      ["HD art", "hd"],
      ["Try editor", "zoom"],
    ],
  },
  {
    title: "Save",
    links: [
      ["Local gallery", "library"],
      ["Generation", "generate"],
      ["Downloads", "/downloads/"],
    ],
  },
];

interface Souvenir {
  path: string;
  name: string;
}
export function Footer02({
  sprites,
  selected,
}: {
  sprites: readonly Souvenir[];
  selected: Souvenir;
}) {
  const reveal = useRef<HTMLDivElement>(null);
  const edge = useRef<HTMLDivElement>(null);
  const [fits, setFits] = useState(false);
  const atEnd = useOnScreen(edge);
  const inView = useOnScreen(reveal);
  useEffect(() => {
    const footer = reveal.current;

    const measure = () => {
      // Reserve room for the header when the user reverses direction.
      if (footer) {
        setFits(footer.offsetHeight + 80 <= window.innerHeight);
      }
    };
    const observer = new ResizeObserver(measure);
    if (footer) {
      observer.observe(footer);
    }
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("resize", measure);
      observer.disconnect();
    };
  }, []);
  const still = useStaticMotion();
  const sticky = fits && !still;
  // Sticky content intersects the viewport even behind the panorama.
  const visible = sticky ? atEnd : inView;
  const [round, setRound] = useState(0);
  return (
    <>
      <div ref={edge} className="footer-edge" aria-hidden="true" />
      <div ref={reveal} className="footer-reveal" data-sticky={sticky}>
        <footer id="download">
          <div className="footer-top">
            <div className="footer-brand">
              <a href="#top">
                {visible && !still ? (
                  <Suspense
                    fallback={
                      <img src="/art/logo.svg" alt="" width={96} height={96} />
                    }
                  >
                    <DitheredLogo
                      imageSrc="/art/logo.svg"
                      particleColor="#fdf9ed"
                      gridSize={52}
                      scale={0.95}
                      blur={0}
                      className="size-24 shrink-0"
                    />
                  </Suspense>
                ) : (
                  <img src="/art/logo.svg" alt="" width={96} height={96} />
                )}
                GameArtCraft
              </a>
              <p>
                Game art for macOS
                <br />
                Apple silicon
              </p>
              <div className="footer-actions">
                <a href="#top">Back to top ↑</a>
                {visible && !still && (
                  <Suspense fallback={null}>
                    <MagneticButton
                      zoneSize={46}
                      className="size-9 p-0 text-white"
                      background="#363636"
                      aria-label="Drop blocks again"
                      onClick={() => {
                        setRound(round + 1);
                      }}
                    >
                      <RotateCcw size={15} />
                    </MagneticButton>
                  </Suspense>
                )}
              </div>
            </div>
            <nav aria-label="Footer">
              {columns.map(({ title, links }) => (
                <div key={title}>
                  <small>{title}</small>
                  {links.map(([label, id]) => (
                    <a href={id.startsWith("/") ? id : `#${id}`} key={id}>
                      {label}
                    </a>
                  ))}
                </div>
              ))}
            </nav>
          </div>
          <div className="souvenirs" aria-hidden="true">
            {[
              ...sprites.filter((asset) => asset.path !== selected.path),
              selected,
            ].map((asset) => (
              <img
                key={asset.path}
                alt=""
                src={`/art/${asset.path}.png`}
                width={32}
                height={32}
              />
            ))}
          </div>
          <div className="blocks" aria-hidden="true">
            {visible && (
              <Suspense fallback={null}>
                <Tetris
                  key={round}
                  paused={still}
                  boardColor="#212121"
                  colors={ivory}
                  cellSize={17}
                  gap={0}
                  rounded={20}
                  dropSpeed={3.5}
                  movement={2}
                  startFilled
                />
              </Suspense>
            )}
          </div>
        </footer>
      </div>
    </>
  );
}
