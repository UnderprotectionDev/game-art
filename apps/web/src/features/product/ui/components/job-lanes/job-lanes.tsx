import { useGSAP } from "@gsap/react";
import { gsap } from "gsap";
import { Check, Loader, X } from "lucide-react";
import type { CSSProperties } from "react";
import { useCallback, useEffect, useRef, useState } from "react";

import { useStaticMotion } from "@/features/product/ui/motion/motion-control";
import { cn } from "@/lib/utils";

import { useOnScreen } from "./use-on-screen";

gsap.registerPlugin(useGSAP);

export type LaneStatus = "waiting" | "running" | "failed" | "retrying" | "done";
export type NodeStatus = "waiting" | "running" | "done";

export interface JobLane {
  id: string;
  label: string;
  /** Seconds of work for this lane. */
  duration: number;
  /** 0..1: the lane errors at this share of its work, then retries. */
  failAt?: number;
  /** Seconds for the retry run (defaults to `duration`). */
  retryDuration?: number;
  /** Optional fill color for the lane's progress bar. */
  color?: string;
}

export interface JobLanesProps {
  rootLabel: string;
  joinLabel: string;
  lanes: JobLane[];
  /** Text per lane status. */
  statusLabels?: Partial<Record<LaneStatus, string>>;
  /** Text per node status (root and join). */
  nodeLabels?: Partial<Record<NodeStatus, string>>;
  /** Seconds the root node runs before fanning out (reference: ~0.5 s). */
  rootDuration?: number;
  /** Seconds between lane starts (reference: 150 ms). */
  stagger?: number;
  /** Discrete steps of each progress bar. */
  barSteps?: number;
  /** Seconds a failed lane shows its error before retrying. */
  retryPause?: number;
  /** Seconds the join node runs after the last lane finishes. */
  joinDuration?: number;
  /** Draw connector lines from the node to the lanes and into the join. */
  showConnectors?: boolean;
  /** True plays once on screen. False shows the finished state. */
  playing?: boolean;
  /** Change to replay from the start while `playing` stays true. */
  replayKey?: number | string;
  /** Restart automatically after `loopDelay` seconds. */
  loop?: boolean;
  loopDelay?: number;
  onComplete?: () => void;
  className?: string;
}

const DEFAULT_STATUS_LABELS: Record<LaneStatus, string> = {
  done: "Done",
  failed: "Error",
  retrying: "Retrying",
  running: "Running",
  waiting: "Waiting",
};

const DEFAULT_NODE_LABELS: Record<NodeStatus, string> = {
  done: "Done",
  running: "Running",
  waiting: "Waiting",
};

const CONNECTOR_TIME = 0.16;
const CONNECTOR_EASE = "steps(4)";

function StatusGlyph({ status }: { status: LaneStatus | NodeStatus }) {
  if (status === "done") {
    return (
      <Check
        aria-hidden
        className="size-3.5 text-neutral-100"
        strokeWidth={3}
      />
    );
  }
  if (status === "failed") {
    return <X aria-hidden className="size-3.5 text-red-400" strokeWidth={3} />;
  }
  if (status === "running" || status === "retrying") {
    return (
      <Loader
        aria-hidden
        className="size-3.5 animate-spin text-neutral-300 [animation-timing-function:steps(8,end)]"
        strokeWidth={2.5}
      />
    );
  }
  return <span aria-hidden className="size-2.5 border border-neutral-500" />;
}

const NODE_CLASS =
  "flex w-32 shrink-0 flex-col gap-1 self-center border border-neutral-700 bg-neutral-900 px-3 py-2 data-[status=running]:border-neutral-400 data-[status=done]:border-neutral-300";

function JobNodeBody({
  label,
  status,
  text,
}: {
  label: string;
  status: NodeStatus;
  text: string;
}) {
  return (
    <>
      <span className="flex items-center gap-2 text-sm text-neutral-100">
        <StatusGlyph status={status} />
        <span className="truncate">{label}</span>
      </span>
      <span className="font-mono text-xs text-neutral-400">{text}</span>
    </>
  );
}

