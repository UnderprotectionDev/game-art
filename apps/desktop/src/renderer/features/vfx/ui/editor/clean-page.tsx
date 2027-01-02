import type { VfxEffect } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import type { ReactNode } from "react";

import {
  Facts,
  Hint,
  InspectorPanel,
  InspectorSection,
  Notice,
} from "../../../editor/ui/workspace/inspector-kit";
import type { Tone } from "../../../editor/ui/workspace/inspector-kit";
import { change } from "../../store/draft";
import {
  cellPx,
  capitalized,
  frameRange,
  px,
  rimIsGuess,
  thousands,
  total,
} from "../../store/effect";
import { FrameStrip } from "../effect-controls";
import type { StripFrame } from "../effect-controls";
import {
  AlphaJobs,
  lookalike,
  PartName,
  partTurning,
  recolouredParts,
} from "./alpha-parts";
import { DraftActions, HoldBefore, useApply } from "./draft-actions";
import { DraftSlider } from "./draft-slider";
import { backgroundName, useEffectEditor } from "./effect-editor-env";
import {
  EffectPage,
  PreviewTag,
  twoGrounds,
  useCompare,
  useShownFrame,
} from "./effect-page";
import type { PageStatus } from "./effect-page";
import type { Pane, StageView } from "./effect-stage";
import { SaveNotice } from "./save-notice";

type Edge = NonNullable<VfxEffect["edge"]>;

function useCleaned() {
  const { effect, preview } = useEffectEditor();
  let recoloured = 0;
  for (const { pixels } of preview.recoloured) {
    recoloured += pixels;
  }
  return {
    rim: total(preview.frames, "rim"),
    lost: total(preview.frames, "ownColourLost"),
    changed: total(preview.frames, "transparencyChanged"),
    recoloured,
    counting: preview.state !== "ready",
    lookalike: lookalike(effect),
  };
}

function useCleanStatus({ suggested }: Edge): PageStatus {
  const { effect } = useEffectEditor();
  const { rim, lost, changed, recoloured, lookalike: own } = useCleaned();
  if (lost > 0) {
    return {
      tone: "danger",
      title: `${partTurning(own)} turning gray`,
      detail: `${px(lost)} of ${own?.part?.role === "sparks" ? "their" : "its"} own color lost`,
    };
  }
  if (rim > 0) {
    return {
      tone: "warning",
      title: `${px(rim)} of ${backgroundName(effect)} rim left`,
      detail: `Clean up to ${suggested} to reach all of it`,
    };
  }
  if (rimIsGuess(effect)) {
    return recoloured === 0
      ? {
          tone: "data",
          title: "Nothing recolored yet",
          detail: `Move Clean up to past ${suggested}`,
        }
      : {
          tone: "success",
          title: `${px(recoloured)} took the effect’s own color`,
          detail: `Look at both grounds · ${px(changed)} erased`,
        };
  }
  return {
    tone: "success",
    title: `The rim is gone in all ${effect.frames.length} frames`,
    detail: `${px(recoloured)} recolored · ${px(changed)} erased`,
  };
}

/** Each frame before and after on both grounds, or close to what was lost. */
function useCleanStage(): { stage: StageView; views: ReactNode } {
  const { effect, preview, base } = useEffectEditor();
  const { index, name } = useShownFrame();
  const { compare, held, views } = useCompare("split");
  const { lost, lookalike: own, counting } = useCleaned();
  const original = effect.pictures[effect.frames[index]?.picture ?? ""];
  const frame = preview.frames[index];
  const limit = (recipe: "asked" | "recipe") => {
    const { edgeColour } = preview[recipe];
    return edgeColour === null ? base : String(edgeColour);
  };
  const after = held ? original : frame?.picture;
  const over = (
    <PreviewTag
      value={(which) => limit(which === "asked" ? "asked" : "recipe")}
    />
  );
  if (compare !== "split") {
    const before = compare === "before";
    return {
      views,
      stage: {
        panes: twoGrounds((ground) => ({
          picture: before ? original : after,
          alt: `${base} ${before ? "before" : "after"} on ${ground}, ${name}`,
          label: before ? "Before" : "After",
          note: ground,
        })),
        columns: 2,
        over,
      },
    };
  }
  if (lost > 0) {
    const pane = {
      ground: "cave",
      alt: `${base} before on cave, ${name}`,
    } as const;
    const panes: Pane[] = [
      {
        ...pane,
        id: "before",
        picture: original,
        label: "Before",
        note: name,
      },
      {
        ...pane,
        id: "after",
        picture: after,
        alt: `${base} after on cave, ${name}`,
        label: held ? "Before" : "After",
        note: held ? name : limit("recipe"),
      },
      {
        id: "taken",
        ground: "none",
        picture: frame?.taken,
        alt: `The color taken out of ${name}`,
        label: "Taken out",
        children: () => (
          <span className="vfx-tip">
            {own?.part
              ? `Your ${own.part.role} ${own.part.role === "sparks" ? "are" : "is"} in here. Too much was taken.`
              : "Your own color is in here. Too much was taken."}
          </span>
        ),
      },
    ];
    return { views, stage: { panes, columns: 3, over } };
  }
  const row = (label: "Before" | "After", picture: string | undefined) =>
    twoGrounds((ground) => ({
      picture,
      alt: `${base} ${label.toLowerCase()} on ${ground}, ${name}`,
      label: held ? "Before" : label,
      note: ground,
    })).map((pane): Pane => ({ ...pane, id: `${label} ${pane.id}` }));
  return {
    views,
    stage: {
      panes: [...row("Before", original), ...row("After", after)],
      columns: 2,
      startScale: 6,
      fromTop: true,
      over: counting ? over : undefined,
    },
  };
}

