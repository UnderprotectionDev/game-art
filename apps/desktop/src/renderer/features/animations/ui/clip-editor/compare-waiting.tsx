import { Button } from "@gameartcraft/ui/components/button";

import type { Candidate } from "./compare-candidates";

/** A candidate without a picture keeps its place among the others. */
export function WaitingStage({ candidate }: { candidate: Candidate }) {
  const { name, problem, retrying, retry } = candidate;
  return (
    <section className="loop-stage" aria-label={name}>
      <p className="loop-stage-name">
        <b>{name}</b>
        <span>{problem === undefined ? "opening…" : "not opened"}</span>
      </p>
      <div className="compare-waiting">
        {problem === undefined ? (
          <output>Opening {name}…</output>
        ) : (
          <div role="alert">
            <b>{name} didn’t open</b>
            <p>
              {problem} Its files stay as they are, and you can compare the
              others.
            </p>
            <Button
              variant="secondary"
              size="compact"
              disabled={retrying}
              focusableWhenDisabled
              onClick={() => {
                retry();
              }}
            >
              Try again
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
