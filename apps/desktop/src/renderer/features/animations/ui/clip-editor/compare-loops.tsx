import type { ClipTarget, Project } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useRef } from "react";

import { shortId } from "../../../editor/ui/workspace/editor-env";
import { BlockedApprove } from "../../../editor/ui/workspace/editor-frame";
import { usePixelRatio } from "../../../image-viewer/ui/preview-scale";
import { initialClipEditor } from "../../store/clip-editor-store";
import type { ClipEditorState } from "../../store/clip-editor-store";
import { comparedPair, initialCompare } from "../../store/compare-store";
import type { CompareState } from "../../store/compare-store";
import { loopScale, sharedCanvas } from "../../store/loop-tracks";
import {
  ClipEditorHeader,
  ClipEditorLayout,
  ClipModeRow,
  ClipZoom,
} from "./clip-editor-shell";
import type { ClipChip } from "./clip-editor-shell";
import { ClipInspector } from "./clip-inspector";
import { clipNames } from "./clip-names";
import { clipState, useCandidates } from "./compare-candidates";
import type { Candidate } from "./compare-candidates";
import { ChoiceBar, useCompareShortcuts } from "./compare-choice";
import { CompareCard, PairCard } from "./compare-inspector";
import type { Comparison, OpenCandidate } from "./compare-inspector";
import { CompareRows } from "./compare-rows";
import { ComparedStages, outlineScale } from "./compare-stages";
import { WaitingStage } from "./compare-waiting";
import { LoopStage } from "./loop-stage";
import type { ClipsQueryUtils } from "./use-clip-document";
import { useLoopClock, useLoopSpace } from "./use-loop-clock";

import "./compare-loops.css";

export interface CompareLoopsProps {
  clips: ClipsQueryUtils;
  projectId: string;
  records?: Project["generationRecords"];
  /** The clips to compare, the one it was opened from first. */
  targets: readonly ClipTarget[];
  /** The view Back returns to. */
  from?: "Library" | "Jobs";
  onBack: () => void;
  /** Opens the chosen candidate in the clip editor. */
  onEdit: (target: ClipTarget) => void;
}

const counted = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;

/** The Job all candidates came from. Usually each clip has its own. */
function jobsOf(candidates: readonly Candidate[]) {
  const ids = candidates.map(({ target, open }) =>
    target.kind === "candidate" ? target.jobId : open?.document.origin.jobId
  );
  const known = [...new Set(ids.filter((id) => id !== undefined))];
  const [only] = known;
  return {
    count: known.length,
    only:
      only !== undefined && known.length === 1 && !ids.includes(undefined)
        ? shortId("J", only)
        : undefined,
  };
}

/** What all clips are called, as far as they are open. */
function compareTitle(
  open: readonly OpenCandidate[],
  records: Project["generationRecords"] | undefined
) {
  const [first] = open;
  if (first === undefined) {
    return "Compare loops";
  }
  const { title, character } = clipNames(first.document, records);
  return open.every(({ document }) => document.name === first.document.name)
    ? title
    : `${character} · ${counted(open.length, "clip")}`;
}

function CompareHeader({
  candidates,
  open,
  chosen,
  records,
  from = "Jobs",
  onBack,
  onEdit,
}: Pick<CompareLoopsProps, "records" | "from" | "onBack" | "onEdit"> & {
  candidates: readonly Candidate[];
  open: readonly OpenCandidate[];
  chosen?: Candidate;
}) {
  const jobs = jobsOf(candidates);
  const count = counted(candidates.length, "candidate");
  const choice: ClipChip = chosen
    ? {
        tone: "choice",
        title: chosen.name,
        detail: `your choice · ${chosen.open ? clipState(chosen.open.document) : "not opened"}`,
      }
    : { tone: "kept", title: "No choice yet", detail: "you decide" };
  return (
    <ClipEditorHeader
      trail={
        jobs.only === undefined || from === "Library"
          ? [from, "Compare loops"]
          : [from, jobs.only, "Compare loops"]
      }
      onBack={onBack}
      title={compareTitle(open, records)}
      subtitle={`${count} · same scale, same clock`}
      chips={[
        {
          tone: "review",
          title: jobs.only ?? counted(jobs.count, "Job"),
          detail: count,
        },
        choice,
      ]}
      primary={
        chosen ? (
          <Button
            size="compact"
            onClick={() => {
              onEdit(chosen.target);
            }}
          >
            Edit {chosen.name} as clip
          </Button>
        ) : (
          <BlockedApprove
            label="Edit as clip"
            reason="Choose a candidate first."
          />
        )
      }
    />
  );
}

