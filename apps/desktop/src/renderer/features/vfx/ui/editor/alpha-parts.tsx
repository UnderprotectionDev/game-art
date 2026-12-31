import type { VfxPartRole } from "@gameartcraft/contracts";
import { Lock } from "lucide-react";
import type { ReactElement } from "react";

import { useReferencePicture } from "../../../references/ui/components/reference-review";
import type { ReferenceReview } from "../../../references/ui/components/reference-review";
import { turnPage } from "../../store/editor";
import { colourName } from "../../store/effect";
import { Choice } from "../effect-controls";
import { useEffectEditor } from "./effect-editor-env";
import type { EffectEditorEnv } from "./effect-editor-env";

/** Edge colour recolours. Cutoff is only explained: it would erase the glow. */
export function AlphaJobs({ cutoff }: { cutoff: boolean }) {
  const { store } = useEffectEditor();
  return (
    <Choice
      label="Alpha jobs"
      size="job"
      value={cutoff ? "cutoff" : "edge"}
      options={[
        [
          "edge",
          <>
            <b>Edge colour</b>
            <small>Recolours. Never erases.</small>
          </>,
        ],
        [
          "cutoff",
          <>
            <b>
              <Lock className="size-3" aria-hidden="true" />
              Cutoff
            </b>
            <small>Erases. Off for soft alpha.</small>
          </>,
        ],
      ]}
      onChange={(next) => {
        store.setState((state) =>
          turnPage(state, { cutoff: next === "cutoff" })
        );
      }}
    />
  );
}

function NamedPart({
  review,
  resultId,
  children,
}: {
  review: ReferenceReview;
  resultId: string;
  children: (name: string, version: string) => ReactElement;
}): ReactElement {
  const { ctx } = useEffectEditor();
  const { name, version } = useReferencePicture(
    review,
    ctx.projectId,
    ctx.generationRecords,
    resultId
  );
  return children(name, version);
}

type OwnColour = NonNullable<
  EffectEditorEnv["effect"]["edge"]
>["ownColours"][number];

/** What the user calls the part a colour came from. */
export function PartName({
  own,
  children,
}: {
  own: OwnColour;
  children: (name: string, version?: string) => ReactElement;
}): ReactElement {
  const { ctx } = useEffectEditor();
  if (own.part === null) {
    return children("effect");
  }
  return ctx.referenceReview ? (
    <NamedPart review={ctx.referenceReview} resultId={own.part.resultId}>
      {children}
    </NamedPart>
  ) : (
    children(own.part.role)
  );
}

/** The own colour the background is easiest to mix up with, when both have
 * the same name. */
export function lookalike({
  source: { background },
  edge,
}: EffectEditorEnv["effect"]): OwnColour | undefined {
  const nearest = edge?.ownColours[edge.nearestOwnColour];
  return nearest !== undefined &&
    background !== null &&
    colourName(nearest.colour) === colourName(background)
    ? nearest
    : undefined;
}

const turning: Record<VfxPartRole, string> = {
  glow: "Your glow is",
  ring: "Your ring is",
  sparks: "Your sparks are",
  smoke: "Your smoke is",
};
export const partTurning = (own: OwnColour | undefined) =>
  own?.part ? turning[own.part.role] : "Your own colour is";

interface RecolouredPart {
  own: OwnColour;
  frames: number[];
  pixels: number;
}

/** One row for each part, in the colour most of its pixels took. */
export function recolouredParts(
  { edge }: EffectEditorEnv["effect"],
  recoloured: EffectEditorEnv["preview"]["recoloured"]
) {
  const parts = new Map<string, RecolouredPart>();
  for (const { ownColour, frames, pixels } of recoloured.toSorted(
    (left, right) => right.pixels - left.pixels
  )) {
    const own = edge?.ownColours[ownColour];
    if (own) {
      const id = own.part?.resultId ?? "effect";
      const row = parts.get(id) ?? { own, frames: [], pixels: 0 };
      parts.set(id, {
        own: row.own,
        frames: [...new Set([...row.frames, ...frames])].toSorted(
          (left, right) => left - right
        ),
        pixels: row.pixels + pixels,
      });
    }
  }
  return [...parts.values()];
}
