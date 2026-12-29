import type { GodotDirectionClip } from "@gameartcraft/contracts";

import { useSheetPicture } from "./clip-env";
import { liftOf, posesOf } from "./clip-set-words";
import { count } from "./delivery-words";

/** Paper's path: this wide, with its ground line this far down. */
const pathWidth = 580;
const groundTop = 158;
const largestCell = 128;

const columnOf = (many: number) => pathWidth / many;

/** CSS px for one picture pixel at which the whole path fits. */
export function fitPath({ cell, frames }: GodotDirectionClip) {
  const fit = Math.min(
    largestCell / cell.height,
    // Neighbours may share their empty margins.
    Math.min(largestCell, columnOf(frames.length) * 1.15) / cell.width
  );
  return fit < 1 ? fit : Math.floor(fit);
}

/** How often each drawing is played, and which cells play it once. */
function posesInPath({ frames }: GodotDirectionClip) {
  const drawings = frames.map(({ id, repeats }) => repeats ?? id);
  const uses = (drawing: number) =>
    drawings.filter((each) => each === drawing).length;
  const once = drawings.filter((drawing) => uses(drawing) === 1);
  const often = [...new Set(drawings)].filter((drawing) => uses(drawing) > 1);
  return { drawings, uses, once, often };
}

const timesWord = (times: number) =>
  times === 2 ? "used twice" : `used ${times} times`;

/** The cells in play order over the ground line, with how far each lifts. */
export function JumpPath({
  clip,
  css,
  ground,
}: {
  clip: GodotDirectionClip;
  css: number;
  ground: string;
}) {
  const { data, isError } = useSheetPicture(clip);
  const { cell, pivot, frames, animation } = clip;
  const width = cell.width * css;
  const height = cell.height * css;
  const column = Math.max(columnOf(frames.length), width / 1.15);
  const line = Math.max(groundTop, pivot.y * css);
  const lift = liftOf(clip);
  const highest = frames.findIndex(({ rootOffset }) => rootOffset === lift);
  const { drawings, uses, once, often } = posesInPath(clip);
  const parts = [
    ...(once.length === 0 ? [] : [count(once.length, "pose")]),
    ...often.map((drawing) => `F${drawing} ${timesWord(uses(drawing))}`),
  ];
  return (
    <figure className="godot-jump" aria-label={animation} data-ground={ground}>
      <figcaption>
        <b>{animation}</b>
        <span>
          {count(frames.length, "cell")} · {parts.join(" + ")}
        </span>
      </figcaption>
      <div style={{ width: column * frames.length, height: line + 38 }}>
        {data &&
          frames.map(({ id }, index) => (
            <span
              key={id}
              className="godot-card-cell"
              style={{
                left: index * column + (column - width) / 2,
                top: line - pivot.y * css,
                width,
                height,
              }}
            >
              <img
                alt=""
                draggable={false}
                src={data.picture}
                style={{ width: width * frames.length, left: -index * width }}
              />
            </span>
          ))}
        {isError && <p role="alert">This picture can’t be read.</p>}
        <hr style={{ top: line }} />
        <small style={{ top: line + 8 }}>Ground</small>
        {lift > 0 && (
          <>
            <i
              style={{
                left: (highest + 1) * column - 6,
                top: line - lift * css,
                height: lift * css,
              }}
            />
            <strong
              style={{ left: (highest + 0.5) * column + 6, top: line + 8 }}
            >
              root −{lift} px
            </strong>
          </>
        )}
      </div>
      <ol style={{ width: column * frames.length }}>
        {frames.map(({ id, rootOffset }, index) => {
          const drawing = drawings[index];
          const pose = once.indexOf(drawing) + 1;
          return (
            <li key={id}>
              <b>
                {index + 1} · F{drawing}
              </b>
              <span data-pose={pose > 0 || undefined}>
                {pose > 0 ? `key pose ${pose}` : timesWord(uses(drawing))}
              </span>
              {rootOffset > 0 && (
                <span className="sr-only">
                  {rootOffset} px above the ground
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </figure>
  );
}

/** "The picture holds 4 poses. …" */
export function posesText(clip: GodotDirectionClip) {
  const poses = posesOf(clip);
  const cells = clip.frames.length;
  if (poses === cells) {
    return `The picture holds ${count(cells, "cell")}, one for each frame.`;
  }
  const { uses, often } = posesInPath(clip);
  const again = often.map(
    (drawing) => `F${drawing} is ${timesWord(uses(drawing))}`
  );
  return `The picture holds ${count(poses, "pose")}. The animation plays ${count(cells, "cell")} because ${again.join(" and ")}.`;
}
