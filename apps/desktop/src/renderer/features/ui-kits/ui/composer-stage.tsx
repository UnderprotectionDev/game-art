import { initialPieces, laterPieces, pieceLabel } from "./composer-model";
import type { composerPlan, UiKitComposerTarget } from "./composer-model";
import scene from "./composer-scene.png";

type Plan = ReturnType<typeof composerPlan>;

const pieceList = new Intl.ListFormat("en-GB");

function KitScene({
  plan,
  target,
}: {
  plan: Plan;
  target?: UiKitComposerTarget;
}) {
  const stagePieces = [
    ...initialPieces.map(({ piece, width, height }) => ({
      piece,
      detail: `${width} × ${height}`,
      planned: plan.pieces.some((item) => item.piece === piece),
    })),
    ...laterPieces.map((piece) => ({
      piece,
      detail: "After Ready",
      planned: plan.later.includes(piece),
    })),
  ];
  return (
    <div className="ui-kit-compose-scene">
      <img
        className="ui-kit-compose-backdrop"
        data-planned={!target}
        alt=""
        src={scene}
      />
      <span className="ui-kit-compose-proposal">
        Proposal · Seen in a sample scene
      </span>
      {stagePieces.map(({ piece, detail, planned }) => {
        const image =
          piece === "ready"
            ? (target?.reference.src ?? target?.approved?.ready?.src)
            : target?.approved?.[piece]?.src;
        const missing = target?.piece === piece;
        if (image === undefined && !missing && (target || !planned)) {
          return null;
        }
        return (
          <div
            className="ui-kit-compose-slot"
            data-piece={piece}
            data-missing={missing}
            data-picture={image !== undefined && !missing}
            key={piece}
          >
            {image !== undefined && !missing ? (
              <img alt={`Approved ${pieceLabel[piece]}`} src={image} />
            ) : (
              <>
                <strong>{pieceLabel[piece]}</strong>
                <span>{missing ? "Not drawn yet" : detail}</span>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function KitComposerStage({
  plan,
  target,
}: {
  plan: Plan;
  target?: UiKitComposerTarget;
}) {
  return (
    <section className="ui-kit-compose-stage" aria-label="UI kit preview">
      <header>
        <h2>{target ? "One picture, the rest stays" : "What you will get"}</h2>
        <p>
          {target
            ? `This run draws only ${pieceLabel[target.piece]} and keeps the approved pictures.`
            : "No letters in any picture. Your game writes the titles, so one panel works for all of them."}
        </p>
      </header>
      <KitScene plan={plan} target={target} />
      {!target && (
        <ol className="ui-kit-compose-plan">
          <li>
            <span aria-hidden="true">1</span>
            <div>
              <h3>Now</h3>
              <p>
                {pieceList.format(
                  plan.pieces.map(({ piece }) => pieceLabel[piece])
                ) || "Pick the pieces to generate."}
              </p>
            </div>
          </li>
          {plan.later.length > 0 && (
            <li>
              <span aria-hidden="true">2</span>
              <div>
                <h3>After you approve Ready</h3>
                <p>
                  {plan.later.map((piece) => pieceLabel[piece]).join(" and ")}{" "}
                  {plan.later.length === 1 ? "copies" : "copy"} its shape
                </p>
              </div>
            </li>
          )}
        </ol>
      )}
    </section>
  );
}
