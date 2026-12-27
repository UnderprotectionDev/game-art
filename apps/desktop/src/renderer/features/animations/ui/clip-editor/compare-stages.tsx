import type { StageZoom } from "../../../editor/store/editor-store";
import { usePixelRatio } from "../../../image-viewer/ui/preview-scale";
import { measuredLoop, noLoopText, outlineText } from "../../store/loop-words";
import type { OpenCandidate } from "./compare-inspector";
import { LoopOutline, OutlineLegend } from "./loop-outline";
import { StageName } from "./loop-stage";

/** Room for the outlines while the zoom follows the stage. */
const room = 290;

function OutlineFacts({ side: { track } }: OpenCandidate) {
  const loop = measuredLoop(track);
  if (loop === null) {
    const none = noLoopText(track);
    return (
      <div className="compare-facts">
        <div>
          <h2>{none.title}</h2>
          <p>{none.text}</p>
        </div>
      </div>
    );
  }
  const { title, text } = outlineText(loop);
  return (
    <div className="compare-facts">
      <div>
        <h2>{title}</h2>
        <p>{text}</p>
      </div>
      <dl>
        <div data-marked={loop.jump || undefined}>
          <dt>
            Body shift, F{loop.last} to F{loop.first}
          </dt>
          <dd>{loop.shift} px</dd>
        </div>
        <div data-marked={loop.hold || undefined}>
          <dt>F{loop.heldFrame} on screen</dt>
          <dd>{loop.heldMs} ms</dd>
        </div>
      </dl>
      <OutlineLegend track={track} />
    </div>
  );
}

/** Device pixels for one picture pixel, the same for both outlines. */
export function outlineScale(
  zoom: StageZoom,
  pair: readonly [OpenCandidate, OpenCandidate],
  dpr: number
) {
  if (zoom !== "fit") {
    return zoom === "actual" ? 1 : zoom;
  }
  const longest = Math.max(
    ...pair.flatMap(({ side: { track } }) => [
      track.canvas.width,
      track.canvas.height,
    ])
  );
  return Math.max(1, Math.floor((room * dpr) / longest));
}

/** Two loop points large, each with what its outlines say. */
export function ComparedStages({
  pair,
  chosen,
  zoom,
}: {
  pair: readonly [OpenCandidate, OpenCandidate];
  chosen: string | null;
  zoom: StageZoom;
}) {
  const dpr = usePixelRatio();
  const pixel = outlineScale(zoom, pair, dpr) / dpr;
  return (
    <div className="loop-stages">
      {pair.map((candidate) => {
        const { id, side } = candidate;
        const { canvas } = side.track;
        return (
          <section
            key={id}
            className="loop-stage"
            aria-label={`Loop point of ${side.name}`}
            data-chosen={id === chosen || undefined}
          >
            <StageName side={side} />
            {id === chosen && (
              <span className="compare-badge">Your choice</span>
            )}
            <div
              className="compare-outline"
              data-fit={zoom === "fit" || undefined}
            >
              <div>
                <LoopOutline
                  side={side}
                  size={Math.max(canvas.width, canvas.height) * pixel}
                />
              </div>
              <OutlineFacts {...candidate} />
            </div>
          </section>
        );
      })}
    </div>
  );
}
