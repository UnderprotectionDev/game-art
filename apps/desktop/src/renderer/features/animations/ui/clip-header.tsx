import { Button } from "@gameartcraft/ui/components/button";

import type { PoseState } from "./clip-frame-state";

/** Who the clip is and the way back; set by the surface that opened it. */
export interface ClipHeading {
  title: string;
  /** What kind of clip this is, after the name. */
  kind: string;
  /** Replaces the review instructions when the clip cannot be reviewed. */
  help?: string;
  /** The Job the clip came from, when it is still in the journal. */
  jobLabel?: string;
  back: () => void;
  /** Where back leads, when it is not the job list. */
  backLabel?: string;
  /** The approved clip this one became, and the way to it. */
  approved?: { label: string; edited: boolean; open: () => void };
  /** Compares this clip with others of the same motion, when there are any. */
  compare?: () => void;
}

function reviewHelp(
  approved: ClipHeading["approved"],
  isNew: boolean,
  label: string
) {
  if (isNew) {
    return `Check ${label}′ while it plays. Flip to Old ${label} to compare.`;
  }
  return approved
    ? `Approved as ${approved.label}${approved.edited ? ", edited since" : ""}. This shows the generated frames, not the approved clip.`
    : "Watch it play. Problem frames light up; click any frame to fix it.";
}

function headingCopy(
  { title, kind, help, approved }: ClipHeading,
  state: PoseState | undefined,
  label: string
) {
  const kindOfState = state?.kind;
  if (kindOfState === "drawing" || kindOfState === "waiting") {
    return {
      title: `${title} · redrawing ${label}`,
      help: `Only ${label} is being redrawn. The old ${label} plays until the new one arrives.`,
    };
  }
  if (kindOfState === "failed") {
    return {
      title: `${title} · ${label} redraw failed`,
      help: "Nothing in the clip changed. Try again, edit the description or pick another fix.",
    };
  }
  return {
    title: `${title} · ${approved && help === undefined ? "generated clip" : kind}`,
    help: help ?? reviewHelp(approved, kindOfState === "new", label),
  };
}

export function ClipHeader({
  heading,
  state,
  label = "",
  progress,
  sheet,
}: {
  heading: ClipHeading;
  state?: PoseState;
  label?: string;
  progress?: string;
  sheet?: { open: boolean; toggle: () => void };
}) {
  const copy = headingCopy(heading, state, label);
  return (
    <header className="clip-header">
      <div>
        <h2>{copy.title}</h2>
        <p>{copy.help}</p>
      </div>
      <p className="clip-header-facts">
        <Button
          type="button"
          variant="ghost"
          className="clip-header-link"
          title={heading.jobLabel}
          onClick={() => {
            heading.back();
          }}
        >
          ‹ {heading.backLabel ?? "Jobs"}
        </Button>
        {progress !== undefined && <span>{progress}</span>}
        {heading.approved && (
          <Button
            type="button"
            variant="ghost"
            className="clip-header-link clip-sheet-link"
            onClick={() => {
              heading.approved?.open();
            }}
          >
            Open {heading.approved.label}
          </Button>
        )}
        {heading.compare && (
          <Button
            type="button"
            variant="ghost"
            className="clip-header-link clip-sheet-link"
            onClick={() => {
              heading.compare?.();
            }}
          >
            Compare loops
          </Button>
        )}
        {sheet && (
          <Button
            type="button"
            variant="ghost"
            className="clip-header-link clip-sheet-link"
            aria-pressed={sheet.open}
            onClick={() => {
              sheet.toggle();
            }}
          >
            Source sheet
          </Button>
        )}
      </p>
    </header>
  );
}
