import { Button } from "@gameartcraft/ui/components/button";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { Check, File, Folder, TriangleAlert } from "lucide-react";
import { useState } from "react";

import { change, play } from "../choices";

const formats = [
  {
    name: "PNG",
    folder: "academy/",
    files: ["courier-owl.png", "astronomer.png", "cauldron.png"],
    note: "Transparent, at the exact size",
  },
  {
    name: "Sheet",
    folder: "academy/sheets/",
    files: ["courier-owl-fly.png", "courier-owl-fly.json"],
    note: "8 frames with their positions",
  },
  {
    name: "Godot 4",
    folder: "academy/godot/",
    files: ["courier_owl.tres", "academy_tiles.tres", "courier-owl-fly.png"],
    note: "SpriteFrames and TileSet, ready to open",
  },
  {
    name: "Aseprite",
    folder: "academy/aseprite/",
    files: ["courier-owl.aseprite"],
    note: "Layers and frames stay editable",
  },
];

/** Every delivery runs along the shelves. */
function send() {
  change({ sent: play.state.sent + 1 });
}

/** What leaves the app: the folder, then the receipt. */
export function Export() {
  const [format, setFormat] = useState("Godot 4");
  // The owl changed colour on the road, so its delivered copy is behind.
  const [isFresh, setIsFresh] = useState(false);
  const current = formats.find(({ name }) => name === format) ?? formats[0];
  return (
    <div className="surface parcel">
      <ToggleGroup
        aria-label="Export format"
        onValueChange={([next]) => {
          if (typeof next === "string") {
            setFormat(next);
            send();
          }
        }}
        value={[format]}
      >
        {formats.map(({ name }) => (
          <ToggleGroupItem key={name} value={name}>
            {name}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <div aria-live="polite" className="well files">
        <p>
          <Folder aria-hidden="true" size={16} />
          {current?.folder}
        </p>
        <ul key={current?.name}>
          {current?.files.map((file, index) => (
            <li key={file}>
              <File aria-hidden="true" size={16} />
              {file}
              {index === 0 && !isFresh ? <em>Out of date</em> : null}
            </li>
          ))}
        </ul>
      </div>
      <div className="turns-row">
        <p className={isFresh ? "receipt" : "receipt is-stale"}>
          {isFresh ? (
            <Check aria-hidden="true" size={16} strokeWidth={3} />
          ) : (
            <TriangleAlert aria-hidden="true" size={16} />
          )}
          {isFresh ? current?.note : "The owl has a newer revision"}
        </p>
        <Button
          onClick={() => {
            setIsFresh(!isFresh);
            send();
          }}
          variant="secondary"
        >
          {isFresh ? "Change the owl again" : "Deliver again"}
        </Button>
      </div>
    </div>
  );
}
