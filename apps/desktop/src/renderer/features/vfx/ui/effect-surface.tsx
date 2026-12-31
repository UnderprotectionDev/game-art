import type { VfxRecipe } from "@gameartcraft/contracts";
import { useState } from "react";

import type { DetailProps } from "../../jobs/ui/workspace/job-detail";
import { EffectEditor } from "./editor/effect-editor";
import type { VfxQueryUtils } from "./effect-queries";
import { EffectReview } from "./review/effect-review";

import "./effect.css";

/** One Candidate to open in the editor. */
export interface Opening {
  resultId: string;
  tool: "inspect" | "alpha" | "variant";
  /** An edit to start from, such as the one a saved Candidate was made with. */
  recipe?: VfxRecipe;
}

/** Review of an effect's Candidates, and the editor for one of them. */
export function EffectSurface({
  vfx,
  detail,
}: {
  vfx: VfxQueryUtils;
  detail: DetailProps;
}) {
  const [opening, setOpening] = useState<Opening>();
  const [editing, setEditing] = useState(false);
  const open = (next: Opening) => {
    setOpening(next);
    setEditing(true);
  };
  return opening && editing ? (
    <EffectEditor
      key={`${opening.resultId} ${opening.tool}`}
      vfx={vfx}
      detail={detail}
      opening={opening}
      onOpen={open}
      onReview={() => {
        setEditing(false);
      }}
    />
  ) : (
    <EffectReview
      vfx={vfx}
      detail={detail}
      chosen={opening?.resultId}
      onOpen={open}
    />
  );
}
