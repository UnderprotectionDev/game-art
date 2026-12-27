import type { ClipFrame } from "@gameartcraft/contracts";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@gameartcraft/ui/components/alert-dialog";
import { Button } from "@gameartcraft/ui/components/button";
import { Input } from "@gameartcraft/ui/components/input";
import { useForm } from "@tanstack/react-form";
import { useId, useLayoutEffect } from "react";

import { changeRow } from "../../store/clip-changes";
import { isApproved } from "../../store/clip-editor-store";
import { heldTimes, unitDuration } from "../../store/clip-timeline";
import {
  useClipEditor,
  useClipPlayback,
  useClipState,
} from "./clip-editor-env";
import {
  ClipInspector,
  InspectorChoices,
  InspectorRows,
  InspectorSection,
} from "./clip-inspector";

const longest = 60_000;
const nudge = 10;

/** Why a typed duration can't be applied, or nothing when it can. */
function durationProblem(text: string) {
  const ms = Number(text.trim());
  if (text.trim() === "" || !Number.isFinite(ms) || ms < 1) {
    return "Type 1 ms or more.";
  }
  if (ms > longest) {
    return `Type ${longest} ms or less.`;
  }
  return Number.isInteger(ms) ? undefined : "Type whole ms.";
}

function DurationSection({ frame }: { frame: ClipFrame }) {
  const { document, names, act, pending, store } = useClipEditor();
  const resize = useClipState((state) => state.resize);
  const invalid = useClipState((state) => state.invalidDuration);
  const helpId = useId();
  let ms = frame.durationMs;
  if (resize?.frame === frame.id) {
    ms = resize.durationMs;
  } else if (pending?.type === "setDuration" && pending.frame === frame.id) {
    ms = pending.durationMs;
  }
  const form = useForm({ defaultValues: { duration: String(ms) } });
  const report = (next: boolean) => {
    if (store.get().invalidDuration !== next) {
      store.setState((state) => ({ ...state, invalidDuration: next }));
    }
  };
  // The typed text goes with the field, so approval no longer waits for it.
  useLayoutEffect(
    () => () => {
      store.setState((state) => ({ ...state, invalidDuration: false }));
    },
    [store]
  );
  const apply = (next: number) => {
    const durationMs = Math.min(longest, Math.max(1, next));
    form.reset({ duration: String(durationMs) });
    report(false);
    if (durationMs !== ms) {
      void act({ type: "setDuration", frame: frame.id, durationMs });
    }
  };
  const submit = (text: string) => {
    if (durationProblem(text) === undefined) {
      apply(Number(text));
    }
  };
  const base = document.base.frames.find(({ id }) => id === frame.id);
  const unitMs = unitDuration(document.base.frames);
  let value = `same as ${names.base}`;
  if (invalid) {
    value = "not applied";
  } else if (frame.hidden) {
    value = "if shown again";
  } else if (isApproved(document)) {
    value = `as in ${names.base}`;
  } else if (base === undefined) {
    value = "new frame";
  } else if (base.durationMs !== ms) {
    value = `was ${base.durationMs} ms`;
  }
  let tone: "danger" | "warning" | undefined;
  if (invalid) {
    tone = "danger";
  } else if (!frame.hidden && base !== undefined && base.durationMs !== ms) {
    tone = "warning";
  }
  return (
    <InspectorSection title="DURATION" value={value} tone={tone}>
      <form.Field name="duration">
        {(field) => {
          const problem = durationProblem(field.state.value);
          return (
            <>
              <div className="clip-duration">
                <Button
                  variant="secondary"
                  aria-label={`Shorter by ${nudge} ms`}
                  disabled={ms <= 1}
                  focusableWhenDisabled
                  onClick={() => {
                    apply(ms - nudge);
                  }}
                >
                  −
                </Button>
                <label>
                  <span>ms</span>
                  <Input
                    aria-label={`F${frame.id} duration in ms`}
                    aria-invalid={problem === undefined ? undefined : true}
                    aria-describedby={helpId}
                    inputMode="numeric"
                    autoComplete="off"
                    value={field.state.value}
                    onChange={(event) => {
                      const { value: text } = event.target;
                      field.handleChange(text);
                      report(durationProblem(text) !== undefined);
                    }}
                    onBlur={(event) => {
                      submit(event.target.value);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        submit(event.currentTarget.value);
                      }
                      if (event.key === "Escape") {
                        event.preventDefault();
                        event.stopPropagation();
                        apply(ms);
                      }
                    }}
                  />
                </label>
                <Button
                  variant="secondary"
                  aria-label={`Longer by ${nudge} ms`}
                  disabled={ms >= longest}
                  focusableWhenDisabled
                  onClick={() => {
                    apply(ms + nudge);
                  }}
                >
                  +
                </Button>
              </div>
              <InspectorChoices
                label="Duration presets"
                value={problem === undefined ? String(ms) : undefined}
                options={[1, 2, 3].map((times) => ({
                  value: String(unitMs * times),
                  label: `${times}× ${unitMs * times}`,
                }))}
                onPick={(picked) => {
                  apply(Number(picked));
                }}
              />
              {(problem !== undefined || !frame.hidden) && (
                <p
                  id={helpId}
                  data-tone={problem === undefined ? undefined : "danger"}
                  role={problem === undefined ? undefined : "alert"}
                >
                  {problem === undefined
                    ? "Or drag the edge. Later frames move along."
                    : `${problem} F${frame.id} still ${frame.hidden ? "keeps" : "plays"} ${frame.durationMs} ms.`}
                </p>
              )}
            </>
          );
        }}
      </form.Field>
    </InspectorSection>
  );
}

