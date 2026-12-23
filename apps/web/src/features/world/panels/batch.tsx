import { Button } from "@gameartcraft/ui/components/button";
import { Check } from "lucide-react";
import { useMemo } from "react";

import { pick, shown, useLook } from "../choices";
import { owlColours } from "../colour";
import { FAMILIARS } from "../scene";
import { Sprite } from "../sprite";
import { useShared } from "../state";

const steps = ["Prompt", "Pixel grid", "Cut out", "Library"];

/** A recipe as connected steps; the sample gate holds the batch back. */
export function Batch() {
  const isApproved = useLook("approved");
  const arrived = useShared(shown, (state) => state.arrived);
  const feather = useLook("feather");
  const bag = useLook("bag");
  const owl = useLook("owl");
  const recolour = useMemo(
    () => owlColours(owl, feather, bag),
    [owl, feather, bag]
  );
  return (
    <div className="recipe" data-approved={isApproved}>
      <ol className="recipe-steps">
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <div className="surface sample">
        <span className="checker">
          <Sprite
            cell={64}
            recolour={recolour}
            row={owl * 2}
            scale={2}
            sheet="owls"
          />
        </span>
        <div>
          <p className="bubble">The other familiars, made the same way.</p>
          <p className="filled">
            Form filled: 7 prompts, same steps, ask before saving
          </p>
          <Button
            aria-pressed={isApproved}
            onClick={() => {
              pick({ approved: !isApproved });
            }}
            variant={isApproved ? "secondary" : "default"}
          >
            {isApproved ? <Check /> : null}
            {isApproved ? "Sample approved" : "Approve sample"}
          </Button>
        </div>
      </div>
      <ul className="surface batch">
        {FAMILIARS.map((name, index) => (
          <li data-done={index < arrived} key={name}>
            <Sprite cell={64} row={index} scale={1} sheet="familiars" />
            <span>{name}</span>
          </li>
        ))}
        <li className="batch-count">
          <strong>{arrived}</strong>
          <span>of {FAMILIARS.length}</span>
        </li>
      </ul>
    </div>
  );
}
