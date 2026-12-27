import type { ClipFrame } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Toggle } from "@gameartcraft/ui/components/toggle";
import { useId } from "react";

import { dims } from "../../../editor/ui/workspace/editor-env";
import type { ClipLayer } from "../../canvas/clip-painter";
import { feetView, feetWell, onFeet } from "../../canvas/feet-view";
import { feetAdvice, heightWords } from "../../store/clip-align";
import { AlignInspector } from "./align-inspector";
import { AlignStrip } from "./align-strip";
import {
  useClipEditor,
  useClipPlayback,
  useClipState,
  useStageScale,
} from "./clip-editor-env";
import { ClipEditorLayout } from "./clip-editor-shell";
import { ClipCanvas, ClipStage } from "./clip-stage";
import { PivotMark } from "./pivot-mark";
import { TrueSizeCard } from "./true-size";

import "./align-mode.css";

const share = (px: number, of: number) => `${(px / of) * 100}%`;

/** Outlines the part of the stage the close-up enlarges. */
function FeetOutline({ frame }: { frame: ClipFrame }) {
  const { document, pictures } = useClipEditor();
  const { canvas, root } = document.edit;
  const view = feetView(frame);
  return (
    <span
      className="clip-feet-outline"
      aria-hidden="true"
      hidden
      style={{
        top: share(root.y - view.above, canvas.height),
        width: share(view.columns, canvas.width),
        height: share(view.rows, canvas.height),
      }}
      ref={(element) =>
        element === null
          ? undefined
          : onFeet(pictures, frame, view, (left) => {
              element.hidden = false;
              element.style.left = share(left, canvas.width);
            })
      }
    />
  );
}

/** The feet enlarged, the measured gap, and the choice it asks for. */
function FeetCloseUp({ frame }: { frame: ClipFrame }) {
  const { document, pictures, act } = useClipEditor();
  const titleId = useId();
  const { root } = document.edit;
  const view = feetView(frame);
  const { scale, above } = view;
  const { text, choices } = feetAdvice(frame);
  const gap = Math.abs(frame.feet) * scale;
  const ground = above * scale;
  return (
    <section className="clip-closeup" aria-labelledby={titleId}>
      <header>
        <h2 id={titleId}>F{frame.id} feet, close up</h2>
        <span>{scale}×</span>
      </header>
      <div className="clip-closeup-well" style={feetWell}>
        <canvas
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- The picture is composed on this canvas.
          role="img"
          aria-label={`F${frame.id} feet ${heightWords(frame)}`}
          width={view.columns}
          height={view.rows}
          style={{ width: view.columns * scale, height: view.rows * scale }}
          ref={(element) =>
            element === null
              ? undefined
              : onFeet(pictures, frame, view, (left, image) => {
                  const context = element.getContext("2d");
                  context?.clearRect(0, 0, element.width, element.height);
                  context?.drawImage(
                    image,
                    frame.position.x - left,
                    frame.position.y - (root.y - above)
                  );
                })
          }
        />
        {frame.feet !== 0 && (
          <span
            className="clip-closeup-gap"
            style={{
              top: frame.feet > 0 ? ground - gap : ground,
              height: gap,
            }}
          >
            {Math.abs(frame.feet)} px
          </span>
        )}
        <span className="clip-closeup-ground" style={{ top: ground }}>
          ground line
        </span>
      </div>
      <p>{text}</p>
      {choices.length > 0 && (
        <div className="clip-closeup-choices">
          {choices.map(({ label, rootOffset }) => (
            <Button
              key={label}
              variant="secondary"
              onClick={(event) => {
                // The buttons change with the height; the card stays.
                const card = event.currentTarget.closest("section");
                void (async () => {
                  await act({
                    type: "setRootOffset",
                    frame: frame.id,
                    rootOffset,
                  });
                  requestAnimationFrame(() => {
                    if (
                      globalThis.document.activeElement ===
                      globalThis.document.body
                    ) {
                      card?.querySelector("button")?.focus();
                    }
                  });
                })();
              }}
            >
              {label}
            </Button>
          ))}
        </div>
      )}
    </section>
  );
}

/** What the marks mean. Neighbours can be laid under the frame here too. */
function Legend({ playing }: { playing: boolean }) {
  const { store } = useClipEditor();
  const onion = useClipState((state) => state.alignOnion);
  return (
    <div className="clip-align-legend">
      <Toggle
        className="clip-onion"
        pressed={onion}
        aria-label="Onion skin"
        aria-disabled={playing ? true : undefined}
        title="Shows the frames before and after"
        onPressedChange={(next) => {
          if (!playing) {
            store.setState((state) => ({ ...state, alignOnion: next }));
          }
        }}
      >
        {onion && !playing ? (
          <>
            <span data-ghost="before">before</span>
            <span data-ghost="after">after</span>
          </>
        ) : (
          "Onion skin off"
        )}
      </Toggle>
      <span>
        <PivotMark size={14} />
        Pivot
      </span>
      <span>
        <i />
        Ground line
      </span>
    </div>
  );
}

function AlignStage() {
  const { document, pictures, store } = useClipEditor();
  const { timeline, shown, playing } = useClipPlayback();
  const onion = useClipState((state) => state.alignOnion);
  const { canvas, root, groundY, plays } = document.edit;
  const scale = useStageScale();
  if (shown === undefined) {
    return null;
  }
  const { before, after } =
    onion && !playing && !shown.hidden
      ? timeline.neighbours(shown.id, plays === "loop")
      : {};
  const layers: ClipLayer[] = [
    ...(before ? [{ frame: before, ghost: "before" as const }] : []),
    ...(after ? [{ frame: after, ghost: "after" as const }] : []),
    { frame: shown },
  ];
  return (
    <ClipStage
      store={store}
      title={`F${shown.id}`}
      detail={`${shown.hidden ? "hidden" : `${shown.durationMs} ms`} · ${dims(canvas)} · ${scale}×`}
      tools={<Legend playing={playing} />}
      overlay={playing ? undefined : <FeetCloseUp frame={shown} />}
    >
      <ClipCanvas
        layers={layers}
        canvas={canvas}
        pictures={pictures}
        scale={scale}
        label={`F${shown.id}, feet ${heightWords(shown)}`}
      >
        {!playing && <FeetOutline frame={shown} />}
        <span
          className="clip-ground clip-align-ground"
          style={{ top: share(root.y, canvas.height) }}
        >
          <small>ground line · y {groundY}</small>
        </span>
        <span
          className="clip-pivot"
          style={{
            top: share(root.y, canvas.height),
            left: share(root.x, canvas.width),
          }}
        >
          <PivotMark size={28} />
        </span>
      </ClipCanvas>
    </ClipStage>
  );
}

/** Align mode: every frame against one ground line. */
export function AlignMode() {
  return (
    <ClipEditorLayout
      stage={<AlignStage />}
      panel={<AlignStrip />}
      inspector={
        <>
          <AlignInspector />
          <TrueSizeCard />
        </>
      }
    />
  );
}
