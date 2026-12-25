import { Button } from "@gameartcraft/ui/components/button";
import { Check } from "lucide-react";
import { createPortal } from "react-dom";

import { pick, shown, useLook } from "../choices";
import { useShared } from "../state";
import {
  answerSample,
  bench,
  chooseRecipe,
  recipe,
  RECIPES,
  STEPS,
  tag,
  touchWorks,
  watch,
  works,
} from "../works-state";

/** A tap on a step holds its station this long. */
const LOOK = 5600;
/** Side of a small piece in the sheet. */
const PIECE = 40;

/** The saved recipes; picking one puts its sample on the machine. */
function Recipes({ family }: { family: number }) {
  return (
    <ul aria-label="Saved recipes" className="recipes">
      {RECIPES.map(({ id, name }, index) => (
        <li key={id}>
          <button
            aria-pressed={index === family}
            onClick={() => {
              chooseRecipe(index);
            }}
            type="button"
          >
            <i
              aria-hidden="true"
              style={{ backgroundPositionX: (-160 - index * 20) * 2 }}
            />
            {name}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The saved steps; each one is a station of the machine on the map. */
function Steps() {
  const station = useShared(bench, (state) => state.station);
  const busy = useShared(works, (state) => state.busy);
  return (
    <div className="line">
      <ol>
        {STEPS.map(({ name }, index) => (
          <li data-busy={busy[index]} key={name}>
            <button
              aria-describedby="step-line"
              aria-pressed={station === index}
              onClick={() => {
                touchWorks();
                watch(index, LOOK);
              }}
              onPointerEnter={({ pointerType }) => {
                if (pointerType === "mouse") {
                  watch(index);
                }
              }}
              onPointerLeave={({ pointerType }) => {
                if (pointerType === "mouse") {
                  watch(null);
                }
              }}
              type="button"
            >
              <i aria-hidden="true" />
              {name}
            </button>
          </li>
        ))}
      </ol>
      <p aria-live="polite" id="step-line">
        {station === null
          ? "Form filled: 7 prompts. It asks before saving."
          : STEPS[station]?.line}
      </p>
    </div>
  );
}

/** The seven of the recipe, each one lit while it is on the square. */
function Row({ family }: { family: number }) {
  const home = useShared(works, (state) => state.home);
  const arrived = useShared(shown, (state) => state.arrived);
  const { id, pieces } = RECIPES[family] ?? RECIPES[0];
  return (
    <div className="row">
      <ul>
        {pieces.map((name, index) => (
          <li data-done={home[index]} key={`${id}-${name}`} title={name}>
            <i
              aria-hidden="true"
              style={{
                backgroundPosition: `${family * -PIECE}px ${index * -PIECE}px`,
              }}
            />
            <span className="sr-only">{name}</span>
          </li>
        ))}
      </ul>
      <output>
        <strong>{arrived}</strong> of {pieces.length}
      </output>
    </div>
  );
}

/** What the visitor just clicked on the square, over its head. */
function NameTag() {
  const piece = useShared(tag, (state) => state);
  if (!piece || typeof document === "undefined") {
    return null;
  }
  return createPortal(
    <output
      className="piece-tag"
      style={{ transform: `translate(${piece.x}px, ${piece.y}px)` }}
    >
      <span key={piece.name}>{piece.name}</span>
    </output>,
    document.body
  );
}

/** A recipe as connected steps; the sample gate holds the batch back. */
export function Batch() {
  const family = useShared(recipe, (state) => state.family);
  const isAsking = useShared(works, (state) => state.isAsking);
  const isApproved = useLook("approved");
  const isGiven = isApproved && !isAsking;
  const { id, pieces, sample } = RECIPES[family] ?? RECIPES[0];
  return (
    <div className="surface recipe" data-approved={isGiven}>
      <Recipes family={family} />
      <Steps />
      <div className="sample">
        <span className="checker" key={id}>
          <i
            aria-hidden="true"
            style={{
              backgroundImage: `url("/art/world/crew/${id}.webp")`,
              backgroundPositionY: sample * -80,
            }}
          />
        </span>
        <div>
          <p>
            Sample: <strong>{pieces[sample]}</strong>
          </p>
          <Button
            aria-pressed={isGiven}
            onClick={() => {
              if (isApproved && isAsking) {
                answerSample();
              } else {
                touchWorks();
                pick({ approved: !isApproved });
              }
            }}
            variant={isGiven ? "secondary" : "default"}
          >
            {isGiven ? <Check /> : null}
            {isGiven ? "Sample approved" : "Approve sample"}
          </Button>
        </div>
      </div>
      <Row family={family} />
      <NameTag />
    </div>
  );
}