function CleanFrames() {
  const { effect, preview } = useEffectEditor();
  const { index, select } = useShownFrame();
  const { lost, counting } = useCleaned();
  const caption = (frame: number): Omit<StripFrame, "picture"> => {
    const measure = preview.frames[frame]?.measure;
    if (counting || measure === undefined) {
      return { caption: "—" };
    }
    if (lost > 0) {
      return {
        caption: thousands(measure.ownColourLost),
        tone: measure.ownColourLost > 0 ? "danger" : undefined,
      };
    }
    if (measure.rim > 0) {
      return { caption: cellPx(measure.rim), tone: "warning" };
    }
    if (rimIsGuess(effect)) {
      return preview.recoloured.some(({ frames }) => frames.includes(frame + 1))
        ? { caption: "clean", tone: "success" }
        : { caption: "same" };
    }
    return (effect.frames[frame]?.measure.rim ?? 0) > 0
      ? { caption: "clean", tone: "success" }
      : { caption: "no rim" };
  };
  const notes = {
    counting: "counting again",
    lost: "own color lost, in pixels · even in frames with no rim",
    cleaned: "cleaned in the whole sheet",
  };
  const done = lost > 0 ? "lost" : "cleaned";
  return (
    <FrameStrip
      title="Frames"
      note={notes[counting ? "counting" : done]}
      frames={preview.frames.map(({ picture }, frame) => ({
        picture,
        ...caption(frame),
      }))}
      selected={index}
      onSelect={select}
    />
  );
}

/** Edge colour: how far the background's colour is taken out. */
export function CleanPage({ edge }: { edge: Edge }) {
  const { recipeForm, effect, preview, saving } = useEffectEditor();
  const status = useCleanStatus(edge);
  const { stage, views } = useCleanStage();
  const { rim, lost, changed, counting, lookalike: own } = useCleaned();
  const applying = useApply();
  const value = preview.asked.edgeColour ?? 0;
  const { suggested } = edge;
  const parts = recolouredParts(effect, preview.recoloured);
  const count = (pixels: number, bad: Tone) =>
    counting
      ? (["—"] as const)
      : ([px(pixels), pixels > 0 ? bad : "success"] as const);
  const setEdge = (edgeColour: number) => {
    recipeForm.setFieldValue("draft", (draft) => change(draft, { edgeColour }));
  };
  const overClean = lost > 0 && !counting;
  let mark = `${suggested} suggested. Your own ${own ? backgroundName(effect) : "color"} starts there.`;
  if (rimIsGuess(effect)) {
    mark = `No rim was found up to ${suggested}. Go further until the ${backgroundName(effect)} is gone.`;
  } else if (suggested === 100) {
    mark = "100 suggested. Your own colors are out of reach.";
  }
  return (
    <EffectPage
      views={views}
      status={status}
      stage={stage}
      under={<CleanFrames />}
      inspector={
        <InspectorPanel title="Alpha">
          <InspectorSection rule="none">
            <AlphaJobs cutoff={false} />
          </InspectorSection>
          <InspectorSection>
            <DraftSlider
              label="Clean up to"
              value={value}
              shown={String(value)}
              min={0}
              ends={["Less", "More"]}
              mark={suggested}
              tone={overClean ? "danger" : undefined}
              onChange={setEdge}
            />
            <p className="vfx-mark">
              <i aria-hidden="true" />
              {mark}
            </p>
          </InspectorSection>
          <InspectorSection label="WHOLE SHEET">
            <Facts
              label="Whole sheet"
              rows={[
                ["Rim left", ...count(rim, "warning")],
                ["Own color lost", ...count(lost, "danger")],
                ["Transparency changed", ...count(changed, "danger")],
              ]}
            />
          </InspectorSection>
          {counting && preview.state !== "failed" && (
            <InspectorSection>
              <Hint>Counts and Apply come back with the new preview.</Hint>
            </InspectorSection>
          )}
          {overClean && value > suggested && (
            <InspectorSection>
              <Notice
                tone="danger"
                title={`${suggested} already cleans it all`}
              >
                Past {suggested} only your own color changes.
              </Notice>
            </InspectorSection>
          )}
          {!counting && !overClean && parts.length > 0 && (
            <InspectorSection>
              <h3 className="vfx-heading" data-size="small">
                {parts.some((row) => row.own.part !== null)
                  ? "Rim takes the nearest part color"
                  : "Rim takes the nearest own color"}
              </h3>
              {parts.map((row) => (
                <div
                  key={row.own.part?.resultId ?? "effect"}
                  className="vfx-taken"
                >
                  <i style={{ background: row.own.colour }} />
                  <PartName own={row.own}>
                    {(name) => <span>{capitalized(name)}</span>}
                  </PartName>
                  <code>{frameRange(row.frames)}</code>
                </div>
              ))}
            </InspectorSection>
          )}
          <SaveNotice />
          {overClean && value > suggested ? (
            <InspectorSection>
              <Button
                onClick={() => {
                  setEdge(suggested);
                }}
              >
                Back to {suggested}
              </Button>
              <Button
                variant="secondary"
                className="vfx-anyway"
                disabled={applying.disabled || saving.pending}
                onClick={applying.handleApply}
              >
                Apply {value} anyway
              </Button>
            </InspectorSection>
          ) : (
            <>
              {!counting && <HoldBefore />}
              <DraftActions reset={{ edgeColour: null }} />
            </>
          )}
        </InspectorPanel>
      }
    />
  );
}
