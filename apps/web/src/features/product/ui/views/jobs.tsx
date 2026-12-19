import { buttonVariants } from "@gameartcraft/ui/components/button-variants";
import { RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";

import JobLanes from "../components/job-lanes/job-lanes";
import LatticeLoader from "../components/LatticeLoader";
import { useStaticMotion } from "../motion/motion-control";

const lanes = ["Brass", "Silver", "Amethyst", "Gold"].map((label, index) => ({
  id: label,
  label,
  duration: 1.2 + index * 0.32,
  failAt: index === 2 ? 0.55 : undefined,
  color: "#d9d9d9",
}));

export default function Jobs() {
  const [status, setStatus] = useState<"failed" | "retrying" | "done">(
    "failed"
  );
  const still = useStaticMotion();
  const retrying = status === "retrying";
  const complete = status === "done";
  useEffect(() => {
    let timer: number | undefined;
    if (retrying) {
      timer = window.setTimeout(
        () => {
          setStatus("done");
        },
        still ? 0 : 1800
      );
    }
    return () => {
      window.clearTimeout(timer);
    };
  }, [retrying, still]);
  return (
    <section className="batch" id="jobs">
      <div className="festival">
        {lanes.map(({ label }, i) => {
          const state = i === 2 ? status : "done";
          return (
            <div key={label} className="lantern" data-state={state}>
              <figure>
                <img
                  src={`/art/showcase/lantern-${i}.webp`}
                  alt={`${label} lantern`}
                />
                <figcaption>
                  {label}
                  <span>{state === "done" ? "Ready" : state}</span>
                </figcaption>
              </figure>
            </div>
          );
        })}
      </div>
      <div className="batch-summary">
        <output>{complete ? "4 / 4 ready" : "3 / 4 ready"}</output>
        <button
          className={buttonVariants()}
          type="button"
          disabled={retrying}
          onClick={() => {
            if (complete) {
              setStatus("failed");
            } else {
              setStatus(still ? "done" : "retrying");
            }
          }}
        >
          {retrying ? (
            <LatticeLoader
              pattern="sweep"
              grid={4}
              label="Retrying"
              showTimer={false}
              color="#171217"
            />
          ) : (
            <>
              <RotateCcw size={15} />
              {complete ? "Replay example" : "Retry slot 03"}
            </>
          )}
        </button>
      </div>
      <details>
        <summary>Watch the job timeline</summary>
        <div className="flow">
          <JobLanes
            rootLabel="Lanterns"
            joinLabel="4 results"
            lanes={lanes}
            retryPause={1.25}
          />
        </div>
      </details>
    </section>
  );
}