function laneTop(index: number) {
  return `calc(${index} * (var(--lane-h) + var(--lane-gap)) + var(--lane-h) / 2 - 1px)`;
}

export default function JobLanes({
  rootLabel,
  joinLabel,
  lanes,
  statusLabels,
  nodeLabels,
  rootDuration = 0.6,
  stagger = 0.15,
  barSteps = 12,
  retryPause = 0.5,
  joinDuration = 0.8,
  showConnectors = true,
  playing = true,
  replayKey,
  loop = false,
  loopDelay = 4.2,
  onComplete,
  className,
}: JobLanesProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  const onCompleteRef = useRef(onComplete);
  const isStatic = useStaticMotion();
  const isOnScreen = useOnScreen(rootRef);
  const isOnScreenRef = useRef(isOnScreen);
  const isFinishedView = isStatic || !playing;
  const [rootStatus, setRootStatus] = useState<NodeStatus>("done");
  const [joinStatus, setJoinStatus] = useState<NodeStatus>("done");
  const [laneStatuses, setLaneStatuses] = useState<LaneStatus[]>(() =>
    lanes.map(() => "done")
  );
  const laneLabels = { ...DEFAULT_STATUS_LABELS, ...statusLabels };
  const nodeText = { ...DEFAULT_NODE_LABELS, ...nodeLabels };
  // Rebuild the timeline only when the lane data actually changes.
  const lanesKey = JSON.stringify(lanes);
  const steps = Math.max(1, Math.round(barSteps));

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const setLane = useCallback((index: number, status: LaneStatus) => {
    setLaneStatuses((current) =>
      current.map((value, i) => (i === index ? status : value))
    );
  }, []);

  useGSAP(
    () => {
      const select = gsap.utils.selector(rootRef);
      const bars = select("[data-bar]");
      const fanStub = select("[data-fan-stub]");
      const fanTrunk = select("[data-fan-trunk]");
      const fanBranches = select("[data-fan-branch]");
      const joinBranches = select("[data-join-branch]");
      const joinTrunk = select("[data-join-trunk]");
      const joinStub = select("[data-join-stub]");
      const horizontal = [
        ...fanStub,
        ...fanBranches,
        ...joinBranches,
        ...joinStub,
      ];
      const vertical = [...fanTrunk, ...joinTrunk];

      if (isFinishedView) {
        timelineRef.current = null;
        gsap.set(bars, { scaleX: 1 });
        gsap.set(horizontal, { scaleX: 1 });
        gsap.set(vertical, { scaleY: 1 });
        setRootStatus("done");
        setJoinStatus("done");
        setLaneStatuses(lanes.map(() => "done"));
        return;
      }

      const reset = () => {
        gsap.set(bars, { scaleX: 0 });
        gsap.set(horizontal, { scaleX: 0 });
        gsap.set(vertical, { scaleY: 0 });
        setRootStatus("waiting");
        setJoinStatus("waiting");
        setLaneStatuses(lanes.map(() => "waiting"));
      };
      reset();

      const tl = gsap.timeline({
        onComplete: () => {
          onCompleteRef.current?.();
        },
        onRepeat: reset,
        paused: true,
        repeat: loop ? -1 : 0,
        repeatDelay: loopDelay,
      });
      tl.call(
        () => {
          setRootStatus("running");
        },
        [],
        0
      );
      tl.call(
        () => {
          setRootStatus("done");
        },
        [],
        rootDuration
      );

      // Fan-out: stub, trunk, then one branch per lane, all stepped.
      const fanStart = rootDuration;
      tl.to(
        fanStub,
        { duration: CONNECTOR_TIME, ease: CONNECTOR_EASE, scaleX: 1 },
        fanStart
      );
      tl.to(
        fanTrunk,
        { duration: CONNECTOR_TIME, ease: CONNECTOR_EASE, scaleY: 1 },
        fanStart + CONNECTOR_TIME
      );
      const laneStart = fanStart + CONNECTOR_TIME * 2;

      const ends = lanes.map((lane, index) => {
        const bar = bars[index];
        const start = laneStart + index * stagger;
        const duration = Math.max(0.1, lane.duration);
        tl.to(
          fanBranches[index] ?? {},
          { duration: CONNECTOR_TIME, ease: CONNECTOR_EASE, scaleX: 1 },
          start - CONNECTOR_TIME
        );
        tl.call(
          () => {
            setLane(index, "running");
          },
          [],
          start
        );
        let end = start + duration;
        const { failAt } = lane;
        if (failAt !== undefined && failAt > 0 && failAt < 1) {
          const failTime = start + duration * failAt;
          const failSteps = Math.max(1, Math.round(steps * failAt));
          tl.to(
            bar,
            {
              duration: duration * failAt,
              ease: `steps(${failSteps})`,
              scaleX: failSteps / steps,
            },
            start
          );
          tl.call(
            () => {
              setLane(index, "failed");
            },
            [],
            failTime
          );
          const retryStart = failTime + retryPause;
          const retryDuration = Math.max(0.1, lane.retryDuration ?? duration);
          tl.set(bar, { scaleX: 0 }, retryStart);
          tl.call(
            () => {
              setLane(index, "retrying");
            },
            [],
            retryStart
          );
          tl.to(
            bar,
            { duration: retryDuration, ease: `steps(${steps})`, scaleX: 1 },
            retryStart
          );
          end = retryStart + retryDuration;
        } else {
          tl.to(bar, { duration, ease: `steps(${steps})`, scaleX: 1 }, start);
        }
        tl.call(
          () => {
            setLane(index, "done");
          },
          [],
          end
        );
        tl.to(
          joinBranches[index] ?? {},
          { duration: CONNECTOR_TIME, ease: CONNECTOR_EASE, scaleX: 1 },
          end
        );
        return end + CONNECTOR_TIME;
      });

      // Join: waits for the last lane, then runs and finishes.
      const joinStart = Math.max(laneStart, ...ends);
      tl.to(
        joinTrunk,
        { duration: CONNECTOR_TIME, ease: CONNECTOR_EASE, scaleY: 1 },
        joinStart
      );
      tl.to(
        joinStub,
        { duration: CONNECTOR_TIME, ease: CONNECTOR_EASE, scaleX: 1 },
        joinStart + CONNECTOR_TIME
      );
      const joinRun = joinStart + CONNECTOR_TIME * 2;
      tl.call(
        () => {
          setJoinStatus("running");
        },
        [],
        joinRun
      );
      tl.call(
        () => {
          setJoinStatus("done");
        },
        [],
        joinRun + joinDuration
      );
      timelineRef.current = tl;
      if (isOnScreenRef.current) {
        tl.play();
      }
    },
    {
      dependencies: [
        lanesKey,
        isFinishedView,
        replayKey,
        rootDuration,
        stagger,
        steps,
        retryPause,
        joinDuration,
        loop,
        loopDelay,
        showConnectors,
        setLane,
      ],
      revertOnUpdate: true,
      scope: rootRef,
    }
  );

  // Run only while visible; pause off-screen or in a hidden tab.
  useEffect(() => {
    isOnScreenRef.current = isOnScreen;
    const tl = timelineRef.current;
    if (!tl) {
      return;
    }
    if (isOnScreen) {
      tl.play();
    } else {
      tl.pause();
    }
  }, [isOnScreen]);

  const initialScale = isFinishedView ? 1 : 0;
  const lineClass = "absolute bg-neutral-500";

  return (
    <div
      aria-busy={joinStatus !== "done"}
      className={cn(
        "flex items-stretch overflow-x-auto [--lane-gap:0.5rem] [--lane-h:3.5rem]",
        className
      )}
      ref={rootRef}
    >
      <div className={NODE_CLASS} data-status={rootStatus}>
        <JobNodeBody
          label={rootLabel}
          status={rootStatus}
          text={nodeText[rootStatus]}
        />
      </div>

      <div aria-hidden className="relative w-10 shrink-0">
        {showConnectors ? (
          <>
            <div
              className={cn(
                lineClass,
                "top-1/2 left-0 h-0.5 w-1/2 origin-left -translate-y-px"
              )}
              data-fan-stub
              style={{ transform: `scaleX(${initialScale})` }}
            />
            <div
              className={cn(
                lineClass,
                "left-1/2 w-0.5 origin-center -translate-x-px"
              )}
              data-fan-trunk
              style={{
                bottom: "calc(var(--lane-h) / 2 - 1px)",
                top: "calc(var(--lane-h) / 2 - 1px)",
                transform: `scaleY(${initialScale})`,
              }}
            />
            {lanes.map((lane, index) => (
              <div
                className={cn(lineClass, "right-0 left-1/2 h-0.5 origin-left")}
                data-fan-branch
                key={lane.id}
                style={{
                  top: laneTop(index),
                  transform: `scaleX(${initialScale})`,
                }}
              />
            ))}
          </>
        ) : null}
      </div>

      <ol className="flex min-w-56 flex-1 flex-col gap-(--lane-gap)">
        {lanes.map((lane, index) => {
          const status = laneStatuses[index] ?? "waiting";
          const style: CSSProperties & Record<`--${string}`, string> = {
            "--lane-color": lane.color ?? "#e5e5e5",
          };
          return (
            <li
              className="flex h-(--lane-h) flex-col justify-center gap-1.5 border border-neutral-800 bg-neutral-900 px-3 data-[status=failed]:border-red-400/60"
              data-status={status}
              key={lane.id}
              style={style}
            >
              <span className="flex items-center gap-2 text-sm">
                <StatusGlyph status={status} />
                <span className="truncate text-neutral-100">{lane.label}</span>
                <span className="ml-auto font-mono text-xs text-neutral-400 in-data-[status=failed]:text-red-400">
                  {laneLabels[status]}
                </span>
              </span>
              <span aria-hidden className="block h-1.5 bg-neutral-800">
                <span
                  className="block h-full origin-left bg-(--lane-color) in-data-[status=failed]:bg-red-400"
                  data-bar
                  style={{ transform: `scaleX(${initialScale})` }}
                />
              </span>
            </li>
          );
        })}
      </ol>

      <div aria-hidden className="relative w-10 shrink-0">
        {showConnectors ? (
          <>
            {lanes.map((lane, index) => (
              <div
                className={cn(lineClass, "left-0 h-0.5 w-1/2 origin-left")}
                data-join-branch
                key={lane.id}
                style={{
                  top: laneTop(index),
                  transform: `scaleX(${initialScale})`,
                }}
              />
            ))}
            <div
              className={cn(
                lineClass,
                "left-1/2 w-0.5 origin-center -translate-x-px"
              )}
              data-join-trunk
              style={{
                bottom: "calc(var(--lane-h) / 2 - 1px)",
                top: "calc(var(--lane-h) / 2 - 1px)",
                transform: `scaleY(${initialScale})`,
              }}
            />
            <div
              className={cn(
                lineClass,
                "top-1/2 right-0 h-0.5 w-1/2 origin-left -translate-y-px"
              )}
              data-join-stub
              style={{ transform: `scaleX(${initialScale})` }}
            />
          </>
        ) : null}
      </div>

      <output className={NODE_CLASS} data-status={joinStatus}>
        <JobNodeBody
          label={joinLabel}
          status={joinStatus}
          text={nodeText[joinStatus]}
        />
      </output>
    </div>
  );
}