function PlaysSection({ frame, only }: { frame: ClipFrame; only: boolean }) {
  const { act } = useClipEditor();
  return (
    <InspectorSection title="IN LOOP AND SHEET">
      <InspectorChoices
        label="In loop and sheet"
        value={frame.hidden ? "hidden" : "plays"}
        options={[
          { value: "plays", label: "Plays" },
          {
            value: "hidden",
            label: "Hidden",
            disabledReason: only
              ? "One frame has to play. Show another frame first."
              : undefined,
          },
        ]}
        onPick={(picked) => {
          void act({
            type: "setHidden",
            frame: frame.id,
            hidden: picked === "hidden",
          });
        }}
      />
      {frame.hidden && <p>Stays in the clip. Pick Plays to bring it back.</p>}
    </InspectorSection>
  );
}

function OrderSection({ frame }: { frame: ClipFrame }) {
  const { document, act } = useClipEditor();
  const { frames } = document.edit;
  const index = frames.findIndex(({ id }) => id === frame.id);
  const before = frames[index - 1];
  const after = frames[index + 1];
  let place = "only frame";
  if (before !== undefined && after !== undefined) {
    place = `between F${before.id} and F${after.id}`;
  } else if (before !== undefined) {
    place = "last frame";
  } else if (after !== undefined) {
    place = "first frame";
  }
  const move = (to: number) => {
    void act({ type: "move", frame: frame.id, to });
  };
  return (
    <InspectorSection title="ORDER" value={place}>
      <div className="clip-order">
        <Button
          variant="secondary"
          aria-keyshortcuts="Alt+ArrowLeft"
          disabled={before === undefined}
          focusableWhenDisabled
          onClick={() => {
            move(index - 1);
          }}
        >
          ← Earlier
        </Button>
        <Button
          variant="secondary"
          aria-keyshortcuts="Alt+ArrowRight"
          disabled={after === undefined}
          focusableWhenDisabled
          onClick={() => {
            move(index + 1);
          }}
        >
          Later →
        </Button>
      </div>
    </InspectorSection>
  );
}

/** What differs from the base, as the core lists it. */
function ChangesSection() {
  const { document, names } = useClipEditor();
  const { changes } = document;
  let none = "None yet.";
  if (isApproved(document)) {
    none = `None. Your next edit starts a new working edit, and ${names.base} stays as it is.`;
  }
  return (
    <InspectorSection
      title={`CHANGES SINCE ${names.base}`}
      value={changes.length}
      tone={changes.length > 0 ? "warning" : undefined}
    >
      {changes.length === 0 ? (
        <p className="clip-no-changes">{none}</p>
      ) : (
        <InspectorRows rows={changes.map((change) => changeRow(change))} />
      )}
    </InspectorSection>
  );
}

