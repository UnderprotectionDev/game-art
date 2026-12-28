import type { GodotClipContent, GodotClipFrame } from "@gameartcraft/contracts";

import { usePixelRatio } from "../../../image-viewer/ui/preview-scale";
import { useSheetPicture } from "./delivery-env";

export interface Strip {
  label: string;
  note: string;
  clip: GodotClipContent;
  /** Durations other than the clip's own, such as the ones on disk. */
  frames?: readonly GodotClipFrame[];
  tone?: "info" | "muted" | "warning";
  /** Frames this delivery adds. */
  added?: readonly number[];
  /** Frames whose duration was edited in Godot. */
  edited?: readonly number[];
  times?: boolean;
  /** An earlier delivery that is only kept as a record. */
  dim?: boolean;
}

/** One sprite sheet with the name and duration of every cell. */
export function FrameStrip({
  strip,
  scale,
  ground,
}: {
  strip: Strip;
  /** Device pixels for one picture pixel. */
  scale: number;
  ground: string;
}) {
  const { label, note, clip, tone = "info", times = true, dim } = strip;
  const frames = strip.frames ?? clip.frames;
  const sheet = useSheetPicture(clip.revision.revisionId);
  const css = scale / usePixelRatio();
  const width = clip.cell.width * css;
  const mark = (id: number) => {
    if (strip.added?.includes(id) === true) {
      return "added";
    }
    return strip.edited?.includes(id) === true ? "edited" : undefined;
  };
  return (
    <figure
      className="godot-strip"
      aria-label={label}
      data-tone={tone}
      data-dim={dim}
    >
      <figcaption>
        <b>{label}</b>
        <span title={note}>{note}</span>
      </figcaption>
      <div
        className="godot-strip-cells"
        data-ground={ground}
        style={{ width: width * frames.length, height: clip.cell.height * css }}
      >
        {sheet.data && (
          <img alt="" draggable={false} src={sheet.data.picture} />
        )}
        {sheet.isError && <p role="alert">This picture can’t be read.</p>}
        {frames.map(({ id }) => (
          <i key={id} data-mark={mark(id)} style={{ width }} />
        ))}
      </div>
      <ol>
        {frames.map(({ id, durationMs }) => (
          <li key={id} data-mark={mark(id)} style={{ width }}>
            <b>F{id}</b>
            {times && <span>{durationMs} ms</span>}
          </li>
        ))}
      </ol>
    </figure>
  );
}
