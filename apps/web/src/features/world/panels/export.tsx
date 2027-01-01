import { Button } from "@gameartcraft/ui/components/button";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { Check, File, Folder, TriangleAlert } from "lucide-react";
import { useEffect, useRef } from "react";

import { here } from "../choices";
import { delivery, FORMATS, plumage, taps } from "../engine-state";
import type { Format } from "../engine-state";
import { HarbourPad } from "../harbour-pad";
import { Owl, usePlumage } from "../owl";
import { useShared } from "../state";
import { pixelSize } from "../use-walk";

const formats: Record<
  Format,
  { folder: string; files: string[]; note: string; planned?: string }
> = {
  PNG: {
    folder: "academy/",
    files: ["courier-owl.png", "astronomer.png", "cauldron.png"],
    note: "One PNG per item",
  },
  Sheet: {
    folder: "academy/sheets/",
    files: ["courier-owl-fly.png", "courier-owl-fly.json"],
    note: "12 frames",
    planned: "JSON planned",
  },
  "Godot 4": {
    folder: "academy/godot/",
    files: ["courier_owl.tres", "academy_tiles.tres", "courier-owl-fly.png"],
    note: "SpriteFrames and TileSet",
  },
  Aseprite: {
    folder: "academy/aseprite/",
    files: ["courier-owl.aseprite"],
    note: "Two clips",
    planned: "Aseprite planned",
  },
};

/** Clicks on the harbour; the scene knows who stands there. */
function useTaps() {
  useEffect(() => {
    const tap = ({ clientX, clientY, target }: MouseEvent) => {
      const isSky =
        here.state === "export" &&
        target instanceof Element &&
        target.closest(".walk") !== null &&
        target.closest("a, button, .panel, .gateway") === null;
      if (isSky) {
        const size = pixelSize();
        taps.push([clientX / size, clientY / size]);
      }
    };
    window.addEventListener("click", tap);
    return () => {
      window.removeEventListener("click", tap);
    };
  }, []);
}

/** What leaves the app: the folder, then the receipt. */
export function Export() {
  const root = useRef<HTMLDivElement>(null);
  const { format, newest, delivered } = useShared(delivery, (state) => state);
  const isFresh = newest === delivered;
  const { folder, files, note, planned } = formats[format];
  const latest = plumage(newest, usePlumage());

  /** The art leaves through the upper edge of the panel, towards the pier. */
  const send = (next: { format?: Format; delivered?: number }) => {
    const box = root.current?.getBoundingClientRect();
    const size = pixelSize();
    delivery.setState((state) => ({
      ...state,
      ...next,
      sent: state.sent + 1,
      from: box ? [(box.left + box.width * 0.35) / size, box.top / size] : null,
    }));
  };
  useTaps();

  return (
    <div className="surface parcel" ref={root}>
      <HarbourPad />
      <ToggleGroup
        aria-label="Export format"
        onValueChange={([next]) => {
          const chosen = FORMATS.find((name) => name === next);
          if (chosen) {
            send({ format: chosen });
          }
        }}
        value={[format]}
      >
        {FORMATS.map((name) => (
          <ToggleGroupItem key={name} value={name}>
            {name}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <div aria-live="polite" className="well files">
        <p>
          <Folder aria-hidden="true" size={16} />
          {folder}
        </p>
        <ul key={format}>
          {files.map((file, index) => (
            <li key={file}>
              <File aria-hidden="true" size={16} />
              {file}
              {index === 0 && !isFresh ? <em>Out of date</em> : null}
            </li>
          ))}
        </ul>
      </div>
      <div className="turns-row">
        <span className="newest" key={newest}>
          <Owl {...latest} scale={1} />
        </span>
        <p className={isFresh ? "receipt" : "receipt is-stale"}>
          {isFresh ? (
            <Check aria-hidden="true" size={16} strokeWidth={3} />
          ) : (
            <TriangleAlert aria-hidden="true" size={16} />
          )}
          <span>
            {isFresh ? note : "Newer owl"}
            {planned === undefined ? null : (
              <>
                <br />
                {planned}
              </>
            )}
          </span>
        </p>
        <Button
          onClick={() => {
            if (isFresh) {
              delivery.setState((state) => ({
                ...state,
                newest: state.newest + 1,
              }));
            } else {
              send({ delivered: newest });
            }
          }}
          variant="secondary"
        >
          {isFresh ? "Change the owl" : "Deliver again"}
        </Button>
      </div>
    </div>
  );
}