const resettable = new Set(["duration", "hidden", "shown", "pivot", "height"]);

function FrameFooter({ frame, only }: { frame: ClipFrame; only: boolean }) {
  const { document, act, names } = useClipEditor();
  const { showFrame } = useClipPlayback();
  const changed = document.changes.some(
    (change) =>
      "frame" in change &&
      change.frame === frame.id &&
      resettable.has(change.type)
  );
  const remove = async () => {
    const { frames } = document.edit;
    const index = frames.findIndex(({ id }) => id === frame.id);
    const neighbour = frames[index + 1] ?? frames[index - 1];
    const next = await act({ type: "delete", frame: frame.id });
    if (next !== null && neighbour !== undefined) {
      showFrame(neighbour.id);
    }
  };
  return (
    <>
      <Button
        variant="secondary"
        disabled={!changed}
        focusableWhenDisabled
        title={
          changed ? undefined : `F${frame.id} is as it was in ${names.base}`
        }
        onClick={() => {
          void act({ type: "resetFrame", frame: frame.id });
        }}
      >
        Reset frame
      </Button>
      <AlertDialog>
        <AlertDialogTrigger
          render={
            <Button
              variant="ghost"
              disabled={only}
              focusableWhenDisabled
              title={only ? "One frame has to play." : undefined}
            />
          }
        >
          Delete frame…
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete F{frame.id}?</AlertDialogTitle>
            <AlertDialogDescription>
              It leaves this clip, its loop and its sheet. Undo brings it back,
              and {names.base} keeps it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep frame</AlertDialogCancel>
            <AlertDialogCancel
              variant="destructive"
              data-slot="alert-dialog-action"
              onClick={() => {
                void remove();
              }}
            >
              Delete frame
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

const listed = (frames: readonly ClipFrame[]) =>
  frames.map(({ id }) => `F${id}`).join(", ");

function WholeClip() {
  const { document } = useClipEditor();
  const { timeline, stop } = useClipPlayback();
  const { frames } = document.edit;
  const unitMs = unitDuration(document.base.frames);
  const held = Map.groupBy(
    timeline.playing.filter(
      ({ durationMs }) => heldTimes(durationMs, unitMs) !== undefined
    ),
    ({ durationMs }) => heldTimes(durationMs, unitMs)
  );
  const skipped = frames.filter(({ hidden }) => hidden);
  return (
    <ClipInspector title="Whole clip" badge="playing">
      <ChangesSection />
      <InspectorSection title="THIS LOOP">
        <InspectorRows
          rows={[
            {
              label: "Frames that play",
              value: `${timeline.playing.length} of ${frames.length}`,
            },
            { label: "Length", value: `${timeline.lengthMs} ms` },
            ...[...held]
              .toSorted(([a = 0], [b = 0]) => a - b)
              .map(([times, some]) => ({
                label: `Held ${times}×`,
                value: listed(some),
              })),
            ...(skipped.length > 0
              ? [{ label: "Skipped", value: `${listed(skipped)}, hidden` }]
              : []),
          ]}
        />
      </InspectorSection>
      <div className="clip-stop">
        <p>
          Click a frame to stop on it and edit it. Space stops where the line
          is.
        </p>
        <Button variant="secondary" onClick={stop}>
          Stop on this frame
        </Button>
      </div>
    </ClipInspector>
  );
}

/** The selected frame, or the whole clip while it plays. */
export function TimelineInspector() {
  const { timeline, selected, playing } = useClipPlayback();
  if (playing) {
    return <WholeClip />;
  }
  if (selected === undefined) {
    return null;
  }
  const count = timeline.playing.length;
  const only = !selected.hidden && count === 1;
  return (
    <ClipInspector
      title={`Frame F${selected.id}`}
      badge={
        selected.hidden
          ? "not playing"
          : `plays ${timeline.placeOf(selected.id)} of ${count}`
      }
      footer={<FrameFooter frame={selected} only={only} />}
    >
      {selected.hidden && <PlaysSection frame={selected} only={only} />}
      <DurationSection key={selected.id} frame={selected} />
      {!selected.hidden && <PlaysSection frame={selected} only={only} />}
      <OrderSection frame={selected} />
      <ChangesSection />
    </ClipInspector>
  );
}
