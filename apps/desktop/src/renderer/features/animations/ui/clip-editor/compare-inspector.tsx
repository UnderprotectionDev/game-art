import type {
  ClipDocument,
  ClipTarget,
  ClipTrack,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import type { ReactNode } from "react";

import { loopTransport } from "../../store/loop-clock-store";
import type { LoopClockStore } from "../../store/loop-clock-store";
import { measuredLoop, noLoopText, pairText } from "../../store/loop-words";
import { ClipInspector, InspectorSection } from "./clip-inspector";
import { NoticeMark } from "./clip-playback-bar";
import { LoopNoteChoice, LoopPointCard, LoopSpeed } from "./loop-card";
import type { LoopSide } from "./loop-stage";
import { clipErrorMessage, useClipEditing } from "./use-clip-document";
import type { ClipsQueryUtils } from "./use-clip-document";

export interface OpenCandidate {
  id: string;
  target: ClipTarget;
  document: ClipDocument;
  side: LoopSide;
}

export interface Comparison {
  clips: ClipsQueryUtils;
  projectId: string;
  tracks: readonly ClipTrack[];
  clock: LoopClockStore;
}

/** The user's note on one clip. It is kept with that clip. */
function CandidateNote({
  clips,
  projectId,
  candidate: { target, document, side },
}: Pick<Comparison, "clips" | "projectId"> & { candidate: OpenCandidate }) {
  const { act, pending, failure } = useClipEditing(
    clips,
    projectId,
    target,
    document
  );
  return (
    <>
      <LoopNoteChoice
        label={`Your note on ${side.name}`}
        note={
          pending?.type === "setLoopNote" ? pending.note : document.loopNote
        }
        onNote={(note) => {
          void act({ type: "setLoopNote", note });
        }}
      />
      {(failure !== null || document.unsaved !== null) && (
        <p role="alert" data-tone="danger">
          {failure === null
            ? "The project couldn’t be written. This note is kept only while the app is open."
            : `${clipErrorMessage(failure, "The note couldn’t be saved.")} Your note wasn’t changed.`}
        </p>
      )}
    </>
  );
}

/** One candidate's loop point. */
export function CompareCard({
  clips,
  projectId,
  candidate,
  chosen,
  tracks,
  clock,
}: Comparison & { candidate: OpenCandidate; chosen: boolean }) {
  const { side } = candidate;
  return (
    <LoopPointCard
      side={side}
      badge={chosen ? "your choice" : "not chosen"}
      tracks={tracks}
      clock={clock}
      promise="It never ranks or hides a candidate."
    >
      <CandidateNote {...{ clips, projectId, candidate }} />
      <p>Stays with {side.name} until its loop point changes.</p>
    </LoopPointCard>
  );
}

function WorthALook({ marked }: { marked: boolean }) {
  return marked ? (
    <>
      <NoticeMark /> yes
    </>
  ) : (
    "no"
  );
}

/** Two loop points in one table, and what the check can't decide. */
export function PairCard({
  clips,
  projectId,
  pair,
  total,
  tracks,
  clock,
}: Comparison & {
  pair: readonly [OpenCandidate, OpenCandidate];
  total: number;
}) {
  const [a, b] = pair;
  const names = [a.side.name, b.side.name] as const;
  const one = measuredLoop(a.side.track);
  const two = measuredLoop(b.side.track);
  const sameFrame = one?.heldFrame === two?.heldFrame;
  const rows: readonly (readonly [string, ReactNode, ReactNode])[] = [
    [
      "Body shift",
      one ? `${one.shift} px` : "—",
      two ? `${two.shift} px` : "—",
    ],
    sameFrame && one && two
      ? [`F${one.heldFrame} on screen`, `${one.heldMs} ms`, `${two.heldMs} ms`]
      : [
          "Longer end frame",
          one ? `F${one.heldFrame} ${one.heldMs} ms` : "—",
          two ? `F${two.heldFrame} ${two.heldMs} ms` : "—",
        ],
    [
      "Its neighbours",
      one ? `${one.neighbourMs} ms` : "—",
      two ? `${two.neighbourMs} ms` : "—",
    ],
    [
      "Worth a look",
      one ? <WorthALook marked={one.jump || one.hold} /> : "—",
      two ? <WorthALook marked={two.jump || two.hold} /> : "—",
    ],
  ];
  const without = one ? b : a;
  const verdict =
    one && two
      ? pairText(names, [one, two])
      : {
          title: `${without.side.name} has no loop point`,
          text: noLoopText(without.side.track).text,
        };
  return (
    <ClipInspector
      title="Loop point · 2 compared"
      badge={`of ${total}`}
      footer={
        <Button
          variant="secondary"
          onClick={() => {
            loopTransport(clock, tracks).replay();
          }}
        >
          Replay both loop points
        </Button>
      }
    >
      <div className="compare-pair">
        <InspectorSection title="MEASURED">
          <table>
            <thead>
              <tr>
                <th scope="col">
                  <span className="sr-only">Measured value</span>
                </th>
                {names.map((name) => (
                  <th key={name} scope="col">
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, first, second]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  <td>{first}</td>
                  <td>{second}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </InspectorSection>
        <section className="clip-card-section compare-verdict">
          <b>{verdict.title}</b>
          <p>{verdict.text}</p>
        </section>
        <InspectorSection title="PLAY SPEED">
          <LoopSpeed {...{ clock, tracks }} />
        </InspectorSection>
        <InspectorSection title="YOUR NOTES">
          {pair.map((candidate) =>
            measuredLoop(candidate.side.track) === null ? null : (
              <div key={candidate.id} className="compare-note">
                <span aria-hidden="true">{candidate.side.name}</span>
                <CandidateNote {...{ clips, projectId, candidate }} />
              </div>
            )
          )}
          <p>Your notes never change the clips.</p>
        </InspectorSection>
      </div>
    </ClipInspector>
  );
}