/** One loop point, two of them, or why there is none yet. */
function CompareInspector({
  comparison,
  candidates,
  pair,
  shown,
  chosen,
}: {
  comparison: Comparison;
  candidates: readonly Candidate[];
  pair?: readonly [OpenCandidate, OpenCandidate];
  shown?: OpenCandidate;
  chosen: string | null;
}) {
  if (pair) {
    return <PairCard {...comparison} pair={pair} total={candidates.length} />;
  }
  if (shown) {
    return (
      <CompareCard
        key={shown.id}
        {...comparison}
        candidate={shown}
        chosen={shown.id === chosen}
      />
    );
  }
  return (
    <ClipInspector title="Loop point">
      <p className="compare-empty">
        {candidates.some(({ problem }) => problem === undefined)
          ? "Opening the clips…"
          : "None of these clips could be opened."}
      </p>
    </ClipInspector>
  );
}

/** Up to three clips of one character side by side, on one scale and clock.
 * It never ranks, hides or picks a candidate. */
export function CompareLoops({
  clips,
  projectId,
  targets,
  ...header
}: CompareLoopsProps) {
  const surface = useRef<HTMLElement>(null);
  const view = useCreateStore<ClipEditorState>(initialClipEditor);
  const store = useCreateStore<CompareState>(initialCompare);
  const { chosen: chosenId, marked } = useSelector(store);
  const { zoom, stage } = useSelector(view);
  const dpr = usePixelRatio();

  const candidates = useCandidates({ clips, projectId, targets });
  const open = candidates.flatMap((candidate) => candidate.open ?? []);
  const tracks = open.map(({ side }) => side.track);
  const clock = useLoopClock(tracks);
  const canvas = tracks.length > 0 ? sharedCanvas(tracks) : undefined;
  const stageScale = canvas ? loopScale({ zoom, stage }, canvas, dpr) : 1;
  useLoopSpace(surface, clock, tracks);

  const chosen = candidates.find(({ id }) => id === chosenId);
  const pairIds = comparedPair({ chosen: chosenId, marked });
  // In the order of the rows, not of the clicks.
  const [left, right] = open.filter(({ id }) => pairIds?.includes(id) ?? false);
  const pair =
    left !== undefined && right !== undefined
      ? ([left, right] as const)
      : undefined;
  const scale = pair ? outlineScale(zoom, pair, dpr) : stageScale;
  useCompareShortcuts(surface, store, view, scale);
  const inspected = chosenId ?? marked.at(-1);
  const partner = chosen ?? candidates.find(({ id }) => id === marked.at(-1));

  return (
    <section
      ref={surface}
      className="clip-editor compare-loops"
      aria-label="Compare loops"
    >
      <CompareHeader {...{ ...header, candidates, open, chosen }} />
      <ClipModeRow
        mode="loop"
        disabledReason="Timeline and Align open once a candidate is your clip."
        bar={<ChoiceBar store={store} chosen={chosen} />}
        zoom={
          <ClipZoom
            zoom={zoom}
            scale={scale}
            onZoom={(next) => {
              view.setState((state) => ({ ...state, zoom: next }));
            }}
          />
        }
      />
      <ClipEditorLayout
        stage={
          pair ? (
            <ComparedStages pair={pair} chosen={chosenId} zoom={zoom} />
          ) : (
            <div className="loop-stages">
              {candidates.map((candidate) =>
                candidate.open && canvas ? (
                  <LoopStage
                    key={candidate.id}
                    store={view}
                    side={candidate.open.side}
                    {...{ clock, canvas }}
                    scale={stageScale}
                    chosen={candidate === chosen}
                    badge={
                      candidate === chosen && (
                        <span className="compare-badge">
                          <svg
                            width="12"
                            height="12"
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                          >
                            <path d="M4 12l6 6L20 6" />
                          </svg>
                          Your choice
                        </span>
                      )
                    }
                  />
                ) : (
                  <WaitingStage key={candidate.id} candidate={candidate} />
                )
              )}
            </div>
          )
        }
        panel={
          <CompareRows
            {...{ candidates, tracks, store, clock }}
            chosen={chosenId}
            comparing={pair ? pair.map(({ id }) => id) : marked}
            partner={partner?.name}
          />
        }
        inspector={
          <CompareInspector
            comparison={{ clips, projectId, tracks, clock }}
            {...{ candidates, pair }}
            shown={open.find(({ id }) => id === inspected) ?? open[0]}
            chosen={chosenId}
          />
        }
      />
    </section>
  );
}
