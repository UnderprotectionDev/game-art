import type { ClipFrame } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Input } from "@gameartcraft/ui/components/input";
import { useForm } from "@tanstack/react-form";
import { useId } from "react";

import { dims } from "../../../editor/ui/workspace/editor-env";
import {
  clampPixel,
  edgeNote,
  hasFeet,
  pixelProblem,
  pixelValue,
  standing,
} from "../../store/clip-align";
import { useClipEditor, useClipPlayback } from "./clip-editor-env";
import {
  ClipInspector,
  InspectorRows,
  InspectorSection,
} from "./clip-inspector";

/** One px value. Enter or leaving the field applies it, the arrows step it,
 * and a text that isn't a whole number changes nothing. */
function PixelField({
  name,
  axis,
  value,
  onApply,
}: {
  name: string;
  axis: "x" | "y";
  value: number;
  onApply: (value: number) => void;
}) {
  const problemId = useId();
  const form = useForm({ defaultValues: { px: String(value) } });
  const apply = (next: number) => {
    const px = clampPixel(next);
    form.reset({ px: String(px) });
    if (px !== value) {
      onApply(px);
    }
  };
  const submit = (text: string) => {
    const typed = pixelValue(text);
    if (typed !== undefined) {
      apply(typed);
    }
  };
  return (
    <form.Field name="px">
      {(field) => {
        const typed = pixelValue(field.state.value);
        const invalid = typed === undefined;
        return (
          <div className="clip-pixel">
            <label>
              <span>{axis}</span>
              <Input
                size="compact"
                // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- A number input drops text it can't read, so the reason could not be named.
                role="spinbutton"
                aria-label={name}
                aria-valuenow={typed ?? value}
                aria-valuemin={clampPixel(-Infinity)}
                aria-valuemax={clampPixel(Infinity)}
                aria-invalid={invalid || undefined}
                aria-describedby={invalid ? problemId : undefined}
                autoComplete="off"
                value={field.state.value}
                onChange={(event) => {
                  field.handleChange(event.target.value);
                }}
                onBlur={(event) => {
                  submit(event.target.value);
                }}
                onKeyDown={(event) => {
                  const step = new Map([
                    ["ArrowUp", 1],
                    ["ArrowDown", -1],
                  ]).get(event.key);
                  if (step !== undefined) {
                    event.preventDefault();
                    apply((typed ?? value) + step * (event.shiftKey ? 10 : 1));
                  } else if (event.key === "Enter") {
                    event.preventDefault();
                    submit(event.currentTarget.value);
                  } else if (event.key === "Escape") {
                    event.preventDefault();
                    event.stopPropagation();
                    form.reset({ px: String(value) });
                  }
                }}
              />
            </label>
            {invalid && (
              <p id={problemId} role="alert">
                {pixelProblem} Still {value}.
              </p>
            )}
          </div>
        );
      }}
    </form.Field>
  );
}

function rootOffsetHelp(frame: ClipFrame) {
  const { id, rootOffset } = frame;
  const state = standing(frame);
  if (state === "air" || state === "below") {
    return `F${id} plays ${Math.abs(rootOffset)} px ${state === "air" ? "above" : "below"} the ground on purpose.`;
  }
  return "Root offset lifts a frame that should be in the air.";
}

const resettable = new Set(["duration", "hidden", "shown", "pivot", "height"]);

function AlignFooter({ frame }: { frame: ClipFrame }) {
  const { document, names, act } = useClipEditor();
  const changed = document.changes.some(
    (change) =>
      "frame" in change &&
      change.frame === frame.id &&
      resettable.has(change.type)
  );
  return (
    <>
      <Button
        variant="secondary"
        disabled={!changed}
        focusableWhenDisabled
        title={
          changed
            ? `Duration, visibility and place as in ${names.base}`
            : `F${frame.id} is as it was in ${names.base}`
        }
        onClick={() => {
          void act({ type: "resetFrame", frame: frame.id });
        }}
      >
        Reset F{frame.id}
      </Button>
      <Button
        variant="secondary"
        title={`Gives every frame the pivot of F${frame.id}`}
        onClick={() => {
          void act({ type: "pivotToAll", frame: frame.id });
        }}
      >
        Pivot to all
      </Button>
    </>
  );
}

/** Pivot and height of the selected frame, ground line of the clip. An effect
 * has only the pivot. */
export function AlignInspector() {
  const { document, act, pending } = useClipEditor();
  const { timeline, selected: frame } = useClipPlayback();
  if (frame === undefined) {
    return null;
  }
  const { id } = frame;
  const feet = hasFeet(document);
  const { canvas, frames } = document.edit;
  // A value on its way already shows, so the next step starts from it.
  const ofFrame =
    pending !== undefined && "frame" in pending && pending.frame === id
      ? pending
      : undefined;
  const pivot = ofFrame?.type === "setPivot" ? ofFrame.pivot : frame.pivot;
  const rootOffset =
    ofFrame?.type === "setRootOffset" ? ofFrame.rootOffset : frame.rootOffset;
  const groundY =
    pending?.type === "setGround" ? pending.y : document.edit.groundY;
  return (
    <ClipInspector
      title={`Align F${id}`}
      badge={
        frame.hidden
          ? "not playing"
          : `plays ${timeline.placeOf(id)} of ${timeline.playing.length}`
      }
      footer={<AlignFooter frame={frame} />}
    >
      <InspectorSection title="THIS FRAME">
        <div className="clip-align-row">
          <span>Pivot</span>
          {(["x", "y"] as const).map((axis) => (
            <PixelField
              key={`${id}-${axis}`}
              name={`F${id} pivot ${axis}`}
              axis={axis}
              value={pivot[axis]}
              onApply={(px) => {
                void act({
                  type: "setPivot",
                  frame: id,
                  pivot: { ...pivot, [axis]: px },
                });
              }}
            />
          ))}
        </div>
        {feet && (
          <>
            <div className="clip-align-row">
              <span>Root offset</span>
              <PixelField
                key={id}
                name={`F${id} root offset`}
                axis="y"
                value={rootOffset}
                onApply={(px) => {
                  void act({
                    type: "setRootOffset",
                    frame: id,
                    rootOffset: px,
                  });
                }}
              />
            </div>
            <p>{rootOffsetHelp(frame)}</p>
          </>
        )}
      </InspectorSection>
      <InspectorSection title="WHOLE CLIP">
        {feet && (
          <div className="clip-align-row">
            <span>Ground line</span>
            <PixelField
              name="Ground line"
              axis="y"
              value={groundY}
              onApply={(y) => {
                void act({ type: "setGround", y });
              }}
            />
          </div>
        )}
        <InspectorRows
          rows={[
            { label: "Canvas", value: `${dims(canvas)} for every frame` },
            { label: "Cut off at the edge", value: edgeNote(frames) },
          ]}
        />
      </InspectorSection>
    </ClipInspector>
  );
}
