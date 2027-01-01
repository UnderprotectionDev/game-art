import { useState } from "react";
import type { ReactNode } from "react";

import { idleStatus } from "../tileset-models";
import type {
  ActionStatus,
  ApprovedTextureModel,
  TextureReviewView,
} from "../tileset-models";
import { sizeText } from "../tileset-text";
import { ApprovedFooter, WhereItIs } from "./approved-parts";
import type { ApprovedAction } from "./approved-parts";
import { ReviewHeader } from "./controls";
import { Inspector } from "./inspector-parts";
import { SeamTable, TextureStage } from "./texture-review";

/** The approved texture and where it is. */
export function ApprovedTexture({
  model,
  others,
  status = idleStatus,
  onAction,
}: {
  model: ApprovedTextureModel;
  /** The other candidates of the same request. */
  others?: ReactNode;
  status?: ActionStatus<ApprovedAction>;
  onAction: (action: ApprovedAction) => void;
}) {
  const [view, setView] = useState<TextureReviewView>({
    mode: "single",
    layout: "three",
    outline: false,
  });
  return (
    <div className="tilesets-review-screen">
      <section className="tilesets-review" aria-label={model.name}>
        <ReviewHeader trail={`Tilesets › ${model.name}`} title={model.name} />
        <TextureStage model={model} view={view} onView={setView} />
        <WhereItIs
          facts={model}
          what={sizeText(model.size)}
          godot={
            model.repeats === "sideways"
              ? "As a picture that repeats"
              : "As a picture that repeats, or as part of a terrain"
          }
        />
      </section>
      <Inspector
        title="Approved texture"
        note={`${model.revision} · from ${model.from}`}
      >
        <div className="tilesets-inspector-body">
          <SeamTable seams={model.seams} edge={model.size.height} />
          {others}
        </div>
        <ApprovedFooter
          next={model.repeats === "sideways" ? "send" : "join"}
          status={status}
          onAction={onAction}
        />
      </Inspector>
    </div>
  );
}
