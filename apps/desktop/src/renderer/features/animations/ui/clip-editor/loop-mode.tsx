import { Button } from "@gameartcraft/ui/components/button";
import { useRef } from "react";

import { isApproved } from "../../store/clip-editor-store";
import { sharedCanvas } from "../../store/loop-tracks";
import { useClipEditor, useStageScale } from "./clip-editor-env";
import { ClipEditorLayout } from "./clip-editor-shell";
import { LoopNoteChoice, LoopPointCard } from "./loop-card";
import { LoopRow, LoopTransport } from "./loop-rows";
import { LoopStage, trackFacts } from "./loop-stage";
import type { LoopSide } from "./loop-stage";
import { useLoopClock, useLoopSpace } from "./use-loop-clock";

function LoopNote() {
  const { document, act, pending } = useClipEditor();
  return (
    <>
      <LoopNoteChoice
        label="Your note"
        note={
          pending?.type === "setLoopNote" ? pending.note : document.loopNote
        }
        onNote={(note) => {
          void act({ type: "setLoopNote", note });
        }}
      />
      <p>Stays with this edit until its loop point changes.</p>
    </>
  );
}

/** Loop mode of the open clip: what is approved beside the working edit. */
export function LoopMode() {
  const { document, pictures, names, store, act } = useClipEditor();
  const surface = useRef<HTMLDivElement>(null);
  const { base, edit } = document;
  const tracks = [base, edit];
  const clock = useLoopClock(tracks);
  useLoopSpace(surface, clock, tracks);
  const scale = useStageScale();
  const canvas = sharedCanvas(tracks);
  const unchanged = document.changes.length === 0;
  const from: LoopSide = {
    id: "base",
    name: names.base,
    detail: `${base.revision ? "approved" : "generated"} · ${trackFacts(base)}`,
    tone: base.revision ? "approved" : "review",
    track: base,
    pictures,
  };
  const to: LoopSide = {
    id: "edit",
    name: "Working edit",
    detail: `${unchanged ? "no changes · " : ""}${trackFacts(edit)}`,
    tone: "edit",
    track: edit,
    pictures,
  };
  return (
    <div className="loop-mode" ref={surface}>
      <ClipEditorLayout
        stage={
          <div className="loop-stages">
            {[from, to].map((side) => (
              <LoopStage
                key={side.id}
                {...{ store, side, clock, canvas, scale }}
              />
            ))}
          </div>
        }
        panel={
          <section className="loop-panel" aria-label="Loop comparison">
            <LoopTransport
              clock={clock}
              tracks={tracks}
              where="on both sides"
            />
            <LoopRow side={from} label={names.base} {...{ tracks, clock }} />
            <LoopRow side={to} label="Edit" {...{ tracks, clock }} />
          </section>
        }
        inspector={
          <LoopPointCard
            side={to}
            badge={isApproved(document) ? "no changes" : "not approved"}
            tracks={tracks}
            clock={clock}
            promise="It doesn’t block approval."
            action={
              edit.plays === "once" && (
                <Button
                  variant="secondary"
                  size="compact"
                  onClick={() => {
                    void act({ type: "setPlays", plays: "loop" });
                  }}
                >
                  Repeat this clip
                </Button>
              )
            }
          >
            <LoopNote />
          </LoopPointCard>
        }
      />
    </div>
  );
}
