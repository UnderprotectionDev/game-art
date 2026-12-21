import { useCallback, useEffect, useRef, useState } from "react";

import { Loader } from "../components/loader/loader";
import { useStaticMotion } from "../motion/motion-control";
import {
  cartridgeArt,
  compactCartridgeArt,
  compactMonitorArt,
  compactMonitorQuery,
  compactMonitorSky,
  monitorArt,
  monitorSky,
} from "./monitor-art";

import "./intro.css";

const sessionKey = "gac-intro-v3";
const sharedFiles = [
  "/art/logo.svg",
  ...[1, 2, 3, 4].map((n) => `/art/emberwood/${n}-large.png`),
];
const compactFiles = [
  ...sharedFiles,
  compactMonitorArt,
  compactMonitorSky,
  compactCartridgeArt,
];
const desktopFiles = [...sharedFiles, monitorArt, monitorSky, cartridgeArt];
function hasPlayed() {
  try {
    return sessionStorage.getItem(sessionKey) !== null;
  } catch {
    return false;
  }
}
function remember() {
  try {
    sessionStorage.setItem(sessionKey, "seen");
  } catch {
    /* Storage may be disabled. */
  }
}

export function Intro({
  replay,
  sprite,
  onReady,
}: {
  replay: boolean;
  sprite: string;
  onReady: () => void;
}) {
  const still = useStaticMotion();
  const [phase, setPhase] = useState(() =>
    replay || !hasPlayed() ? "loading" : "done"
  );
  const files =
    typeof window !== "undefined" &&
    window.matchMedia(compactMonitorQuery).matches
      ? compactFiles
      : desktopFiles;
  const dialog = useRef<HTMLDialogElement>(null);
  const open = !still && phase !== "done";
  const skip = useCallback(() => {
    remember();
    setPhase("done");
  }, []);
  useEffect(() => {
    const node = dialog.current;
    let timer: number | undefined;
    if (open && node) {
      node.showModal();
      timer = window.setTimeout(skip, 4200);
    }
    return () => {
      window.clearTimeout(timer);
      node?.close();
    };
  }, [open, skip]);
  if (!open) {
    return null;
  }
  return (
    <dialog
      ref={dialog}
      className="boot-screen"
      aria-label="GameArtCraft startup"
      data-phase={phase}
      onCancel={skip}
    >
      <div className="boot-header">
        <span>GameArtCraft</span>
        <button type="button" onClick={skip}>
          Skip <kbd aria-hidden="true">Esc</kbd>
        </button>
      </div>
      <div
        className="boot-shell"
        onAnimationEnd={(event) => {
          if (event.animationName === "gac-unseal") {
            skip();
            onReady();
          }
        }}
      >
        <div className="boot-deck">
          <div className="boot-tray">
            <div className="boot-stack">
              <div className="boot-cart cart-left" aria-hidden="true">
                <span>ITEMS</span>
                <img alt="" src="/art/items/05.png" />
              </div>
              <div className="boot-cart cart-right" aria-hidden="true">
                <span>MAGIC</span>
                <img alt="" src="/art/items/07.png" />
              </div>
              <div className="boot-cart cart-front">
                {phase === "loading" ? (
                  <Loader
                    className="cart-label"
                    fullscreen={false}
                    hideSkip
                    logoSrc="/art/logo.svg"
                    dotPitch={2}
                    track={files}
                    chaseDuration={0.91}
                    holdMs={100}
                    onDone={() => {
                      setPhase("insert");
                    }}
                  />
                ) : (
                  <>
                    <span>100%</span>
                    <img className="loaded-mark" alt="" src="/art/logo.svg" />
                  </>
                )}
              </div>
            </div>
          </div>
          <div className="boot-slot" aria-hidden="true">
            <i />
            <i />
          </div>
          <div className="boot-light" aria-hidden="true" />
        </div>
        <div className="boot-readout" aria-hidden="true">
          <img src={`/art/${sprite}.png`} width={32} height={32} alt="" />
          <span>
            {phase === "loading" ? "Loading cartridge" : "Cartridge ready"}
          </span>
          <b />
        </div>
      </div>
    </dialog>
  );
}
